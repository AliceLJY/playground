"""Turn the generated stills into game assets: key the green screen, grade, trim, resize, write webp.

Usage: python prep_assets.py <raw-dir> <assets-dir>
Raw stills (Gemini web, 2026-12-09) live outside the repo; see README for the batch folder.
Needs Pillow and numpy; cwebp on PATH.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image

RAW, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)


def key_green(path, lo=0.10, hi=0.50, warm=True):
    """Alpha from how much greener than red/blue a pixel is; fringe keeps its own (dim) red and blue and loses the green.

    Un-mixing (dividing by alpha) was tried first and turned the hair fringe magenta; a dim fringe reads as wet hair at night.
    """
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    border = np.concatenate([im[:8].reshape(-1, 3), im[-8:].reshape(-1, 3), im[:, :8].reshape(-1, 3), im[:, -8:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    greenness = g - np.maximum(r, b)
    a = np.clip((hi - greenness) / (hi - lo), 0, 1) ** 1.4
    fg = im.copy()
    # warm subjects (the spider) cap green under red; cool ones (the blue slipper) under the brighter of red and blue
    fg[..., 1] = np.minimum(g, r * 0.94 + 0.01) if warm else np.minimum(g, np.maximum(r, b))
    return fg, a, bg


def grade(fg, exposure, gamma, tint, top=1.0, bottom=1.0, sat=1.0):
    """Night grade so a studio-lit still sits inside the rainy plate: darker, warmer from above, darker underneath."""
    out = np.power(np.clip(fg, 0, 1), gamma) * exposure
    lum = out.mean(axis=2, keepdims=True)
    out = lum + (out - lum) * sat
    ramp = np.linspace(top, bottom, out.shape[0], dtype=np.float32)[:, None, None]
    return np.clip(out * np.array(tint, dtype=np.float32) * ramp, 0, 1)


def trim(rgb, a, pad=6):
    ys, xs = np.where(a > 0.03)
    y0, y1 = max(ys.min() - pad, 0), min(ys.max() + pad + 1, a.shape[0])
    x0, x1 = max(xs.min() - pad, 0), min(xs.max() + pad + 1, a.shape[1])
    return rgb[y0:y1, x0:x1], a[y0:y1, x0:x1]


def save_rgba(rgb, a, name, width, q=82):
    im = Image.fromarray((np.dstack([rgb, a]) * 255 + 0.5).astype(np.uint8), 'RGBA')
    h = round(im.height * width / im.width)
    # premultiplied resize so the dark fringe does not bleed
    pm = np.asarray(im).astype(np.float32) / 255
    pm[..., :3] *= pm[..., 3:4]
    small = Image.fromarray((pm * 255 + 0.5).astype(np.uint8), 'RGBA').resize((width, h), Image.LANCZOS)
    s = np.asarray(small).astype(np.float32) / 255
    s[..., :3] = np.where(s[..., 3:4] > 0.003, s[..., :3] / np.maximum(s[..., 3:4], 0.003), 0)
    png = OUT / (name + '.png')
    Image.fromarray((np.clip(s, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(png)
    subprocess.run(['cwebp', '-quiet', '-q', str(q), '-alpha_q', '90', '-exact', str(png), '-o', str(OUT / (name + '.webp'))], check=True)
    png.unlink()
    return width, h


def save_plate(path, name, size, q=78, night=None):
    im = Image.open(path).convert('RGB').resize(size, Image.LANCZOS)
    if night:
        a = grade(np.asarray(im).astype(np.float32) / 255, **night)
        im = Image.fromarray((a * 255 + 0.5).astype(np.uint8))
    png = OUT / (name + '.png')
    im.save(png)
    subprocess.run(['cwebp', '-quiet', '-q', str(q), str(png), '-o', str(OUT / (name + '.webp'))], check=True)
    png.unlink()


meta = {}
night = dict(exposure=0.72, gamma=1.22, tint=(1.10, 0.95, 0.74), top=1.12, bottom=0.62, sat=0.85)
for name, src, width in [('spider', 'spider-1.jpeg', 1400), ('spider-lunge', 'spider-lunge-1.jpeg', 1400), ('spider-hang', 'spider-hang-1.jpeg', 1100), ('slipper', 'slipper-1.jpeg', 320)]:
    p = RAW / src
    if not p.exists():
        print('skip', src)
        continue
    fg, a, bg = key_green(p, warm=name.startswith('spider'))
    rgb = grade(fg, **night) if name.startswith('spider') else grade(fg, 0.85, 1.05, (1.0, 0.98, 0.92))
    rgb, a = trim(rgb, a)
    w, h = save_rgba(rgb, a, name, width)
    # feet line: lowest row with real coverage, as a fraction of height
    rows = np.where((a > 0.5).sum(axis=1) > 2)[0]
    meta[name] = dict(w=w, h=h, feet=round(float(rows.max() + 1) / a.shape[0], 4), bg=[round(float(x), 3) for x in bg])
    print(name, w, h, meta[name])
# act two plates came out a little brighter and cooler than act one: pull them into the same night
balcony_night = dict(exposure=0.86, gamma=1.12, tint=(1.04, 0.98, 0.88))
for name, src, size, nt in [('plate-tall', 'plate-1.jpeg', (1080, 1920), None), ('plate-wide', 'plate-wide-1.jpeg', (1920, 1080), None),
                            ('balcony-tall', 'balcony-1.jpeg', (1080, 1920), balcony_night), ('balcony-wide', 'balcony-wide-1.jpeg', (1920, 1080), balcony_night)]:
    p = RAW / src
    if p.exists():
        save_plate(p, name, size, night=nt)
        print(name, size)
(OUT / 'meta.json').write_text(json.dumps(meta, indent=1))

# exploring: one wide still per place, kept large so a phone can pan across it
for n in ['arcade', 'corner', 'alley', 'yard', 'stairs']:
    p = RAW / ('pano-%s-1.jpeg' % n)
    if p.exists():
        save_plate(p, 'pano-' + n, (2560, 1440), q=74)
        print('pano-' + n)

# the three things to find were made on one green sheet: split it at the empty columns between them
p = RAW / 'items-1.jpeg'
if p.exists():
    fg, a, bg = key_green(p, warm=False)
    fg = grade(fg, 0.82, 1.05, (1.0, 0.97, 0.9))
    cols = (a > 0.5).sum(axis=0) > 2
    runs, start = [], None
    for x, c in enumerate(list(cols) + [False]):
        if c and start is None:
            start = x
        elif not c and start is not None:
            runs.append((start, x))
            start = None
    runs = sorted(sorted(runs, key=lambda r: r[1] - r[0], reverse=True)[:3])
    for name, (x0, x1) in zip(['item-bag', 'item-torch', 'item-tincture'], runs):
        rgb, al = trim(fg[:, x0:x1], a[:, x0:x1])
        w, h = save_rgba(rgb, al, name, 360 if name == 'item-bag' else 300)
        meta[name] = dict(w=w, h=h)
        print(name, w, h)
    (OUT / 'meta.json').write_text(json.dumps(meta, indent=1))
