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
from PIL import Image, ImageFilter

SRC = sys.argv[1]
CAT = sys.argv[2] if len(sys.argv) > 2 else 'sanhua'
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'assets', CAT)
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.join(HERE, '..', 'src', 'cats'), exist_ok=True)
W, H = 944, 1104
CW, CH = 704, 900                       # every cat is cut to the same size, so the game's textures fit all of them
GW, GH = 48, 60
# hand-checked head ellipses (picture px at 944x1104); other cats are measured from the outline and checked on an overlay
OVERRIDE = json.load(open(os.path.join(HERE, 'cats.json')))


def load_rgb(name):
    return np.asarray(Image.open(os.path.join(SRC, name + '.png')).convert('RGB').resize((W, H), Image.LANCZOS)).astype(np.float32)


def key(a):
    g = a[..., 1] - np.maximum(a[..., 0], a[..., 2])
    al = np.clip(1 - (g - 18) / (55 - 18), 0, 1)
    # shave the outermost pixel: the generators draw a thin dark rim where fur meets the green
    return np.asarray(Image.fromarray((al * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))).astype(np.float32) / 255


def load(name):
    a = load_rgb(name)
    return a, key(a)


def warp(img, s, dx, dy, fill=0.0):
    """resample so that the edit's head (scaled by s about the base head centre, moved by dx,dy) lands on the base head"""
    cx, cy = HEAD['cx'], HEAD['cy']
    data = (s, 0, cx - cx * s + dx, 0, s, cy - cy * s + dy)
    chans = [img] if img.ndim == 2 else [img[..., i] for i in range(img.shape[2])]
    fills = [fill] * len(chans) if np.isscalar(fill) else list(fill)
    out = [np.asarray(Image.fromarray(c.astype(np.float32), 'F').transform((W, H), Image.AFFINE, data, Image.BILINEAR, fillcolor=f))
           for c, f in zip(chans, fills)]
    return out[0] if img.ndim == 2 else np.stack(out, -1)


def hp(img):
    lum = img[..., 0] * 0.3 + img[..., 1] * 0.59 + img[..., 2] * 0.11
    blur = np.asarray(Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32)
    return lum - blur


def cheek_width(al):
    """head width across the cheeks (rows from the head centre down to near the chin), median over rows"""
    w = []
    for y in range(HEAD['cy'] - int(HEAD['ry'] * 0.1), HEAD['cy'] + int(HEAD['ry'] * 0.5), 3):
        xs = np.where(al[y, HEAD['cx'] - int(HEAD['rx'] * 1.3):HEAD['cx'] + int(HEAD['rx'] * 1.3)] > 0.5)[0]
        if len(xs):
            w.append(xs.max() - xs.min())
    return float(np.median(w)) if w else 1.0


def face_align(a, ref_a, ref_al):
    """Expression heads: size from the cheek width (the outline below the ears hardly changes with the face), then the
    position from the eyes-and-nose band, scored on the 70% of pixels that match best (a narrowed eye or an open mouth
    stays out of the vote). Works where head_align fails, e.g. a black cat whose fur has almost no pattern."""
    # cheek widths are measured at the base's head position; the edit may sit up to ~30 px off, so take the median of
    # a few vertical offsets
    al = key(a)
    s = 1.0
    ws = []
    for oy in (-24, -12, 0, 12, 24):
        sh = np.roll(al, -oy, axis=0)
        ws.append(cheek_width(sh))
    s = float(np.clip(np.median(ws) / cheek_width(ref_al), 0.85, 1.2))
    ya, yb = HEAD['cy'] - int(HEAD['ry'] * 0.2), HEAD['cy'] + int(HEAD['ry'] * 0.5)
    xa, xb = HEAD['cx'] - int(HEAD['rx'] * 0.6), HEAD['cx'] + int(HEAD['rx'] * 0.6)
    R = hp(ref_a)[ya:yb, xa:xb]
    A0 = warp(hp(a), s, 0, 0)
    best = None
    for dy in range(-36, 37, 2):
        for dx in range(-24, 25, 2):
            sa, sb = ya + int(round(dy * 1.0)), xa + int(round(dx * 1.0))
            if sa < 0 or sb < 0:
                continue
            d = np.abs(A0[sa:sa + (yb - ya), sb:sb + (xb - xa)] - R).ravel()
            e = np.partition(d, int(d.size * 0.7))[:int(d.size * 0.7)].mean()
            if best is None or e < best[0]:
                best = (e, dx, dy)
    # warp() takes the offset in the edit's own pixels before scaling about the centre; a shift found after scaling
    # is the same offset scaled back
    return round(s, 3), int(round(best[1] * s)), int(round(best[2] * s))


