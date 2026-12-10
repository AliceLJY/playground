"""Act three assets: the two rooftop plates and the six pieces of laundry (one green-screen sheet, split at the empty columns).

Usage: python prep_roof.py <raw-dir> <assets-dir>
Raw stills (Gemini web, 2026-12-10): roof-tall-1.jpeg, roof-wide-1.jpeg, laundry-1.jpeg; prompts in the batch folder (see README).
Needs Pillow and numpy; cwebp on PATH.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image

RAW, OUT = Path(sys.argv[1]), Path(sys.argv[2])
NAMES = ['vest', 'sheet', 'trousers', 'towel', 'shirt', 'jacket']


def webp(arr_rgba_or_rgb, name, q=78):
    png = OUT / (name + '.png')
    Image.fromarray(arr_rgba_or_rgb).save(png)
    args = ['cwebp', '-quiet', '-q', str(q)] + (['-alpha_q', '90', '-exact'] if arr_rgba_or_rgb.shape[2] == 4 else []) + [str(png), '-o', str(OUT / (name + '.webp'))]
    subprocess.run(args, check=True)
    png.unlink()


# plates: resized only, like the street and balcony plates
for name, src, size in [('roof-tall', 'roof-tall-1.jpeg', (1080, 1920)), ('roof-wide', 'roof-wide-1.jpeg', (1920, 1080))]:
    p = RAW / src
    if p.exists():
        webp(np.asarray(Image.open(p).convert('RGB').resize(size, Image.LANCZOS)), name)
        print(name, size)

# laundry: key the green (pale fabrics, so green is capped under the brighter of red and blue, not under red alone),
# then a night grade: darker and warmer; the backlight glow is added in code
im = np.asarray(Image.open(RAW / 'laundry-1.jpeg').convert('RGB')).astype(np.float32) / 255
r, g, b = im[..., 0], im[..., 1], im[..., 2]
green = g - np.maximum(r, b)
a = np.clip((0.42 - green) / 0.32, 0, 1) ** 1.3
fg = im.copy()
fg[..., 1] = np.minimum(g, np.maximum(r, b))
fg = np.clip(fg * np.array([0.78, 0.7, 0.58]) * 0.92, 0, 1) ** 1.08
cols = (a > 0.5).sum(axis=0) > 3
runs, start = [], None
for x, c in enumerate(list(cols) + [False]):
    if c and start is None:
        start = x
    elif not c and start is not None:
        runs.append((start, x))
        start = None
runs = sorted(sorted(runs, key=lambda r: r[1] - r[0], reverse=True)[:6])
# the shirt's sleeve touches the jacket on the sheet: split the widest run at its thinnest column until there are six
cover = (a > 0.5).sum(axis=0)
while len(runs) < 6:
    x0, x1 = max(runs, key=lambda r: r[1] - r[0])
    mid = x0 + (x1 - x0) // 4 + int(np.argmin(cover[x0 + (x1 - x0) // 4: x1 - (x1 - x0) // 4]))
    runs.remove((x0, x1))
    runs = sorted(runs + [(x0, mid), (mid + 1, x1)])
meta = {}
for name, (x0, x1) in zip(NAMES, runs):
    sub_a = a[:, x0:x1].copy()
    # keep only the widest run of covered columns (drops a neighbour's sleeve tip caught at the edge)
    cc = (sub_a > 0.5).sum(axis=0) > 3
    best, cur = (0, 0), None
    for x, c in enumerate(list(cc) + [False]):
        if c and cur is None:
            cur = x
        elif not c and cur is not None:
            if x - cur > best[1] - best[0]:
                best = (cur, x)
            cur = None
    sub_a[:, :best[0]] = 0
    sub_a[:, best[1]:] = 0
    x0, x1 = x0 + best[0], x0 + best[1]
    sub_a = sub_a[:, best[0]:best[1]]
    rows = np.where((sub_a > 0.5).sum(axis=1) > 2)[0]
    y0, y1 = rows.min(), rows.max() + 1
    piece = sub_a[y0:y1]
    # keep only the biggest connected blob (a neighbour's sleeve tip cut off at the split is a separate small blob)
    small = np.asarray(Image.fromarray((piece > 0.3).astype(np.uint8) * 255).resize((max(1, piece.shape[1] // 4), max(1, piece.shape[0] // 4)), Image.NEAREST)) > 0
    lab = np.zeros(small.shape, np.int32); n = 0; sizes = {}
    for sy, sx in zip(*np.where(small)):
        if lab[sy, sx]:
            continue
        n += 1; stack = [(sy, sx)]; lab[sy, sx] = n; cnt = 0
        while stack:
            cy, cx = stack.pop(); cnt += 1
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < small.shape[0] and 0 <= nx < small.shape[1] and small[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = n; stack.append((ny, nx))
        sizes[n] = cnt
    keep = max(sizes, key=sizes.get)
    mask = np.asarray(Image.fromarray(((lab == keep) * 255).astype(np.uint8)).resize((piece.shape[1], piece.shape[0]), Image.NEAREST)) > 0
    mask = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(__import__('PIL.ImageFilter', fromlist=['MaxFilter']).MaxFilter(9)), dtype=np.float32) / 255
    rgba = np.dstack([fg[y0:y1, x0:x1], piece * mask])
    h, w = rgba.shape[:2]
    width = 420 if name == 'sheet' else 300
    out = Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA').resize((width, round(h * width / w)), Image.LANCZOS)
    webp(np.asarray(out), 'cloth-' + name)
    meta[name] = {'w': out.width, 'h': out.height}
    print('cloth-' + name, out.width, out.height)
(OUT / 'cloth.json').write_text(json.dumps(meta, indent=1))
