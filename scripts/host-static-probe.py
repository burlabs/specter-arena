"""Request the Haunted Tree model through the Crew host's own UI static route handler (dev tool, not shipped).

Runs the installed Crew's `kiro_crew.apps.routes_static.handle_app_ui_file` in a throwaway aiohttp server on 127.0.0.1, against a
copy of `ui/spike/` under a scratch KIROCREW_HOME. It reads the installed Crew's code and nothing else of it: no config, no app
record, no running gateway is touched.

    <crew python> scripts/host-static-probe.py --crew-python-site <site-packages> [--out report.json]

Crew's bundled interpreter is `/Applications/KiroCrew.app/Contents/Resources/backend-dist/kirocrew-backend/bin/python3`.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODEL = "spike/props/haunted-tree-a-v03.glb.json"
PINNED_SHA256 = "8255822deec42a5d614dbc49950bdaccdc453f7de3f9bb73d17c352b40b372bf"
APP = "specter-arena"


async def probe(home: Path) -> dict[str, object]:
    from aiohttp import ClientSession, web
    from aiohttp.test_utils import TestServer
    from kiro_crew import __version__
    from kiro_crew.apps.routes_static import _UI_MAX_BYTES, handle_app_ui_file

    ui = home / "apps" / APP / "ui"
    shutil.copytree(ROOT / "ui" / "spike", ui / "spike")
    # Names the host must refuse by extension even though no such file exists, plus one file over the size cap.
    over = ui / "spike" / "props" / "too-big.glb.json"
    with over.open("wb") as handle:
        handle.truncate(_UI_MAX_BYTES + 1)

    app = web.Application()
    app.router.add_get("/apps/{name}/ui/{path:.*}", handle_app_ui_file)
    results: list[dict[str, object]] = []
    async with TestServer(app, host="127.0.0.1") as server, ClientSession(auto_decompress=False) as session:
        base = f"http://127.0.0.1:{server.port}/apps/{APP}/ui/"

        async def get(path: str, **headers: str) -> dict[str, object]:
            async with session.get(base + path, headers=headers) as response:
                raw = await response.read()
                encoding = response.headers.get("Content-Encoding", "")
                body = __import__("gzip").decompress(raw) if encoding == "gzip" else raw
                return {
                    "path": f"ui/{path}",
                    "request": headers,
                    "status": response.status,
                    "contentType": response.headers.get("Content-Type", ""),
                    "contentEncoding": encoding,
                    "etag": response.headers.get("ETag", ""),
                    "cacheControl": response.headers.get("Cache-Control", ""),
                    "wireBytes": len(raw),
                    "decodedBytes": len(body),
                    "sha256": hashlib.sha256(body).hexdigest() if response.status == 200 else "",
                }

        gz = await get(MODEL, **{"Accept-Encoding": "gzip"})
        identity = await get(MODEL, **{"Accept-Encoding": "identity"})
        results += [gz, identity]
        results.append(await get(MODEL, **{"Accept-Encoding": "identity", "If-None-Match": str(identity["etag"])}))
        for refused in ("spike/props/haunted-tree-a-v03.glb", "spike/props/a.gltf", "spike/props/a.bin", "spike/props/a.ktx2", "spike/props/a.wasm"):
            results.append(await get(refused))
        results.append(await get("spike/props/too-big.glb.json", **{"Accept-Encoding": "identity"}))
    return {"crewVersion": __version__, "pinnedSha256": PINNED_SHA256, "uiMaxBytes": _UI_MAX_BYTES, "results": results}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--crew-python-site", required=True, help="the installed Crew's site-packages directory")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--tmp", default="/tmp", help="where the throwaway data home lives (removed afterwards); Crew's own scratch tree is refused by its pinned open")
    args = parser.parse_args()
    sys.path.insert(0, args.crew_python_site)
    with tempfile.TemporaryDirectory(prefix="specter-host-probe-", dir=args.tmp) as scratch:
        # Resolved: the host refuses a UI root reached through a link (the macOS temp dir is one).
        home = Path(scratch).resolve()
        os.environ["KIROCREW_HOME"] = str(home)
        report = asyncio.run(probe(home))
    served = [r for r in report["results"] if r["status"] == 200]  # type: ignore[union-attr]
    ok = (
        len(served) == 2
        and all(r["sha256"] == PINNED_SHA256 and r["decodedBytes"] == 3689824 and r["contentType"] == "application/json" for r in served)
        and all(r["status"] == 403 for r in report["results"] if str(r["path"]).endswith((".glb", ".gltf", ".bin", ".ktx2", ".wasm")))  # type: ignore[union-attr]
        and any(r["status"] == 304 for r in report["results"])  # type: ignore[union-attr]
        and any(r["status"] == 404 for r in report["results"])  # type: ignore[union-attr]
    )
    report["ok"] = ok
    text = json.dumps(report, indent=2)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text + "\n", encoding="utf-8")
    print(text)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
