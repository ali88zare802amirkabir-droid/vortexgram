#!/usr/bin/env python3
"""Builds the Phase 4 review sheets.

Reads screenshots/phase4/<viewport>-<theme>-rtl-<screen>.png and writes
docs/parity/phase4-contact-<theme>.png: one row per viewport, one column per
edit surface, tiles letterboxed so phone sheets and desktop panes sit side by
side. The full matrix (all viewports, both directions, both themes) lives in
screenshots/phase4/ and is asserted by scripts/verify-phase4.js.
"""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "screenshots", "phase4")
OUT_DIR = os.path.join(ROOT, "docs", "parity")

VIEWPORTS = ["390x844", "768x1024", "1280x800", "1440x900", "1920x1080"]
SCREENS = [
    "edit-group", "edit-channel", "edit-contact", "edit-profile", "edit-admin",
    "edit-members", "edit-log", "edit-invite", "mute", "info",
]
TILE_W = 200
TILE_H = 150
PAD = 10
LABEL_H = 18
HEADER_H = 44
MARGIN = 16
BG = (10, 10, 12)
FG = (232, 232, 236)
DIM = (150, 152, 162)
THEME_BG = {"night": (10, 10, 12), "day": (245, 245, 248)}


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


def build(theme):
    tiles = []
    missing = []
    for vp in VIEWPORTS:
        for screen in SCREENS:
            p = os.path.join(SRC, "%s-%s-rtl-%s.png" % (vp, theme, screen))
            if os.path.exists(p):
                tiles.append((vp, screen, p))
            else:
                missing.append(os.path.basename(p))
    cols = len(SCREENS)
    rows = len(VIEWPORTS)
    cell_w = TILE_W + PAD
    cell_h = TILE_H + LABEL_H + PAD
    width = MARGIN * 2 + cols * cell_w
    height = HEADER_H + MARGIN + LABEL_H + rows * cell_h + MARGIN
    img = Image.new("RGB", (width, height), THEME_BG.get(theme, BG))
    d = ImageDraw.Draw(img)
    big = load_font(20, True)
    small = load_font(12)
    tiny = load_font(11)
    fg = FG if theme == "night" else (22, 22, 26)
    dim = DIM if theme == "night" else (90, 92, 100)
    d.text((MARGIN, 12), "VortexGram Phase 4 - form kit and docked layout - %s - RTL" % theme, font=big, fill=fg)
    # column headers
    for c, screen in enumerate(SCREENS):
        x = MARGIN + c * cell_w
        d.text((x, HEADER_H), screen, font=small, fill=dim)
    for r, vp in enumerate(VIEWPORTS):
        y = HEADER_H + MARGIN + LABEL_H + r * cell_h
        for c, screen in enumerate(SCREENS):
            src = os.path.join(SRC, "%s-%s-rtl-%s.png" % (vp, theme, screen))
            if not os.path.exists(src):
                continue
            im = Image.open(src).convert("RGB")
            im.thumbnail((TILE_W, TILE_H), Image.LANCZOS)
            x = MARGIN + c * cell_w + (TILE_W - im.width) // 2
            yy = y + (TILE_H - im.height) // 2
            img.paste(im, (x, yy))
        d.text((MARGIN, y + TILE_H + 3), vp, font=tiny, fill=dim)
    out = os.path.join(OUT_DIR, "phase4-contact-%s.png" % theme)
    img.save(out, optimize=True)
    print("wrote", out, img.size, "missing", len(missing))


for t in ("night", "day"):
    build(t)
