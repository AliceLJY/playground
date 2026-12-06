"""Cut the generated green-screen pictures into game layers.

Usage: python tools/prep_assets.py <generation dir>
Needs Pillow + numpy. Inputs (all the same framing, 944x1104 after resize):
  base-pad.png   dry, dusty-looking-later base (Gemini, padded with green)
  e-wet.png      same picture, body soaked (Grok edit)
  e-fluffy.png   same picture, body blow-dried into a ball (Grok edit)
  h-annoyed/hiss/comfy/shock.png   same picture, only the head changed (Grok edit)
Writes assets/*.webp and src/cat-data.js. Each edit is shifted so its head lines up with the base head
(the head layer is drawn on top of every body, so the neck is where a misalignment would show).
"""
import sys, os, json
import numpy as np
from PIL import Image

SRC = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'assets')
os.makedirs(OUT, exist_ok=True)
W, H = 944, 1104
CROP = (132, 140, 836, 1040)          # x0, y0, x1, y1 — fits the fluffy ball with margin
HEAD = dict(cx=479, cy=316, rx=150, ry=140)
EYES = [(425, 334), (527, 336)]         # keep the green eyes out of the despill
WATER_Y = 773                           # tub water surface, ~28% of the cat's height is under water
GW, GH = 48, 60


def load(name):
    a = np.asarray(Image.open(os.path.join(SRC, name + '.png')).convert('RGB').resize((W, H), Image.LANCZOS)).astype(np.float32)
    g = a[..., 1] - np.maximum(a[..., 0], a[..., 2])
    al = np.clip(1 - (g - 18) / (55 - 18), 0, 1)
    return a, al


def head_shift(al, ref):
    best = None
    for dy in range(-16, 17):
        for dx in range(-12, 13):
            e = np.abs(al[170 + dy:450 + dy, 320 + dx:640 + dx] - ref[170:450, 320:640]).mean()
            if best is None or e < best[0]:
                best = (e, dx, dy)
    return best[1], best[2]


def roll(arr, dx, dy):
    """move content by (-dx, -dy) so that a picture whose head sits at +dx,+dy lines up with the base"""
    out = np.zeros_like(arr)
    ys = slice(max(0, -dy), H - max(0, dy)); yd = slice(max(0, dy), H - max(0, -dy))
    xs = slice(max(0, -dx), W - max(0, dx)); xd = slice(max(0, dx), W - max(0, -dx))
    out[ys, xs] = arr[yd, xd]
    return out


def despill(a, al):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    lim = np.maximum(r, b) + 3
    yy, xx = np.mgrid[0:H, 0:W]
    keep = np.zeros((H, W), bool)
    for ex, ey in EYES:
        keep |= (xx - ex) ** 2 + (yy - ey) ** 2 < 30 ** 2
    g2 = np.where(keep, g, np.minimum(g, lim))
    out = np.stack([r, g2, b], -1)
    # edge pixels: premultiplied fringe toward the fur colour, not the green
    return out


def save(a, al, name, mask=None):
    if mask is not None:
        al = al * mask
    rgba = np.dstack([np.clip(a, 0, 255), np.clip(al * 255, 0, 255)]).astype(np.uint8)
    im = Image.fromarray(rgba, 'RGBA').crop(CROP)
    if mask is not None:
        bb = im.getbbox()
        im = im.crop(bb)
        im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=86, method=6)
        return bb
    im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=86, method=6)
    return None


base, ba = load('base-pad')
yy, xx = np.mgrid[0:H, 0:W]
# lower half: an ellipse (a bit deeper so an open mouth fits); upper half: only the sides are cut, so the ears stay whole
ry = np.where(yy < HEAD['cy'], 10 ** 6, HEAD['ry'] * 1.08)
d = np.sqrt(((xx - HEAD['cx']) / HEAD['rx']) ** 2 + ((yy - HEAD['cy']) / ry) ** 2)
head_mask = np.clip((1 - d) / 0.1, 0, 1)

layers = {}
for name, src in [('dry', 'base-pad'), ('wet', 'e-wet'), ('fluffy', 'e-fluffy')]:
    a, al = (base, ba) if src == 'base-pad' else load(src)
    dx, dy = (0, 0) if src == 'base-pad' else head_shift(al, ba)
    a, al = roll(a, dx, dy), roll(al, dx, dy)
    layers[name] = al
    save(despill(a, al), al, name)
    print(name, 'shift', dx, dy)

heads = {}
for name, src in [('calm', 'base-pad'), ('annoyed', 'h-annoyed'), ('hiss', 'h-hiss'), ('comfy', 'h-comfy'), ('shock', 'h-shock')]:
    a, al = (base, ba) if src == 'base-pad' else load(src)
    dx, dy = (0, 0) if src == 'base-pad' else head_shift(al, ba)
    a, al = roll(a, dx, dy), roll(al, dx, dy)
    bb = save(despill(a, al), al, 'head-' + name, head_mask)
    heads[name] = [bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]]
    print('head', name, 'shift', dx, dy, 'box', heads[name])

cw, ch = CROP[2] - CROP[0], CROP[3] - CROP[1]
union = np.maximum(layers['dry'], layers['fluffy'])
fur = Image.fromarray((np.maximum(layers['dry'], layers['wet']) * 255).astype(np.uint8))
# dilate the cat area a little so foam and fluff can reach just past the outline
from PIL import ImageFilter
u = Image.fromarray((union * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(15))
union_d = np.asarray(u).astype(np.float32) / 255
fur_d = np.asarray(fur.filter(ImageFilter.MaxFilter(7))).astype(np.float32) / 255
rows = []
for j in range(GH):
    row = ''
    for i in range(GW):
        x0 = CROP[0] + i * cw / GW; x1 = x0 + cw / GW
        y0 = CROP[1] + j * ch / GH; y1 = y0 + ch / GH
        cy = (y0 + y1) / 2; cx = (x0 + x1) / 2
        sl = (slice(int(y0), int(y1) + 1), slice(int(x0), int(x1) + 1))
        dry = layers['dry'][sl].mean(); area = union_d[sl].max(); has_fur = fur_d[sl].mean() > 0.35
        in_head = abs(cx - HEAD['cx']) <= HEAD['rx'] if cy < HEAD['cy'] else ((cx - HEAD['cx']) / HEAD['rx']) ** 2 + ((cy - HEAD['cy']) / HEAD['ry']) ** 2 <= 1
        if dry > 0.5 and not in_head and cy < WATER_Y:
            row += '2'
        elif area > 0.05 and has_fur:
            row += '1'          # fur that does not count toward progress (outline, ears' sides, under water)
        elif area > 0.05:
            row += '3'          # only the blown-dry ball reaches here: it can fluff, nothing else
        else:
            row += '0'
    rows.append(row)

data = dict(
    w=cw, h=ch, aspect=cw / ch,
    waterY=(WATER_Y - CROP[1]) / ch,
    head=dict(cx=(HEAD['cx'] - CROP[0]) / cw, cy=(HEAD['cy'] - CROP[1]) / ch, rx=HEAD['rx'] / cw, ry=HEAD['ry'] / ch * 0.92, top=0),
    heads=heads,
    mask=rows,
)
with open(os.path.join(HERE, '..', 'src', 'cat-data.js'), 'w') as f:
    f.write('// generated by tools/prep_assets.py — do not edit by hand\n')
    f.write('window.BathCat=' + json.dumps(data, separators=(',', ':')) + ';\n')
print('body cells', sum(r.count('2') for r in rows), 'area cells', sum(r.count('1') + r.count('2') for r in rows))
