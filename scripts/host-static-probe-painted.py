"""Request the painted-map's 7 baked assets through the Crew host's own UI static route handler (dev tool, not shipped).

Runs the installed Crew's `kiro_crew.apps.routes_static.handle_app_ui_file` in a throwaway aiohttp server on 127.0.0.1, against a
copy of `ui/spike/` under a scratch KIROCREW_HOME. It reads the installed Crew's code and nothing else of it: no config, no app
record, no running gateway is touched. Companion to `scripts/host-static-probe.py` (the Haunted Tree .glb.json probe): the
painted-map ships no .glb, so every asset it fetches (`painted.ts`'s own `load`/`json` calls) is already in `_ALLOWED_EXTENSIONS`
(.webp, .json) with no extension workaround needed. This probe is the evidence that each of those 7 files actually serves
through the real handler, with the right content type, hash and byte count, and that conditional GET (ETag/304) works on them.

    <crew python> scripts/host-static-probe-painted.py --crew-python-site <site-packages> [--out report.json]

Crew's bundled interpreter is `/Applications/KiroCrew.app/Contents/Resources/backend-dist/kirocrew-backend/bin/python3`.
"""

from __future__ import annotations

import argparse
import asyncio
import gzip
import hashlib
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = "specter-arena"
ASSET_DIR = "spike/painted/assets"
# path (relative to ui/) -> (expected content type, expected byte count once decoded)
ASSETS = {
    f"{ASSET_DIR}/ground.webp": "image/webp",
    f"{ASSET_DIR}/cutouts.webp": "image/webp",
    f"{ASSET_DIR}/falls.webp": "image/webp",
    f"{ASSET_DIR}/backdrop.webp": "image/webp",
    f"{ASSET_DIR}/curtains.json": "application/json",
    f"{ASSET_DIR}/nav.json": "application/json",
    f"{ASSET_DIR}/layers.json": "application/json",
}


def _sha256_and_size(path: Path) -> tuple[str, int]:
    data = path.read_bytes()
    return hashlib.sha256(data).hexdigest(), len(data)


async def probe(home: Path) -> dict[str, object]:
    from aiohttp import ClientSession, web
    from aiohttp.test_utils import TestServer
    from kiro_crew import __version__
    from kiro_crew.apps.routes_static import _UI_MAX_BYTES, handle_app_ui_file

    ui = home / "apps" / APP / "ui"
    shutil.copytree(ROOT / "ui" / "spike", ui / "spike")
    expected = {rel: _sha256_and_size(ROOT / "ui" / "spike" / rel.removeprefix("spike/")) for rel in ASSETS}
    # A file over the UI size cap, and a disallowed extension that does not exist in this tree, so the refusal is proven
    # against the real handler rather than assumed from reading the allowlist.
    over = ui / "spike" / "painted" / "assets" / "too-big.webp"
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
                body = gzip.decompress(raw) if encoding == "gzip" else raw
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

        for rel in ASSETS:
            identity = await get(rel, **{"Accept-Encoding": "identity"})
            results.append(identity)
            if identity["status"] == 200:
                results.append(await get(rel, **{"Accept-Encoding": "identity", "If-None-Match": str(identity["etag"])}))
        results.append(await get(f"{ASSET_DIR}/does-not-exist.webp", **{"Accept-Encoding": "identity"}))
        for refused in (f"{ASSET_DIR}/x.glb", f"{ASSET_DIR}/x.gltf", f"{ASSET_DIR}/x.ktx2", f"{ASSET_DIR}/x.wasm"):
            results.append(await get(refused))
        results.append(await get(f"{ASSET_DIR}/too-big.webp", **{"Accept-Encoding": "identity"}))
    return {"crewVersion": __version__, "uiMaxBytes": _UI_MAX_BYTES, "expected": expected, "results": results}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--crew-python-site", required=True, help="the installed Crew's site-packages directory")
    parser.add_argument("--out", type=Path)
    parser.add_argument("--tmp", default="/tmp", help="where the throwaway data home lives (removed afterwards); Crew's own scratch tree is refused by its pinned open")
    args = parser.parse_args()
    sys.path.insert(0, args.crew_python_site)
    with tempfile.TemporaryDirectory(prefix="specter-host-probe-painted-", dir=args.tmp) as scratch:
        # Resolved: the host refuses a UI root reached through a link (the macOS temp dir is one).
        home = Path(scratch).resolve()
        os.environ["KIROCREW_HOME"] = str(home)
        report = asyncio.run(probe(home))

    expected: dict[str, tuple[str, int]] = report["expected"]  # type: ignore[assignment]
    served = [r for r in report["results"] if str(r["path"]).startswith(f"ui/{ASSET_DIR}/") and not str(r["path"]).endswith(("too-big.webp", "does-not-exist.webp")) and r["status"] == 200]  # type: ignore[union-attr]
    ok = (
        len(served) == len(ASSETS)
        and all(r["sha256"] == expected[str(r["path"]).removeprefix("ui/")][0] and r["decodedBytes"] == expected[str(r["path"]).removeprefix("ui/")][1] and r["contentType"] == ASSETS[str(r["path"]).removeprefix("ui/")] for r in served)
        and all(r["status"] == 403 for r in report["results"] if str(r["path"]).endswith((".glb", ".gltf", ".ktx2", ".wasm")))  # type: ignore[union-attr]
        and any(r["status"] == 304 for r in report["results"])  # type: ignore[union-attr]
        and any(r["status"] == 404 and "does-not-exist" in str(r["path"]) for r in report["results"])  # type: ignore[union-attr]
        # A file over _UI_MAX_BYTES fails the same fstat gate as a missing file (_open_ui_file returns "not_found"): 404, not 409.
        and any(r["status"] == 404 and "too-big" in str(r["path"]) for r in report["results"])  # type: ignore[union-attr]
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
