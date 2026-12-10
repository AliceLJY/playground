"""Cut the odd things for the arcade loop out of edited copies of the arcade still.

Usage: python make_patches.py <raw-dir> <assets-dir> [preview-dir]
Each edited copy is raw/corridor-<id>-1.jpeg (Gemini web, asked to change one thing and keep the rest; see the README).
A generative edit never keeps the rest exactly, so only the part that really changed is kept: the difference to the
original is blurred, thresholded and limited to a box around the expected spot, then saved as a small RGBA patch that
the game draws over the untouched still. Everything outside the patch is the original pixel for pixel, so a player
cannot see a difference that is not the intended one.
Needs Pillow and numpy; cwebp on PATH.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

RAW, OUT = Path(sys.argv[1]), Path(sys.argv[2])
PREVIEW = Path(sys.argv[3]) if len(sys.argv) > 3 else None
SIZE = (2560, 1440)
# search box per odd thing, as fractions of the still: [u0, v0, u1, v1]; the patch is the changed part inside it
BOXES = {
    'meterbox': [0.74, 0.10, 0.95, 0.52],
    'shutter': [0.66, 0.0, 0.90, 1.0],
    'eggsac': [0.28, 0.55, 0.50, 0.80],
    'redpaper': [0.86, 0.15, 1.0, 0.75],
    'smallspider': [0.18, 0.15, 0.36, 0.65],
}
FEATHER = 10   # px of soft edge, at the 2560-wide size


def load(p):
    return np.asarray(Image.open(p).convert('RGB').resize(SIZE, Image.LANCZOS), dtype=np.float32) / 255


def blur(a, r):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255


orig = load(RAW / 'pano-arcade-1.jpeg')
meta = {}
for name, box in BOXES.items():
    p = RAW / ('corridor-%s-1.jpeg' % name)
    if not p.exists():
        print('skip', name)
        continue
    edit = load(p)
    d = np.abs(edit - orig).max(axis=2)
    outside = d.copy()
    x0, y0, x1, y1 = int(box[0] * SIZE[0]), int(box[1] * SIZE[1]), int(box[2] * SIZE[0]), int(box[3] * SIZE[1])
    outside[y0:y1, x0:x1] = 0
    # the change: blurred difference above the drift level, inside the box
    m = blur(d, 5)
    drift = float(np.percentile(m, 90))
    a = np.clip((m - drift * 2.2) / 0.06, 0, 1)
    box_mask = np.zeros_like(a)
    box_mask[y0:y1, x0:x1] = 1
    a = a * box_mask
    # grow a little so the edge of the change is included, then soften
    a = blur((blur(a, 6) > 0.02).astype(np.float32), FEATHER) * box_mask
    ys, xs = np.where(a > 0.01)
    if not len(xs):
        print(name, 'no change found inside its box')
        continue
    px0, px1, py0, py1 = max(xs.min() - 2, 0), min(xs.max() + 3, SIZE[0]), max(ys.min() - 2, 0), min(ys.max() + 3, SIZE[1])
    rgba = np.dstack([edit[py0:py1, px0:px1], a[py0:py1, px0:px1]])
    png = OUT / ('odd-%s.png' % name)
    Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA').save(png)
    subprocess.run(['cwebp', '-quiet', '-q', '80', '-alpha_q', '90', '-exact', str(png), '-o', str(OUT / ('odd-%s.webp' % name))], check=True)
    png.unlink()
    meta[name] = [round(px0 / SIZE[0], 5), round(py0 / SIZE[1], 5), round(px1 / SIZE[0], 5), round(py1 / SIZE[1], 5)]
    changed = float((a > 0.5).sum()) / (SIZE[0] * SIZE[1])
    print(name, 'patch', px1 - px0, 'x', py1 - py0, 'at', meta[name], 'covers %.2f%% of the still' % (changed * 100),
          'drift outside box p99 %.3f' % float(np.percentile(blur(outside, 5), 99)))
    if PREVIEW:
        PREVIEW.mkdir(parents=True, exist_ok=True)
        comp = orig * (1 - a[..., None]) + edit * a[..., None]
        Image.fromarray((comp * 255 + 0.5).astype(np.uint8)).resize((1600, 900)).save(PREVIEW / ('odd-%s.png' % name))
        Image.fromarray((a * 255).astype(np.uint8)).resize((800, 450)).save(PREVIEW / ('mask-%s.png' % name))
(OUT / 'odd.json').write_text(json.dumps(meta, indent=1))
