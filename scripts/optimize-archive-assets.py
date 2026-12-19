"""Compact copies of every screenshot the deliverable archive ships.

The archive used to carry the raw PNGs (~36 MB of screenshots for a 35.6 MB
ZIP). Nothing on disk is modified: this writes downscaled copies into
artifacts/.archive-assets/, which is what scripts/build-unified-zip.js packs.

  screenshots-*      WebP quality 72, desktop captures capped at 860px wide,
                     phone captures keep their 390pt width (still @2x)
  docs-parity/*.png  palette PNG, same filename, contact sheets downscaled —
                     they are report evidence, not pixel references

Run: python scripts/optimize-archive-assets.py
"""
from __future__ import annotations

import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "artifacts" / ".archive-assets"

DESKTOP_MAX = 840
SETS = [
    "screenshots/unify-1.0.0",
    "screenshots/shell-1.0.0",
    "screenshots/phase2-menus",
    "screenshots/phase3",
    "screenshots/phase4",
    "screenshots/phase5",
    "screenshots/phase6-repro",
    "screenshots/phase6-ux",
]
SHEETS = {
    "contact-night.png": 1150,
    "contact-day.png": 1150,
    "menu-contact-night.png": 1400,
    "menu-contact-day.png": 1400,
    "phase4-contact-night.png": 1400,
    "phase4-contact-day.png": 1400,
    # Phase 7 review captures (drawer, title row, info vs management page)
    "phase7-drawer-390.png": 900,
    "phase7-title-390.png": 900,
    "phase7-title-1280.png": 900,
    "phase7-info-390.png": 900,
    "phase7-manage-390.png": 900,
    "phase7-manage-1280.png": 900,
    "phase7-manage-channel-390.png": 900,
}
# Phase 6 adds one contact sheet per width (phase5-<theme>-<dir>-<width>.png);
# every other phase5-* sheet keeps the same rule.
for _p in sorted((ROOT / "docs" / "parity").glob("phase5-*.png")):
    SHEETS.setdefault(_p.name, 1400)


def webp(src: Path, dst: Path) -> None:
    with Image.open(src) as im:
        im = im.convert("RGB")
        if im.width > DESKTOP_MAX:
            im = im.resize((DESKTOP_MAX, round(im.height * DESKTOP_MAX / im.width)), Image.LANCZOS)
        dst.parent.mkdir(parents=True, exist_ok=True)
        im.save(dst, "WEBP", quality=70, method=6)


def palette_png(src: Path, dst: Path, max_w: int) -> None:
    with Image.open(src) as im:
        im = im.convert("RGB")
        if im.width > max_w:
            im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
        dst.parent.mkdir(parents=True, exist_ok=True)
        im.convert("P", palette=Image.ADAPTIVE, colors=160).save(dst, "PNG", optimize=True)


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    raw = total = 0
    count = 0
    for rel in SETS:
        src_dir = ROOT / rel
        if not src_dir.exists():
            continue
        for src in sorted(src_dir.rglob("*.png")):
            dst = OUT / rel.replace("/", "-") / src.relative_to(src_dir).with_suffix(".webp")
            webp(src, dst)
            raw += src.stat().st_size
            total += dst.stat().st_size
            count += 1
    for name, max_w in SHEETS.items():
        src = ROOT / "docs" / "parity" / name
        if not src.exists():
            continue
        dst = OUT / "docs-parity" / name
        palette_png(src, dst, max_w)
        raw += src.stat().st_size
        total += dst.stat().st_size
        count += 1
    print(f"archive assets: {count} images, {raw / 1048576:.1f} MB -> {total / 1048576:.1f} MB")


if __name__ == "__main__":
    main()
