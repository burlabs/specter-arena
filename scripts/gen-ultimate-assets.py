#!/usr/bin/env python3
"""Convert the Spell Animation Kit V2 PNG sheets to the WebP files under ui/ultimates/.

Usage (Pillow is not a dependency of this repository; use the Python bundled with the Kiro Crew
desktop app, which has it, as docs/release/registry-proof.md does for its own tooling):

    PY=/Applications/KiroCrew.app/Contents/Resources/backend-dist/kirocrew-backend-arm64/bin/python3
    "$PY" scripts/gen-ultimate-assets.py --kit /path/to/spell-kit-v2            # write
    "$PY" scripts/gen-ultimate-assets.py --kit /path/to/spell-kit-v2 --check    # compare, write nothing

Every source PNG is checked against the kit's manifest.json (sha256, frame count, strip size) and
against verification.json before it is encoded. Each output is decoded again and must keep the
source's pixel size. The encoder settings are fixed, so the same input and the same libwebp give
the same bytes. ui/ultimates/manifest.json records both sha256 values per sheet and the encoder
versions used. A different libwebp may encode different bytes; --check then reports a sha256 mismatch
and compares the decoded pixel size only.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

from PIL import Image, features
from PIL import __version__ as PILLOW_VERSION

HEROES = ("vell", "stitch", "reeve", "rattle", "ember", "shard", "poly", "tide", "lume", "moss", "bur")
PHASES = ("charge", "launch", "flight", "impact", "dissipate")
FRAME = (512, 384)
QUALITY = 90
ALPHA_QUALITY = 100
METHOD = 4
OUT_DIR = Path(__file__).resolve().parent.parent / "ui" / "ultimates"


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def encode(png_path: Path) -> bytes:
    import io

    with Image.open(png_path) as source:
        rgba = source.convert("RGBA")
    buffer = io.BytesIO()
    rgba.save(buffer, "WEBP", quality=QUALITY, alpha_quality=ALPHA_QUALITY, method=METHOD)
    return buffer.getvalue()


def decoded_size(webp_bytes: bytes) -> tuple[int, int]:
    import io

    with Image.open(io.BytesIO(webp_bytes)) as image:
        image.load()
        return image.size


def build(kit: Path) -> tuple[dict[str, bytes], dict[str, object]]:
    kit_manifest = json.loads((kit / "manifest.json").read_text())
    verification = json.loads((kit / "verification.json").read_text())
    verified = {entry["file"]: entry for entry in verification["details"]}
    if tuple(kit_manifest["frameSize"]) != FRAME:
        raise SystemExit(f"kit frame size {kit_manifest['frameSize']} is not {list(FRAME)}")
    if set(kit_manifest["heroes"]) != set(HEROES):
        raise SystemExit("kit heroes do not match the 11 expected hero ids")

    files: dict[str, bytes] = {}
    heroes: dict[str, object] = {}
    for hero in HEROES:
        entry = kit_manifest["heroes"][hero]
        phases: dict[str, object] = {}
        for phase in PHASES:
            spec = entry["phases"][phase]
            source = kit / spec["file"]
            source_bytes = source.read_bytes()
            source_hash = sha256(source_bytes)
            if source_hash != spec["sha256"]:
                raise SystemExit(f"{source.name}: sha256 {source_hash} != kit manifest {spec['sha256']}")
            if verified[spec["file"]]["sha256"] != source_hash:
                raise SystemExit(f"{source.name}: sha256 differs from verification.json")
            frames = spec["frames"]
            expected = (frames * FRAME[0], FRAME[1])
            with Image.open(source) as probe:
                if probe.size != expected or tuple(verified[spec["file"]]["size"]) != expected:
                    raise SystemExit(f"{source.name}: size {probe.size} is not {expected}")
            webp_bytes = encode(source)
            if decoded_size(webp_bytes) != expected:
                raise SystemExit(f"{source.name}: re-encoded size differs from {expected}")
            name = f"{hero}-{phase}.webp"
            files[name] = webp_bytes
            phases[phase] = {
                "file": name,
                "frames": frames,
                "width": expected[0],
                "height": expected[1],
                "loop": spec["loop"],
                "anchor": spec["anchor"],
                "sourceFile": spec["file"],
                "sourceSha256": source_hash,
                "sourceBytes": len(source_bytes),
                "sha256": sha256(webp_bytes),
                "bytes": len(webp_bytes),
            }
        heroes[hero] = {"spellName": entry["spellName"], "phases": phases}

    manifest: dict[str, object] = {
        "schemaVersion": 1,
        "collection": kit_manifest["collection"],
        "frameSize": list(FRAME),
        "encoding": {
            "format": "webp",
            "quality": QUALITY,
            "alphaQuality": ALPHA_QUALITY,
            "method": METHOD,
            "pillow": PILLOW_VERSION,
            "libwebp": features.version("webp"),
        },
        "source": kit_manifest["source"],
        "heroes": heroes,
    }
    return files, manifest


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--kit", required=True, type=Path, help="the spell-kit-v2 folder with the source PNGs")
    parser.add_argument("--out", type=Path, default=OUT_DIR, help="output folder (default ui/ultimates)")
    parser.add_argument("--check", action="store_true", help="compare with the committed files, write nothing")
    args = parser.parse_args()

    files, manifest = build(args.kit)
    manifest_text = json.dumps(manifest, indent=2) + "\n"

    if args.check:
        problems = []
        committed_manifest = args.out / "manifest.json"
        if not committed_manifest.exists():
            problems.append("manifest.json is missing")
        for name, data in files.items():
            path = args.out / name
            if not path.exists():
                problems.append(f"{name}: missing")
            elif path.read_bytes() != data:
                problems.append(f"{name}: bytes differ from a fresh encode (libwebp {features.version('webp')})")
        if committed_manifest.exists() and committed_manifest.read_text() != manifest_text:
            problems.append("manifest.json differs from a fresh run")
        for problem in problems:
            print(f"gen-ultimate-assets: {problem}")
        print(f"gen-ultimate-assets: checked {len(files)} sheets, {len(problems)} problem(s)")
        return 1 if problems else 0

    args.out.mkdir(parents=True, exist_ok=True)
    for name, data in files.items():
        (args.out / name).write_bytes(data)
    (args.out / "manifest.json").write_text(manifest_text)
    total = sum(len(data) for data in files.values())
    print(f"gen-ultimate-assets: wrote {len(files)} sheets, {total} bytes, pillow {PILLOW_VERSION}, libwebp {features.version('webp')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
