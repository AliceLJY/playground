"""Build the cat layers for 撸猫撸了一手毛 from the generated pictures, one pose at a time.

Inputs per pose (not in the repo; see README "AI material"): <dir>/base.png (the whole cat, transparent background,
1536×1024) and <dir>/head-<state>.png (the same picture edited by an image model to change only the head, on flat
green #00B140). Outputs: lumao/assets/<pose>/cat-base.webp, cat-<state>.webp (head layer only), cat-masks.png,
lumao/assets/<pose>/data.json, and src/cat-data.js rebuilt from every pose's data.json.
Run:  python tools/prep_assets.py <pose> <dir-with-pictures>   (needs Pillow + numpy)

Other cats:  python tools/prep_assets.py <pose> <dir> <cat-id>  writes lumao/assets/cats/<cat-id>/<pose>/ instead (the page
fetches that pose's data.json when the cat is picked; src/cat-data.js stays the first cat's). Their pictures were drawn over
the first cat's layout, so the same boxes fit; where a cat's build differs, <dir>/geom.json overrides single numbers
(crop, torso, tail_pivot, neck_pivot, tail_len, floor, belly, leg_y, head_box, head0, and tail_boxes: [[x0,y0,x1,y1],...]
in place of the tail rule). Without <dir>/base.png the base is keyed out of <dir>/base-green.png.
"""
import sys, json, os, glob
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

POSES = {
    # side view standing; chest rule: below the chin and behind the throat the chest belongs to the base picture
    'stand': dict(crop=(160, 0, 1360, 1024), torso=(400, 1150, 405), tail_pivot=(1150, 452), neck_pivot=(430, 470), tail_len=470,
                  floor=1000, belly=720, leg_y=760, head_box=(640, 530), head0=(470, 560), chest=True,
                  tail=lambda X, Y: (X > 1040) & (Y < 455) & ((Y < 418) | (X > 1118)),
                  states=['purr', 'look', 'warn', 'bite', 'lick']),
    # asleep on her side, head left, back along the top
    'sleep': dict(crop=(0, 110, 1536, 880), torso=(360, 1180, 222), tail_pivot=(1215, 400), neck_pivot=(370, 470), tail_len=420,
                  floor=700, belly=560, leg_y=610, head_box=(480, 700), head0=(360, 620), chest=False,
                  tail=lambda X, Y: ((X > 1240) & (Y < 560)) | ((X > 1400) & ~((X < 1420) & (Y > 600))),
                  states=['drowsy', 'awake', 'purr', 'look', 'warn', 'bite', 'lick']),
    # on her back, belly up, head left; the head region also takes the front paws (they grab in 'bite')
    'belly': dict(crop=(0, 90, 1536, 890), torso=(560, 1240, 290), tail_pivot=(1290, 680), neck_pivot=(430, 560), tail_len=300,
                  floor=760, belly=420, leg_y=740, head_box=(720, 760), head0=(420, 760), chest=False,
                  tail=lambda X, Y: (X > 1290) & (Y > 590),
                  states=['purr', 'look', 'warn', 'bite', 'lick']),
}
W, H = 1536, 1024
SCALE = 0.8
GREEN = np.array([0, 177, 64], float)
HERE = os.path.dirname(os.path.abspath(__file__))
X, Y = np.arange(W)[None, :], np.arange(H)[:, None]


def blur(a, r):
    return np.array(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(float) / 255


def key(im, other=False, eyes=None):
    """Green-screen key: alpha from how green a pixel is, colour un-mixed from the green, spill removed, edge pulled in."""
    if other:
        return key_any(im, eyes)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    greenness = g - np.maximum(r, b)
    a = np.clip(1 - (greenness - 20) / (110 - 20), 0, 1)
    a = np.where(greenness < 20, 1, a)
    # the generated green is not flat (soft shadows): anything less than a third opaque is background
    a = np.clip((a - 0.35) / 0.5, 0, 1)
    fg = np.clip((im - (1 - a[..., None]) * GREEN) / np.maximum(a[..., None], 1e-3), 0, 255)
    # an orange cat is never greener than it is red or blue, so the green left on the edge goes
    fg[..., 1] = np.minimum(fg[..., 1], np.maximum(fg[..., 0], fg[..., 2]))
    # the last ring of an un-mixed key is where the olive outline lives
    a = np.array(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))).astype(float) / 255
    return fg, a


