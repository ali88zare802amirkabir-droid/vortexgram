#!/usr/bin/env python3
"""Builds the review contact sheets for the unified shell matrix.

Reads screenshots/shell-<version>/<theme>-<dir>-<page>.png and writes
docs/parity/contact-night.png and docs/parity/contact-day.png: every screen of
one theme, RTL row group above the LTR row group, each tile labelled with its
page id so a reviewer can point at a specific screen.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = json.load(open(os.path.join(ROOT, "package.json"), encoding="utf-8"))["version"]
SRC = os.path.join(ROOT, "screenshots", "shell-" + VERSION)
OUT_DIR = os.path.join(ROOT, "docs", "parity")

PAGES = [
    "chats",
    "contacts",
    "settings",
    "settings-privacy",
    "settings-appearance",
    "profile-edit",
    "own-profile",
    "user-profile",
    "channel-info",
    "group-info",
    "group-room",
]
COLS = 6
TILE_W = 234
PAD = 12
LABEL_H = 22
HEADER_H = 46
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
    shots = []
    for d in ("rtl", "ltr"):
        for page in PAGES:
            p = os.path.join(SRC, "%s-%s-%s.png" % (theme, d, page))
            if not os.path.exists(p):
                sys.exit("missing %s — run scripts/capture-shell.js" % p)
            shots.append((d, page, p))

    rows = (len(shots) + COLS - 1) // COLS
    with Image.open(shots[0][2]) as first:
        ratio = first.height / first.width
    tile_h = int(round(TILE_W * ratio))
    width = MARGIN * 2 + COLS * TILE_W + (COLS - 1) * PAD
    height = MARGIN * 2 + HEADER_H + rows * (tile_h + LABEL_H) + (rows - 1) * PAD

    sheet = Image.new("RGB", (width, height), BG)
    draw = ImageDraw.Draw(sheet)
    font_head = load_font(22, bold=True)
    font_label = load_font(13, bold=True)
    font_sub = load_font(12)

    draw.text((MARGIN, MARGIN), label, font=font_head, fill=FG)
    draw.text(
        (MARGIN + 210, MARGIN + 6),
        "screenshots/shell-%s — %d screens × 2 directions, 390×844 DPR2"
        % (VERSION, len(PAGES)),
        font=font_sub,
        fill=DIM,
    )

    top = MARGIN + HEADER_H
    for i, (d, page, p) in enumerate(shots):
        col = i % COLS
        row = i // COLS
        x = MARGIN + col * (TILE_W + PAD)
        y = top + row * (tile_h + LABEL_H + PAD)
        with Image.open(p) as im:
            im = im.convert("RGB").resize((TILE_W, tile_h), Image.LANCZOS)
            sheet.paste(im, (x, y))
        draw.rectangle([x, y, x + TILE_W - 1, y + tile_h - 1], outline=(48, 50, 58))
        name = page + (" · RTL" if d == "rtl" else " · LTR")
        draw.text((x + 2, y + tile_h + 5), name, font=font_label, fill=FG)

    out = os.path.join(OUT_DIR, "contact-" + theme + ".png")
    sheet.save(out, optimize=True)
    print("wrote %s (%dx%d)" % (os.path.relpath(out, ROOT), width, height))


if __name__ == "__main__":
    if not os.path.isdir(SRC):
        sys.exit("missing %s — run scripts/capture-shell.js" % SRC)
    build("night", "Night — unified shell")
    build("day", "Day — unified shell")
