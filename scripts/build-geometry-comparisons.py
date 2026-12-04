"""Build side-by-side and difference images for the Telegram geometry audit."""
from pathlib import Path
from PIL import Image, ImageChops, ImageEnhance, ImageDraw

root = Path(__file__).resolve().parent.parent
base = root / 'artifacts' / 'telegram-geometry-comparison'
areas = ['application-shell','sidebar','conversation-list','chat-header','messages',
         'composer','profile','group','channel','bot','settings','dialogs','mobile']
views = ['desktop','laptop','tablet','mobile']

for area in areas:
    d = base / area
    ref = d / 'reference.png'
    for view in views:
        before = d / f'{area}-{view}-before.png'
        after = d / f'{area}-{view}-after.png'
        if not before.exists() or not after.exists():
            continue
        b = Image.open(before).convert('RGB')
        a = Image.open(after).convert('RGB')
        if b.size != a.size:
            a = a.resize(b.size, Image.LANCZOS)
        panels = []
        labels = []
        if ref.exists():
            r = Image.open(ref).convert('RGB')
            r.thumbnail((b.width, b.height), Image.LANCZOS)
            panels.append(r); labels.append('Telegram reference')
        panels += [b, a]
        labels += ['VortexGram before', 'VortexGram after']
        h = max(p.height for p in panels) + 30
        w = sum(p.width for p in panels) + 12 * (len(panels) + 1)
        canvas = Image.new('RGB', (w, h), (18, 18, 22))
        draw = ImageDraw.Draw(canvas)
        x = 12
        for p, label in zip(panels, labels):
            draw.text((x, 8), label, fill=(235, 235, 245))
            canvas.paste(p, (x, 28))
            x += p.width + 12
        canvas.save(d / f'{area}-{view}-comparison.png')

        diff = ImageChops.difference(b, a)
        diff = ImageEnhance.Contrast(diff).enhance(2.5)
        diff.save(d / f'{area}-{view}-diff.png')
print('comparisons built')