def key_any(im, eyes=None):
    """The key for cats of any colour, on a green that is drawn rather than flat (it has a soft shadow under the paws).
    Alpha comes from green relative to brightness, so the dark shadow is still background; anything green that the
    background cannot reach (green eyes) stays opaque; the colour is un-mixed from this picture's own green; only the
    outline ring is pulled back to neutral, so eyes keep their colour."""
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    mx, mn = np.maximum(r, b), np.minimum(r, b)
    gn = (g - mx) / np.maximum(g, 1)
    # green both relative to brightness and in absolute terms: near-black fur has a hue too, and must stay
    a = 1 - np.minimum(np.clip((gn - 0.12) / (0.38 - 0.12), 0, 1), np.clip((g - mx - 15) / 35, 0, 1))
    h, w = a.shape
    # reachability at quarter size (floodfill is slow in Python); a copy, because floodfill does nothing on a fromarray view
    low = Image.fromarray(((a < 0.5) * 255).astype(np.uint8)).resize((w // 4, h // 4), Image.NEAREST).copy()
    lw, lh = low.size
    for xy in [(0, 0), (lw - 1, 0), (0, lh - 1), (lw - 1, lh - 1), (lw // 2, 0), (lw // 2, lh - 1), (0, lh // 2), (lw - 1, lh // 2)]:
        if low.getpixel(xy) == 255:
            ImageDraw.floodfill(low, xy, 128)
    reach = Image.fromarray(((np.array(low) == 128) * 255).astype(np.uint8)).resize((w, h), Image.NEAREST)
    reach = np.array(reach.filter(ImageFilter.MaxFilter(11))) > 0
    a = np.where(reach, a, 1.0)
    sure = (gn > 0.5) & (g - mx > 60)
    bg = np.median(im[sure], axis=0) if sure.any() else GREEN
    fg = np.clip((im - (1 - a[..., None]) * bg) / np.maximum(a[..., None], 1e-3), 0, 255)
    # the half-transparent outline takes its colour from the fur just inside it, so no fringe of any hue is left
    known = (a > 0.97).astype(float)
    kb = np.maximum(blur(known, 5), 1e-3)
    inside = np.dstack([blur(fg[..., c] / 255 * known, 5) / kb * 255 for c in range(3)])
    w = (np.clip((0.97 - a) / 0.3, 0, 1) * (kb > 0.03))[..., None]
    fg = np.clip(fg * (1 - w) + inside * w, 0, 255)
    # see-through pixels keep a sensible colour too (the nearest fur, spread outward): the fur shader samples the picture a
    # little outside the outline, and an un-mixed colour at zero alpha is garbage, often pure white
    far = np.maximum(blur(known, 25), 1e-3)
    spread = np.dstack([blur(fg[..., c] / 255 * known, 25) / far * 255 for c in range(3)])
    fg = np.where((a < 0.02)[..., None], np.where((kb > 0.03)[..., None], inside, spread), fg)
    a = a * np.clip((kb - 0.03) / 0.1, 0, 1) + a * (a > 0.97) * (1 - np.clip((kb - 0.03) / 0.1, 0, 1))   # wisps with no fur beside them go
    # green bounced into the coat: taken off near the outline and off anything bright and near-white; eyes are neither
    inner = np.array(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(51))).astype(float) / 255
    fr, fgc, fb = fg[..., 0], fg[..., 1], fg[..., 2]
    neutral = np.clip(1 - (np.abs(fr - fb) - 20) / 20, 0, 1) * np.clip((np.minimum(fr, fb) - 40) / 30, 0, 1)   # white, grey or black fur lit green
    wt = np.maximum(1 - inner, np.maximum(neutral, np.clip((np.minimum(fr, fb) - 120) / 40, 0, 1)))
    cap = np.maximum(fr, fb)
    if eyes is not None:      # eyes only live in the head box; everywhere else nothing on a cat is green: fur that came out greener
        wt = np.where(eyes, wt, 1.0)   # than red and blue goes back to between them (olive shadow → brown or grey)
        cap = np.where(~eyes & (fgc > cap - 2), (fr + fb) * 0.515, cap)
    fg[..., 1] = np.clip(fgc, np.minimum(fr, fb), np.maximum(cap, np.minimum(fr, fb))) * wt + fgc * (1 - wt)
    a = np.array(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))).astype(float) / 255
    return fg, a


def measure_stand(alpha):
    """A standing cat drawn over the first cat's layout has the same head and legs in the same places, but its own build:
    where the back and belly lines run and where the tail leaves the rump are read off the silhouette."""
    solid = alpha > 0.5
    top = lambda x: int(np.argmax(solid[:, x])) if solid[:, x].any() else H
    bot = lambda x: int(H - 1 - np.argmax(solid[::-1, x])) if solid[:, x].any() else 0
    back = int(np.median([top(x) for x in range(600, 1000, 10)]))
    belly = int(np.median([bot(x) for x in range(660, 900, 10)]))
    xt = next((x for x in range(1000, 1400, 2) if top(x) < back - 60), 1150)
    tip = min(top(x) for x in range(xt, min(W, xt + 300), 4))
    ys, xs = np.where(solid & (X < 480) & (Y < back + 150))
    cx, cy, side = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2, 1.25 * max(xs.max() - xs.min(), ys.max() - ys.min())
    g = dict(torso=(400, 1150, back - 15), belly=belly + 15, leg_y=belly + 25, floor=int(np.where(solid.any(1))[0].max()) - 7,
             tail_pivot=(xt + 6, back + 16), tail_len=back - tip + 45, tail_boxes=[(xt - 24, 0, W, back + 6)],
             neck_pivot=(440, min(470, back + 95)), thumb=tuple(int(v) for v in (cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2)))
    print('measured', g)
    return g


def build(pose, src, cat=None):
    P = dict(POSES[pose])
    other = bool(cat)
    gj = os.path.join(src, 'geom.json')
    G = {}
    if os.path.exists(gj):
        G = {k: (tuple(v) if isinstance(v, list) else v) for k, v in json.load(open(gj)).items() if not k.startswith('_')}
        P.update(G)
    out = os.path.join(HERE, '..', 'assets', 'cats', cat, pose) if other else os.path.join(HERE, '..', 'assets', pose)
    os.makedirs(out, exist_ok=True)
    if os.path.exists(os.path.join(src, 'base.png')):
        base = np.array(Image.open(os.path.join(src, 'base.png')).convert('RGBA')).astype(float)
    else:
        g0 = np.array(Image.open(os.path.join(src, 'base-green.png')).convert('RGB').resize((W, H), Image.LANCZOS)).astype(float)
        fg0, a0 = key(g0, True, (X < P['head_box'][0]) & (Y < P['head_box'][1]))
        base = np.dstack([fg0, a0 * 255])
    alpha = base[..., 3] / 255
    if other and pose == 'stand':
        P.update(measure_stand(alpha)); P.update(G)
    on_green = base[..., :3] * alpha[..., None] + GREEN * (1 - alpha[..., None])
    hx, hy = P['head_box']
    layers, region = {}, np.zeros((H, W))
    for s in P['states']:
        im = np.array(Image.open(os.path.join(src, f'head-{s}.png')).convert('RGB').resize((W, H), Image.LANCZOS)).astype(float)
        # only strong, clustered changes count: a regenerated picture also differs a little everywhere (mean ~10/255)
        d = (np.abs(im - on_green).sum(2) > 120).astype(float)
        d = blur(d, 14) > 0.5
        d[:, hx:] = False; d[hy:, :] = False
        region = np.maximum(region, d)
        layers[s] = key(im, other, (X < hx) & (Y < hy))
    head0 = (alpha > 0.5).astype(float); head0[:, P['head0'][0]:] = 0; head0[P['head0'][1]:, :] = 0
    region = np.maximum(region, head0)
    region = blur(region.astype(float), 22) > 0.12
    region = blur(region.astype(float), 8)
    if 'tail_boxes' in P:
        boxes = P['tail_boxes']
        rule = np.any([(X >= b[0]) & (Y >= b[1]) & (X < b[2]) & (Y < b[3]) for b in boxes], axis=0)
    else:
        rule = P['tail'](X, Y)
    tail = ((alpha > 0.02) & rule).astype(float)
    if other:   # this key leaves fainter wisps round the tail than 0.02; they must turn with it, or a ghost outline stays behind
        tail = (np.array(Image.fromarray((tail * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 0) * rule * 1.0
    tail = blur(tail, 3)
    if P['chest']:
        cx_, cy_ = P.get('chest_xy', (340, 450))
        cw = np.clip((Y - cy_) / 30, 0, 1) * np.clip((X - cx_) / 40, 0, 1)
        keep = np.clip((Y - cy_ - 40) / 60, 0, 1) * np.clip((X - cx_) / 40, 0, 1)
    else:
        cw = np.zeros((H, W)); keep = np.zeros((H, W))
    x0, y0, x1, y1 = P['crop']

    def crop(a):
        return a[y0:y1, x0:x1]

    def save_rgba(rgb, a, path):
        img = Image.fromarray(np.dstack([crop(rgb), crop(a)[..., None] * 255]).clip(0, 255).astype(np.uint8), 'RGBA')
        img = img.resize((round(img.width * SCALE), round(img.height * SCALE)), Image.LANCZOS)
        img.save(path, 'WEBP', quality=86, method=6, exact=other)   # exact: keep the colour under zero alpha
        return img.size

    size = save_rgba(base[..., :3], alpha, os.path.join(out, 'cat-base.webp'))
    for s in P['states']:
        fg, a = layers[s]
        ab = alpha * cw
        a = a * (1 - keep)
        na = a + ab * (1 - a)          # the new pose over the base chest: complementary, so no see-through band
        rgb = (fg * a[..., None] + base[..., :3] * (ab * (1 - a))[..., None]) / np.maximum(na[..., None], 1e-3)
        save_rgba(rgb, na * (region > 0.01), os.path.join(out, f'cat-{s}.webp'))
    # b: the part of the head region that is really head (not the chest); when the head lunges the place it left shows the body
    head_only = region * (1 - cw)
    m = Image.fromarray((np.dstack([crop(region), crop(tail), crop(head_only)]) * 255).clip(0, 255).astype(np.uint8), 'RGB').resize(size, Image.LANCZOS)
    m.save(os.path.join(out, 'cat-masks.png'), optimize=True)

    # the fur map's mask: 56×100 cells over the torso box; cat pixels that are not head, not tail, not legs
    tx0, tx1, ty0 = P['torso']
    ty1 = ty0 + 0.56 * (tx1 - tx0)
    grid = []
    for j in range(100):         # along the body, head → tail
        row = ''
        for i in range(56):      # across, back (or belly) → the side resting on the ground
            xi, yi = int(tx0 + (j + 0.5) / 100 * (tx1 - tx0)), int(ty0 + (i + 0.5) / 56 * (ty1 - ty0))
            ok = yi < H and alpha[yi, xi] > 0.5 and region[yi, xi] < 0.3 and tail[yi, xi] < 0.3 and yi < P['leg_y']
            row += '1' if ok else '0'
        grid.append(row)
    cwid, chei = x1 - x0, y1 - y0
    px = lambda x, y: [round((x - x0) / cwid, 5), round((y - y0) / chei, 5)]
    data = {'size': list(size), 'aspect': round(cwid / chei, 5), 'pxH': chei,
            'torso': {'p0': px(tx0, ty0), 'p1': px(tx1, ty1)}, 'tailPivot': px(*P['tail_pivot']), 'neckPivot': px(*P['neck_pivot']),
            'floor': px(0, P['floor'])[1], 'belly': px(0, P['belly'])[1], 'tailLen': round(P['tail_len'] / chei, 5),
            'states': P['states'], 'mask': grid}
    with open(os.path.join(out, 'data.json'), 'w') as f:
        json.dump(data, f, separators=(',', ':'))
    print(pose, 'textures', size, 'mask cells on', sum(r.count('1') for r in grid))
    if pose == 'stand':      # the face for the cat picker: a square around the head
        hb = P.get('thumb', (150, 200, 590, 640))
        th = Image.fromarray(np.dstack([base[..., :3], alpha[..., None] * 255]).clip(0, 255).astype(np.uint8), 'RGBA').crop(hb).resize((128, 128), Image.LANCZOS)
        th.save(os.path.join(out, '..', 'thumb.webp') if other else os.path.join(HERE, '..', 'assets', 'thumb.webp'), 'WEBP', quality=84, method=6)


def bundle():
    poses = {}
    for f in sorted(glob.glob(os.path.join(HERE, '..', 'assets', '*', 'data.json'))):
        poses[os.path.basename(os.path.dirname(f))] = json.load(open(f))
    with open(os.path.join(HERE, '..', 'src', 'cat-data.js'), 'w') as f:
        f.write('// generated by tools/prep_assets.py: per pose, layer geometry in texture units (0..1 over the cropped cat) and the fur-map mask\n')
        f.write('(function(root){root.LumaoCat=' + json.dumps({'poses': poses}, separators=(',', ':')) + ";if(typeof module==='object')module.exports=root.LumaoCat;})(typeof self!=='undefined'?self:this);\n")
    print('bundled', list(poses))


if __name__ == '__main__':
    cat = sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] != 'xiaoju' else None
    build(sys.argv[1], sys.argv[2], cat)
    if not cat:
        bundle()
