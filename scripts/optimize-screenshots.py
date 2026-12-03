"""Lossy but readable WebP copies of every unique screenshot, for the compact ZIP.

Keeps the original PNGs untouched on disk; only the archive uses these optimized files.
Desktop captures are downscaled to 900px wide, mobile captures keep their 390px width.
"""
from __future__ import annotations
import hashlib
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "artifacts" / "screenshots" / "optimized"
OUT.mkdir(parents=True, exist_ok=True)

sources = []
for folder in ["artifacts/screenshots", "design-reference/original"]:
    base = ROOT / folder
    if not base.exists():
        continue
    sources.extend(p for p in base.rglob("*.png") if "optimized" not in p.parts)

mapping: dict[str, str] = {}
for src in sorted(sources):
    digest = hashlib.sha256(src.read_bytes()).hexdigest()[:16]
    if digest in mapping:
        continue
    with Image.open(src) as im:
        im = im.convert("RGB")
        if im.width > 1000:
            h = round(im.height * 900 / im.width)
            im = im.resize((900, h), Image.Resampling.LANCZOS)
        name = f"{digest}.webp"
        im.save(OUT / name, "WEBP", quality=72, method=6)
        mapping[digest] = name

(OUT / "map.json").write_text(
    json.dumps({"algorithm": "sha256-16", "files": mapping}, ensure_ascii=False, indent=2),
    encoding="utf-8",
)
print(f"unique={len(mapping)} out={OUT}")
