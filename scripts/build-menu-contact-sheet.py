#!/usr/bin/env python3
"""Builds the Phase 2 menu review sheets.

Reads screenshots/phase2-menus/<viewport>-<theme>/<menu>.png (written by
scripts/verify-menus.js) and writes docs/parity/menu-contact-night.png and
docs/parity/menu-contact-day.png: one row per viewport, one column per menu,
tiles letterboxed so portrait sheets and landscape popovers sit side by side.

Each tile is labelled with "<menu> @ <viewport>", and a header line states how
many menus and viewports the sheet covers, so review can point at an exact
open menu on an exact screen size.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = json.load(open(os.path.join(ROOT, "package.json"), encoding="utf-8"))["version"]
SRC = os.path.join(ROOT, "screenshots", "phase2-menus")
OUT_DIR = os.path.join(ROOT, "docs", "parity")

VIEWPORTS = ["390x844", "768x1024", "1024x768", "1280x800", "1440x900", "1920x1080"]
MENUS = [
    "msgctx", "sendMenu", "attach", "translate", "forward", "pencil",
    "chatrow", "contact", "profileMore", "avatar", "groupMore", "folder",
]
TILE_W = 236
TILE_H = 150
PAD = 10
LABEL_H = 30
HEADER_H = 50
MARGIN = 18
BG = (10, 10, 12)
FG = (232, 232, 236)
DIM = (150, 152, 162)


def load_font(size, bold=False):
    names = ["arialbd.ttf" if bold else "arial.ttf", "segoeui.ttf"]
    for name in names:
        p = os.path.join("C:\\Windows\\Fonts", name)
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except OSError:
                pass
    return ImageFont.load_default()


def build(theme, label):
    width = MARGIN * 2 + len(MENUS) * TILE_W + (len(MENUS) - 1) * PAD
    height = MARGIN * 2 + HEADER_H + len(VIEWPORTS) * (TILE_H + LABEL_H) + (len(VIEWPORTS) - 1) * PAD
    sheet = Image.new("RGB", (width, height), BG)
    draw = ImageDraw.Draw(sheet)
    font_head = load_font(22, bold=True)
    font_sub = load_font(12)
    font_label = load_font(12, bold=True)

    draw.text((MARGIN, MARGIN), label, font=font_head, fill=FG)
    draw.text(
        (MARGIN + 260, MARGIN + 6),
        "screenshots/phase2-menus — %d menus × %d viewports (open state), 390×844–1920×1080"
        % (len(MENUS), len(VIEWPORTS)),
        font=font_sub,
        fill=DIM,
    )

    top = MARGIN + HEADER_H
    for r, vp in enumerate(VIEWPORTS):
        for c, menu in enumerate(MENUS):
            p = os.path.join(SRC, "%s-%s" % (vp, theme), menu + ".png")
            x = MARGIN + c * (TILE_W + PAD)
            y = top + r * (TILE_H + LABEL_H + PAD)
            if not os.path.exists(p):
                draw.rectangle([x, y, x + TILE_W - 1, y + TILE_H - 1], outline=(120, 60, 60))
                draw.text((x + 6, y + 6), "missing " + menu, font=font_label, fill=(220, 120, 120))
                continue
            with Image.open(p) as im:
                im = im.convert("RGB")
                ratio = min(TILE_W / im.width, TILE_H / im.height)
                nw, nh = max(1, int(im.width * ratio)), max(1, int(im.height * ratio))
                im = im.resize((nw, nh), Image.LANCZOS)
                sheet.paste(im, (x + (TILE_W - nw) // 2, y + (TILE_H - nh) // 2))
            draw.rectangle([x, y, x + TILE_W - 1, y + TILE_H - 1], outline=(48, 50, 58))
            draw.text((x + 2, y + TILE_H + 4), menu, font=font_label, fill=FG)
            draw.text((x + 2, y + TILE_H + 17), vp, font=font_sub, fill=DIM)

    out = os.path.join(OUT_DIR, "menu-contact-" + theme + ".png")
    sheet.save(out, optimize=True)
    print("wrote %s (%dx%d)" % (os.path.relpath(out, ROOT), width, height))


if __name__ == "__main__":
    if not os.path.isdir(SRC):
        sys.exit("missing %s — run scripts/verify-menus.js" % SRC)
    build("night", "Night — unified menus (VXMenu)")
    build("day", "Day — unified menus (VXMenu)")