def head_align(a, ref_a):
    """Line an edit up with the base face. Grok sometimes moves the head and sometimes draws it a little bigger or smaller,
    so search size and position together. Each candidate is scored on the half of the face pixels that match best:
    whatever the expression changed (eyes, mouth, ears) falls into the other half and stops voting."""
    ya, yb = HEAD['cy'] - int(HEAD['ry'] * 0.8), HEAD['cy'] + int(HEAD['ry'] * 0.8)
    xa, xb = HEAD['cx'] - int(HEAD['rx'] * 0.8), HEAD['cx'] + int(HEAD['rx'] * 0.8)
    R = hp(ref_a)[ya:yb:2, xa:xb:2]
    A0 = hp(a)

    def score(s, dx, dy):
        d = np.abs(warp(A0, s, dx, dy)[ya:yb:2, xa:xb:2] - R).ravel()
        return np.partition(d, d.size // 2)[:d.size // 2].mean()
    best = None
    for s in np.arange(0.86, 1.161, 0.03):
        for dy in range(-30, 31, 3):
            for dx in range(-21, 22, 3):
                e = score(s, dx, dy)
                if best is None or e < best[0]:
                    best = (e, s, dx, dy)
    e0, s0, x0_, y0_ = best
    for s in (s0 - 0.015, s0, s0 + 0.015):
        for dy in range(y0_ - 2, y0_ + 3):
            for dx in range(x0_ - 2, x0_ + 3):
                e = score(s, dx, dy)
                if e < best[0]:
                    best = (e, s, dx, dy)
    return round(float(best[1]), 3), best[2], best[3]


def despill(a, al, key):
    """Edge pixels are a mix of fur and the green screen: take the green back out (fur = (seen - (1-alpha)*green)/alpha),
    then clamp any green that is left above the red/blue channels, except in the eyes, which may really be green."""
    k = np.array(key, np.float32)
    al3 = al[..., None]
    edge = (al3 > 0.02) & (al3 < 0.98)
    unmixed = np.clip((a - (1 - al3) * k) / np.maximum(al3, 0.08), 0, 255)
    a = np.where(edge, unmixed, a)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # 'max' (default): green may not exceed the larger of red and blue. 'average' (cats.json "despill"): it may not
    # exceed their mean - for a white chin in shadow, where 'max' leaves an olive cast (green level with red, blue low)
    avg = OVERRIDE.get(CAT, {}).get('despill') == 'average'
    lim = (r + b) / 2 + 3 if avg else np.maximum(r, b) + 3
    yy, xx = np.mgrid[0:H, 0:W]
    keep = np.zeros((H, W), bool)
    for ex, ey in EYES:
        keep |= (xx - ex) ** 2 + (yy - ey) ** 2 < 30 ** 2
    g2 = np.where(keep, g, np.minimum(g, lim))
    # put the clamped-off green back as grey, so a white chin that caught green light stays white instead of going dull
    ex = (g - g2) * 0.5
    if avg:   # spread it over all three channels, or a large clamp would tint the white pink
        ex = (g - g2) / 3
        return np.stack([np.clip(r + ex, 0, 255), np.clip(g2 + ex, 0, 255), np.clip(b + ex, 0, 255)], -1)
    return np.stack([np.clip(r + ex, 0, 255), g2, np.clip(b + ex, 0, 255)], -1)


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
KEY = base[8:40, 8:40].reshape(-1, 3).mean(0)          # the green of this picture's screen
yy, xx = np.mgrid[0:H, 0:W]
# measure the cat: ear tips to paws, and the middle of the head from the top quarter of the outline
rows = np.where(ba.max(1) > 0.5)[0]
TOP, BOT = int(rows.min()), int(rows.max())
TALL = BOT - TOP
k = TALL / 818.0                        # 818 px = the calico, whose head was fitted by hand
band = ba[TOP:TOP + int(0.3 * TALL)]
cols = np.where(band.max(0) > 0.5)[0]
cx_auto = int(round((cols.min() + cols.max()) / 2))
o = OVERRIDE.get(CAT, {}).get('head', {})
HEAD = dict(cx=o.get('cx', cx_auto), cy=o.get('cy', TOP + int(132 * k)), rx=o.get('rx', int(150 * k)), ry=o.get('ry', int(140 * k)))
EYES = [(HEAD['cx'] - int(52 * k), TOP + int(150 * k)), (HEAD['cx'] + int(52 * k), TOP + int(150 * k))]
WATER_Y = OVERRIDE.get(CAT, {}).get('water', BOT - int(0.28 * TALL))
print('measured', dict(top=TOP, bot=BOT, head=HEAD, water=WATER_Y))
# lower half: an ellipse (a bit deeper so an open mouth fits); upper half: only the sides are cut, so the ears stay whole
ry = np.where(yy < HEAD['cy'], 10 ** 6, HEAD['ry'] * 1.08)
d = np.sqrt(((xx - HEAD['cx']) / HEAD['rx']) ** 2 + ((yy - HEAD['cy']) / ry) ** 2)
head_mask = np.clip((1 - d) / 0.1, 0, 1)

layers = {}
x0 = None
bodies = {}
for name, src in [('dry', 'base-pad'), ('wet', 'e-wet'), ('fluffy', 'e-fluffy')]:
    if src == 'base-pad':
        a, al, t = base, ba, (1, 0, 0)
    else:
        a = load_rgb(src); t = head_align(a, base); a = warp(a, *t, fill=KEY); al = key(a)
    layers[name] = al
    bodies[name] = (a, al)
    print(name, 'align', t)
# same-size crop: centred on the ball, paws 38 px above the bottom edge
ys_, xs_ = np.where(np.maximum(layers['dry'], layers['fluffy']) > 0.5)
cxb = (xs_.min() + xs_.max()) / 2
x0 = int(round(min(max(cxb - CW / 2, 0), W - CW)))
y0 = int(min(max(BOT + 38 - CH, 0), H - CH))
CROP = (x0, y0, x0 + CW, y0 + CH)
if xs_.min() < x0 or xs_.max() > x0 + CW or ys_.min() < y0:
    print('WARNING: the cat does not fit the crop', dict(x=(xs_.min(), xs_.max()), y=ys_.min(), crop=CROP))
# the head layer always sits on top, so the body pictures give up the top of their head and their ears: otherwise a
# blown-dry or soaked head whose ears sit a little apart shows a second pair of ears behind the face
hx = np.clip((HEAD['rx'] * 1.1 - np.abs(xx - HEAD['cx'])) / (HEAD['rx'] * 0.08), 0, 1)
hy = np.clip((HEAD['cy'] + HEAD['ry'] * 0.1 - yy) / (HEAD['ry'] * 0.25), 0, 1)
top_cut = hx * hy
for name, (a, al) in bodies.items():
    layers[name] = al * (1 - top_cut)      # the state grid follows what is actually drawn (no foam floating by the ears)
    if name != 'fluffy':                   # the blown-dry picture only shapes the grid now; the game draws her dry coat
        save(despill(a, al, KEY), layers[name], name)

heads = {}
for name, src in [('calm', 'base-pad'), ('annoyed', 'h-annoyed'), ('hiss', 'h-hiss'), ('comfy', 'h-comfy'), ('shock', 'h-shock')]:
    if not os.path.exists(os.path.join(SRC, src + '.png')):
        continue
    if src == 'base-pad':
        a, al, t = base, ba, (1, 0, 0)
    else:
        a = load_rgb(src)
        # two ways of lining a face up, each good where the other fails; keep the one whose eyes-and-nose band agrees
        # best with the base (plain mean over the band, so a wrong guess cannot hide its mismatch in a trimmed half)
        cands = {'face': face_align(a, base, ba), 'texture': head_align(a, base)}
        ya, yb = HEAD['cy'] - int(HEAD['ry'] * 0.25), HEAD['cy'] + int(HEAD['ry'] * 0.45)
        xa, xb = HEAD['cx'] - int(HEAD['rx'] * 0.55), HEAD['cx'] + int(HEAD['rx'] * 0.55)
        Rb, Ha = hp(base)[ya:yb, xa:xb], hp(a)
        err = {k: float(np.abs(warp(Ha, *t)[ya:yb, xa:xb] - Rb).mean()) for k, t in cands.items()}
        pick = OVERRIDE.get(CAT, {}).get('align', {}).get(name) or min(err, key=err.get)
        t = cands[pick] if isinstance(pick, str) else tuple(pick)
        print('   ', name, {k: (cands[k], round(e, 2)) for k, e in err.items()}, '->', pick)
        a = warp(a, *t, fill=KEY); al = key(a)
    bb = save(despill(a, al, KEY), al, 'head-' + name, head_mask)
    heads[name] = [bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]]
    print('head', name, 'align', t, 'box', heads[name])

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
with open(os.path.join(HERE, '..', 'src', 'cats', CAT + '.js'), 'w') as f:
    f.write('// generated by tools/prep_assets.py — do not edit by hand\n')
    f.write('(window.BathCats=window.BathCats||{}).' + CAT + '=' + json.dumps(data, separators=(',', ':')) + ';\n')
# an overlay to check the head ellipse and the water line by eye
ov = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).convert('RGB')
from PIL import ImageDraw
dr = ImageDraw.Draw(ov)
dr.ellipse([HEAD['cx'] - HEAD['rx'], HEAD['cy'] - HEAD['ry'], HEAD['cx'] + HEAD['rx'], HEAD['cy'] + HEAD['ry']], outline=(255, 0, 0), width=3)
dr.line([0, WATER_Y, W, WATER_Y], fill=(0, 0, 255), width=3)
dr.rectangle(CROP, outline=(255, 255, 0), width=3)
ov.save(os.path.join(SRC, 'check-overlay.png'))
print('body cells', sum(r.count('2') for r in rows), 'area cells', sum(r.count('1') + r.count('2') for r in rows))
