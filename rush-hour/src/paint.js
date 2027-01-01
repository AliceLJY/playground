'use strict';
/* 画笔、颜色、人物、道具。只读规则里的状态，不改它。全部用代码画，没有图片。*/
const INK = '#2b1d3d', FONT = '"PingFang SC","HarmonyOS Sans SC","MiSans","Noto Sans SC","Noto Sans CJK SC","Microsoft YaHei","WenQuanYi Zen Hei",sans-serif';
const View = { rs: 1, mk: null, tx: null };      // rs 当前像素倍率；mk 造小画布；tx 开了就记下每行字的位置（测试用）
const hsh = i => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
const RGB = {}, rgb = h => RGB[h] || (RGB[h] = h.length === 4 ? [1, 2, 3].map(i => parseInt(h[i] + h[i], 16)) : [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const MIX = {}; function mix(a, b, t) { const k = a + b + t; if (MIX[k]) return MIX[k]; const x = rgb(a), y = rgb(b); return MIX[k] = '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
const dk = (c, t = .22) => mix(c, '#3b1a55', t), lt = (c, t = .3) => mix(c, '#fff4d2', t);
const rgba = (h, a) => { const v = rgb(h); return `rgba(${v[0]},${v[1]},${v[2]},${a})`; };
function gv(c, y0, y1, a, b, m) { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); if (m) g.addColorStop(.5, m); g.addColorStop(1, b); return g; }
function gh(c, x0, x1, a, b, m) { const g = c.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, a); if (m) g.addColorStop(.5, m); g.addColorStop(1, b); return g; }
function glow(c, x, y, r, col, a = .6) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }

function rr(c, x, y, w, h, r) { r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function fs(c, fill, lw = 4, st = INK) { if (fill) { c.fillStyle = fill; c.fill(); } if (lw) { c.lineWidth = lw; c.strokeStyle = st; c.stroke(); } }
function el(c, x, y, a, b, fill, lw = 4, st) { c.beginPath(); c.ellipse(x, y, Math.max(0, a), Math.max(0, b), 0, 0, TAU); fs(c, fill, lw, st); }
function poly(c, p, fill, lw = 0, st) { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); fs(c, fill, lw, st); }
function ln(c, p, w, col) { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.lineWidth = w; c.strokeStyle = col || INK; c.stroke(); }
function qd(c, p, w, col) { c.beginPath(); c.moveTo(p[0], p[1]); c.quadraticCurveTo(p[2], p[3], p[4], p[5]); c.lineWidth = w; c.strokeStyle = col || INK; c.stroke(); }
// 圆滚滚的胳膊腿：描边、底色、一道亮边
function limb(c, p, col, w = 11, hi = 1) { c.lineCap = c.lineJoin = 'round'; ln(c, p, w + 7, INK); ln(c, p, w, col); if (hi) { c.save(); c.translate(-w * .2, -w * .12); ln(c, p, w * .32, lt(col, .38)); c.restore(); } }
// 暗面的颜色：暖色往橘红走，冷色往蓝紫走，不发灰
const shade = c => { const v = rgb(c); return v[0] > 190 && v[0] > v[2] + 40 ? mix(c, '#d4501f', .42) : mix(c, '#34206e', .34); };
// 在已经画好的形状里加一层暗面和亮面
function shaded(c, col, x, y, w, h, lw = 4) { c.fillStyle = gv(c, y, y + h, lt(col, .2), mix(col, shade(col), .55)); c.fill(); const g = c.createLinearGradient(x + w * .5, y, x + w, y + h * .25); const q = shade(col); g.addColorStop(0, rgba(q, 0)); g.addColorStop(.38, rgba(q, .1)); g.addColorStop(.5, rgba(q, .62)); g.addColorStop(1, rgba(q, .8)); c.fillStyle = g; c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); } }

/* ── 字 ── deco: 场景里的招牌、楼层牌，不算「要读的字」 */
function txt(c, s, x, y, size, o = {}) {
  c.save(); c.translate(x, y); if (o.rot) c.rotate(o.rot); if (o.sc) c.scale(o.sc, o.sc);
  c.font = `${o.w || 900} ${size}px ${FONT}`; c.textAlign = o.al || 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  let m = c.measureText(s).width; if (o.maxw && m > o.maxw) c.scale(o.maxw / m, o.maxw / m);
  if (View.tx && !o.deco && c.globalAlpha > .25) { const M = c.getTransform(), x0 = o.al === 'left' ? 0 : o.al === 'right' ? -m : -m / 2, q = [[x0, -size / 2], [x0 + m, -size / 2], [x0, size / 2], [x0 + m, size / 2]].map(([a, b]) => [(M.a * a + M.c * b + M.e) / View.rs, (M.b * a + M.d * b + M.f) / View.rs]), X = q.map(v => v[0]), Y = q.map(v => v[1]); View.tx.push({ s, x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y), px: size * Math.hypot(M.a, M.b) / View.rs }); }
  if (o.st !== null) { c.strokeStyle = o.st || INK; c.lineWidth = o.lw || Math.max(4, size * .2); c.strokeText(s, 0, 0); }
  c.fillStyle = o.fill || '#fff'; c.fillText(s, 0, 0); c.restore();
}
const tw = (c, s, size, w = 900) => { c.font = `${w} ${size}px ${FONT}`; return c.measureText(s).width; };
const zx = (x, half, y) => { const a = Z.l + half, b = zr(y) - half; return a > b ? (Z.l + zr(y)) / 2 : clamp(x, a, b); };   // 把一行字挪回安全区
const zmax = y => zr(y) - Z.l;
function bubble(c, x, y, s, o = {}) {           // 说话气泡，(x,y) 是尖尖；框自己躲进安全区
  const L = s.split('\n'), z = o.size || 17; let w = 0; for (const l of L) w = Math.max(w, tw(c, l, z)); w += 24; const h = L.length * (z + 6) + 13;
  const by = clamp(y - h - 12, Z.t + 84, Z.b - h), bx = zx(x, w / 2, by + h) - w / 2; c.save(); if (o.pop !== undefined) { const k = Math.min(1, back(o.pop)); if (k <= .05) { c.restore(); return; } c.translate(x, y); c.scale(k, k); c.translate(-x, -y); }
  const tx = clamp(x, bx + 18, bx + w - 18); c.save(); c.translate(3, 4); rr(c, bx, by, w, h, 13); c.fillStyle = rgba('#2b1d3d', .25); c.fill(); c.restore();
  c.beginPath(); rr(c, bx, by, w, h, 13); fs(c, o.bg || '#fffdf6', 3.5); poly(c, [tx - 8, by + h - 2.5, tx + 8, by + h - 2.5, x, y], o.bg || '#fffdf6'); ln(c, [tx - 8, by + h, x, y, tx + 8, by + h], 3.5);
  L.forEach((l, i) => txt(c, l, bx + w / 2, by + 7 + (z + 6) * (i + .5), z, { st: null, fill: o.fill || INK })); c.restore();
}
function plate(c, x, y, a, b, col = '#fff', s = 1, deco) {  // 头顶身份牌；人快出画时牌子自己收掉
  const w = Math.max(tw(c, a, 15), b ? tw(c, b, 11.5, 700) : 0) + 20, h = b ? 39 : 24, nx = deco ? x : zx(x, w * s / 2, y), far = Math.abs(nx - x); if (!deco && (far > 26 || y - h * s < Z.t + 78 || y > Z.b)) return;
  c.save(); c.translate(nx, y); c.scale(s, s); rr(c, -w / 2, -h, w, h, 8); c.fillStyle = gv(c, -h, 0, '#4b3468', '#271a3a'); c.fill(); c.lineWidth = 2.2; c.strokeStyle = col; c.stroke();
  c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(-w / 2 + 5, -h + 3, w - 10, 4); txt(c, a, 0, -h + 13, 15, { st: null, fill: col, deco }); if (b) txt(c, b, 0, -h + 28, 11.5, { st: null, fill: '#e0d8f5', w: 700, deco }); poly(c, [-5, 0, 5, 0, 0, 6], col); c.restore();
}

/* ── 小画布缓存：脸和不动的布景画一次反复贴 ── */
const Cache = new Map();
function cached(c, key, x, y, w, h, scale, draw, cap = 170) {
  const s = Math.max(.5, Math.ceil(scale * View.rs * 2) / 2); if (!View.mk) { draw(c); return; }
  key += '|' + s; let e = Cache.get(key);
  if (!e) { e = View.mk(Math.ceil(w * s), Math.ceil(h * s)); const q = e.getContext('2d'); q.setTransform(s, 0, 0, s, -x * s, -y * s); q.lineJoin = q.lineCap = 'round'; const old = View.tx; View.tx = null; draw(q); View.tx = old; Cache.set(key, e); if (Cache.size > cap) Cache.delete(Cache.keys().next().value); }
  else { Cache.delete(key); Cache.set(key, e); }
  c.drawImage(e, x, y, e.width / s, e.height / s);
}
const layer = (c, key, draw) => cached(c, 'L' + key + Math.round(H), 0, 0, W, H, 1, draw);

/* ── 一颗头 ── 中心 (0,0)，脸宽约 70 */
function headArt(c, o) {
  const F = o.view === 'front', hs = o.hs || 'short', skin = o.skin || '#ffdcbc', hair = o.hair || '#3c2a3a', hl = lt(hair, .3);
  const H2 = (fn, lw = 4) => { c.beginPath(); fn(); c.fillStyle = gv(c, -40, 34, lt(hair, .16), dk(hair, .25)); c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); } };
  const strand = (a, al = .5) => { c.globalAlpha = al; for (const p of a) qd(c, p, 2.4, hl); c.globalAlpha = 1; };
  const bun = (x, y, r) => { H2(() => c.ellipse(x, y, r, r * .92, 0, 0, TAU)); strand([[x - r * .6, y - r * .1, x, y - r * .8, x + r * .5, y - r * .3], [x - r * .4, y + r * .35, x + r * .1, y - r * .1, x + r * .6, y + r * .2]]); };
  c.lineCap = c.lineJoin = 'round';
  // 脑后
  if (F && hs === 'hero') { H2(() => { c.moveTo(-36, -6); c.quadraticCurveTo(-46, 30, -30, 34); c.quadraticCurveTo(-20, 26, 0, 30); c.quadraticCurveTo(20, 26, 30, 34); c.quadraticCurveTo(46, 30, 36, -6); }); }
  if (F && (hs === 'long' || hs === 'bob')) { const d = hs === 'long' ? 52 : 30; H2(() => { c.moveTo(-36, -10); c.quadraticCurveTo(-45, d * .7, -33, d); c.lineTo(33, d); c.quadraticCurveTo(45, d * .7, 36, -10); }); }
  if (F && hs === 'pony') H2(() => { c.moveTo(24, -20); c.quadraticCurveTo(58, -8, 46, 34); c.quadraticCurveTo(38, 14, 26, 6); });
  if (hs === 'hero') { limb(c, [-19, -32, 23, -53], '#ffc93a', 5); poly(c, [23, -56, 31, -57, 26, -49], '#ffe9c9', 2.5); bun(2, -42, 15); limb(c, [11, -47, 23, -53], '#ffc93a', 5); el(c, -19, -32, 4, 4, '#ff7d8f', 2.5); }
  if (hs === 'bun') bun(0, -40, 13);
  if (hs === 'curly') for (let i = 0; i < 11; i++) { const a = Math.PI + (i - 1) / 9 * Math.PI, R = 33; H2(() => c.ellipse(Math.cos(a) * R, Math.sin(a) * R * .95 + 2, 11, 11, 0, 0, TAU), 3.5); }
  // 耳朵
  for (const d of [-1, 1]) { el(c, d * 34, 5, 7.5, 9, skin, 3.5); qd(c, [d * 33, 0, d * 38, 4, d * 33, 9], 2, dk(skin, .3)); }
  // 脸
  c.beginPath(); F ? (c.moveTo(-35, -4), c.bezierCurveTo(-36, -42, 36, -42, 35, -4), c.bezierCurveTo(35, 22, 18, 32, 0, 32), c.bezierCurveTo(-18, 32, -35, 22, -35, -4)) : c.ellipse(0, 0, 35, 32, 0, 0, TAU); c.closePath();
  if (F || hs === 'bald') { c.fillStyle = gv(c, -34, 34, lt(skin, .25), mix(skin, '#f0996f', .28)); c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); } else { c.fillStyle = gv(c, -34, 34, lt(hair, .2), dk(hair, .28)); c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); }
  if (!F) {
    if (hs === 'bald') { H2(() => { c.arc(0, 2, 33.5, .12, Math.PI - .12); c.quadraticCurveTo(0, 12, 33, 6); }, 3.5); el(c, -10, -16, 11, 6, 'rgba(255,255,255,.6)', 0); qd(c, [-20, -24, 2, -38, 22, -22], 2); qd(c, [-22, -19, 2, -32, 24, -17], 2); }
    else if (hs === 'hero' || hs === 'bob') { H2(() => { c.moveTo(-34, -6); c.quadraticCurveTo(-43, 24, -31, 34); c.quadraticCurveTo(-22, 26, -12, 35); c.quadraticCurveTo(-2, 26, 9, 35); c.quadraticCurveTo(20, 26, 31, 33); c.quadraticCurveTo(43, 24, 34, -6); }); c.fillStyle = gv(c, -14, 12, mix(lt(hair, .2), dk(hair, .28), .3), mix(lt(hair, .16), dk(hair, .25), .5)); c.fillRect(-32, -12, 64, 20); strand([[-22, -12, -28, 10, -22, 28], [-6, -20, -10, 8, -6, 27], [12, -18, 14, 8, 11, 28], [25, -8, 30, 10, 25, 25]], .38); }
    else if (hs === 'long') { H2(() => { c.moveTo(-34, -6); c.quadraticCurveTo(-42, 40, -30, 58); c.lineTo(30, 58); c.quadraticCurveTo(42, 40, 34, -6); }); c.fillStyle = gv(c, -14, 12, mix(lt(hair, .2), dk(hair, .28), .3), mix(lt(hair, .16), dk(hair, .25), .4)); c.fillRect(-32, -12, 64, 18); strand([[-20, -14, -26, 20, -20, 52], [0, -18, -4, 20, 0, 54], [18, -14, 24, 20, 18, 52]], .4); }
    else if (hs === 'pony') { H2(() => { c.moveTo(-9, -12); c.quadraticCurveTo(-20, 30, 0, 54); c.quadraticCurveTo(22, 26, 9, -12); }); strand([[-3, 0, -6, 26, 0, 46]]); rr(c, -10, -17, 20, 9, 4); fs(c, '#ff5d73', 3); }
    else { strand([[-24, -4, -18, -24, 0, -28], [-26, 8, -12, -14, 10, -18], [-18, 22, 2, 2, 24, 0]], .35); H2(() => { c.moveTo(-26, 22); c.quadraticCurveTo(0, 38, 26, 22); c.quadraticCurveTo(0, 30, -26, 22); }, 0); }
    c.beginPath(); c.arc(-6, -6, 21, 3.5, 4.5); c.lineWidth = 5; c.strokeStyle = 'rgba(255,255,255,.3)'; c.stroke();
  } else {
    if (o.old) { for (const d of [-1, 1]) { qd(c, [d * 20, 14, d * 24, 18, d * 21, 23], 2, dk(skin, .35)); qd(c, [d * 23, 5, d * 28, 7, d * 29, 11], 2, dk(skin, .35)); } qd(c, [-10, -20, 0, -23, 10, -20], 2, dk(skin, .3)); }
    faceArt(c, o, skin);
    if (o.beard) { c.beginPath(); c.moveTo(-26, 12); c.quadraticCurveTo(-18, 38, 0, 38); c.quadraticCurveTo(18, 38, 26, 12); c.quadraticCurveTo(14, 22, 0, 21); c.quadraticCurveTo(-14, 22, -26, 12); fs(c, hair, 3); }
    if (o.stache) { c.beginPath(); c.moveTo(0, 9); c.quadraticCurveTo(-12, 5, -16, 15); c.quadraticCurveTo(-6, 16, 0, 12); c.quadraticCurveTo(6, 16, 16, 15); c.quadraticCurveTo(12, 5, 0, 9); fs(c, hair, 2); }
    if (o.mask) { c.beginPath(); c.moveTo(-24, 6); c.quadraticCurveTo(0, 0, 24, 6); c.lineTo(20, 25); c.quadraticCurveTo(0, 34, -20, 25); c.closePath(); fs(c, gv(c, 4, 30, '#f2fbff', '#a9d9ea'), 3); ln(c, [-24, 8, -34, 3], 2.5); ln(c, [24, 8, 34, 3], 2.5); qd(c, [-17, 14, 0, 11, 17, 14], 1.8, '#86bfd4'); qd(c, [-16, 20, 0, 18, 16, 20], 1.8, '#86bfd4'); }
    // 刘海
    if (hs === 'bald') { for (const d of [-1, 1]) H2(() => { c.moveTo(d * 35, -6); c.quadraticCurveTo(d * 26, -8, d * 29, 8); c.lineTo(d * 36, 8); }, 3); qd(c, [-20, -27, 4, -44, 27, -23], 2.6, hair); qd(c, [-23, -22, 4, -37, 29, -18], 2.6, hair); el(c, 10, -24, 9, 5, 'rgba(255,255,255,.7)', 0); }
    else if (hs === 'hero') { H2(() => { c.moveTo(-36, 6); c.bezierCurveTo(-44, -42, 44, -42, 36, 6); c.quadraticCurveTo(31, -6, 25, -13); c.quadraticCurveTo(16, -4, 6, -15); c.quadraticCurveTo(-4, -2, -17, -14); c.quadraticCurveTo(-28, -8, -36, 6); }); strand([[-26, -14, -18, -28, -2, -31], [8, -18, 18, -28, 28, -18]]); el(c, 27, -14, 5.5, 5.5, '#ff7d8f', 2.5); }
    else if (hs === 'long' || hs === 'bob') { H2(() => { c.moveTo(-36, 8); c.bezierCurveTo(-44, -42, 44, -42, 36, 8); c.quadraticCurveTo(26, -4, 8, -23); c.quadraticCurveTo(-14, -4, -36, 8); }); strand([[-24, -12, -14, -26, 2, -30], [14, -24, 26, -18, 31, -6]]); }
    else if (hs === 'bun' || hs === 'pony') { H2(() => { c.moveTo(-36, 2); c.bezierCurveTo(-43, -42, 43, -42, 36, 2); c.quadraticCurveTo(24, -22, 0, -20); c.quadraticCurveTo(-24, -22, -36, 2); }); strand([[-22, -20, -8, -32, 6, -32]]); }
    else if (hs === 'curly') { H2(() => { c.moveTo(-36, -2); c.bezierCurveTo(-42, -42, 42, -42, 36, -2); c.quadraticCurveTo(26, -22, 14, -14); c.quadraticCurveTo(4, -24, -8, -14); c.quadraticCurveTo(-22, -24, -36, -2); }); strand([[-20, -24, -12, -32, -4, -25], [6, -25, 14, -32, 22, -24]]); }
    else if (hs === 'crew') { H2(() => { c.moveTo(-35, -6); c.lineTo(-33, -24); c.quadraticCurveTo(0, -46, 33, -24); c.lineTo(35, -6); c.lineTo(28, -18); c.quadraticCurveTo(0, -26, -28, -18); }); }
    else if (hs === 'part') { H2(() => { c.moveTo(-36, 2); c.bezierCurveTo(-42, -40, 40, -44, 36, 2); c.quadraticCurveTo(32, -14, 24, -17); c.quadraticCurveTo(0, -12, -14, -27); c.quadraticCurveTo(-22, -12, -36, 2); }); strand([[-8, -28, 8, -22, 26, -24], [-4, -33, 12, -28, 26, -29]]); }
    else if (hs === 'short') { H2(() => { c.moveTo(-36, 0); c.bezierCurveTo(-42, -44, 42, -44, 36, 0); c.lineTo(28, -13); c.lineTo(20, -8); c.lineTo(11, -17); c.lineTo(1, -9); c.lineTo(-9, -18); c.lineTo(-19, -9); c.lineTo(-27, -15); c.closePath(); }); strand([[-22, -20, -10, -32, 8, -31]]); }
    if (o.glass) { for (const d of [-1, 1]) { rr(c, d * 14 - 11, -10, 22, 18, o.glass === 2 ? 9 : 6); fs(c, 'rgba(205,238,255,.3)', 3.2); ln(c, [d * 14 - 5, 3, d * 14 + 2, -6], 2.5, 'rgba(255,255,255,.85)'); } ln(c, [-3, -2, 3, -2], 3); }
    if (o.band) { c.beginPath(); c.moveTo(-35, -14); c.quadraticCurveTo(0, -32, 35, -14); c.lineTo(34, -4); c.quadraticCurveTo(0, -22, -34, -4); c.closePath(); fs(c, o.band, 3); }
    if (o.ear) for (const d of [-1, 1]) { el(c, d * 34, 17, 3.5, 3.5, '#ffd34d', 2); }
  }
  if (o.phones) { c.beginPath(); c.arc(0, -2, 39, Math.PI + .1, -.1); c.lineWidth = 8; c.strokeStyle = INK; c.stroke(); c.lineWidth = 3.5; c.strokeStyle = o.phones; c.stroke(); for (const d of [-1, 1]) { rr(c, d * 37 - 7, -6, 14, 24, 6); fs(c, o.phones, 3.5); } }
  if (hs === 'cap' || hs === 'helmet') {
    const k = o.cap || '#ffb31f'; c.beginPath(); c.arc(0, -4, 37, Math.PI, 0); c.closePath(); c.fillStyle = gv(c, -42, -2, lt(k, .32), dk(k, .1)); c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); el(c, -13, -25, 10, 6, 'rgba(255,255,255,.5)', 0);
    if (hs === 'cap') { if (F) { c.beginPath(); c.moveTo(-32, -6); c.quadraticCurveTo(0, -20, 32, -6); c.quadraticCurveTo(34, 2, 24, 0); c.quadraticCurveTo(0, -9, -24, 0); c.quadraticCurveTo(-34, 2, -32, -6); fs(c, dk(k, .15), 3.5); } else { rr(c, -12, -12, 24, 8, 4); fs(c, dk(k, .2), 3); } qd(c, [0, -41, -3, -22, 0, -10], 2, dk(k, .25)); el(c, 0, -41, 4, 3, dk(k, .1), 2.5); }
    else { qd(c, [0, -40, 0, -20, 0, -5], 6, rgba('#ffffff', .55)); if (F) { rr(c, -33, -9, 66, 9, 4); fs(c, dk(k, .25), 3.5); ln(c, [-32, 2, -20, 29], 3); ln(c, [32, 2, 20, 29], 3); } else { rr(c, -30, -8, 60, 8, 4); fs(c, dk(k, .25), 3); } }
    if (o.ears) for (const d of [-1, 1]) { poly(c, [d * 13, -37, d * 31, -28, d * 30, -54], k, 3.5); poly(c, [d * 18, -37, d * 27, -32, d * 27, -45], '#ff9db0', 0); }
  }
}
function faceArt(c, o, skin) {
  const f = o.face || 'flat', l = o.look || [0, 0], bl = o.blink; const dark = '#3a2136';
  const brow = (d, a, b, w = 3.6) => ln(c, [d * 21, a, d * 7, b], w, o.hair && o.hs !== 'hero' ? dk(o.hair, .3) : '#4b2540');
  const eye = (d, r = 8.5, p = 4.6) => { if (bl) { qd(c, [d * 14 - 8, 0, d * 14, 4, d * 14 + 8, 0], 3.5); return; } const x = d * 14, px = x + l[0] * (r - p * .75), py = l[1] * (r - p * .7); el(c, x, 0, r, r * 1.14, '#fffdf8', 3); c.save(); c.beginPath(); c.ellipse(x, 0, r, r * 1.14, 0, 0, TAU); c.clip(); el(c, px, py, p, p * 1.12, dark, 0); el(c, px - p * .32, py - p * .42, p * .36, p * .36, '#fff', 0); c.fillStyle = rgba('#3b1a55', .13); c.fillRect(x - r, -r * 1.3, r * 2, r * .8); c.restore(); if (o.lash) { ln(c, [x + d * 7, -6, x + d * 12, -9], 2.6); ln(c, [x + d * 9, -2, x + d * 14, -4], 2.4); } };
  const arc = (x, up, w = 8) => qd(c, [x - w, up ? 3 : -2, x, up ? -9 : 7, x + w, up ? 3 : -2], 3.8);
  const mouth = (x, y, a, b) => { el(c, x, y, a, b, '#8c2340', 3); c.save(); c.beginPath(); c.ellipse(x, y, a, b, 0, 0, TAU); c.clip(); el(c, x, y + b * .8, a * .8, b * .6, '#ff8a8f', 0); c.restore(); };
  const nose = () => qd(c, [-2, 8, 1, 11, 4, 8], 2.4, dk(skin, .32)), blush = (a = .75) => { c.globalAlpha *= a; for (const d of [-1, 1]) el(c, d * 23, 13, 7, 4.6, '#ff8f8f', 0); c.globalAlpha /= a; };
  if (o.blush) blush();
  if (f === 'smile') { arc(-14, 1); arc(14, 1); brow(-1, -13, -16); brow(1, -13, -16); nose(); c.beginPath(); c.moveTo(-14, 11); c.quadraticCurveTo(0, 15, 14, 11); c.quadraticCurveTo(12, 27, 0, 27); c.quadraticCurveTo(-12, 27, -14, 11); c.closePath(); fs(c, '#8c2340', 3); c.save(); c.clip(); c.fillStyle = '#fff'; c.fillRect(-14, 9, 28, 7); el(c, 0, 27, 8, 5, '#ff8a8f', 0); c.restore(); if (o.gold) { c.fillStyle = '#ffd34d'; c.fillRect(3, 11, 5, 5); } }
  else if (f === 'shock') { eye(-1, 10, 3.2); eye(1, 10, 3.2); brow(-1, -17, -20); brow(1, -17, -20); mouth(0, 20, 7, 9); }
  else if (f === 'angry') { eye(-1, 9, 4.6); eye(1, 9, 4.6); brow(-1, -16, -6, 6); brow(1, -16, -6, 6); rr(c, -14, 12, 28, 13, 4); fs(c, '#fff', 3.2); for (const v of [-7, 0, 7]) ln(c, [v, 12, v, 25], 2); ln(c, [-14, 18.5, 14, 18.5], 2); ln(c, [-27, -24, -20, -27, -23, -19, -16, -22], 3, '#e0364a'); }
  else if (f === 'cry') { arc(-14, 0); arc(14, 0); brow(-1, -10, -15); brow(1, -10, -15); qd(c, [-10, 23, 0, 11, 10, 23], 3.8); for (const d of [-1, 1]) { rr(c, d * 15 - 4, 5, 8, 24, 4); fs(c, 'rgba(120,210,255,.9)', 2, '#4aa8dd'); } }
  else if (f === 'eat') { arc(-14, 1); arc(14, 1); brow(-1, -14, -16); brow(1, -14, -16); blush(1); const k = o.chew || 0; el(c, -19 - k * 2, 15, 9 + k * 3, 8 + k * 2, rgba('#ffc19c', .9), 0); mouth(1, 17, 7 + k * 3, 4 + k * 4); el(c, 12, 13, 2, 1.6, '#fff', 1.2); }
  else if (f === 'squash') { qd(c, [-22, -3, -14, 3, -6, 2], 4); qd(c, [22, -3, 14, 3, 6, 2], 4); ln(c, [-20, 6, -7, 3], 3); ln(c, [20, 6, 7, 3], 3); blush(1); el(c, -21, 15, 15, 11, '#ffc4a6', 2, rgba('#c96a52', .5)); el(c, 17, 16, 17, 12, '#ffc4a6', 2, rgba('#c96a52', .5)); el(c, -1, 17, 10, 7, '#e2607a', 3); ln(c, [-8, 17, 7, 17], 2); }
  else if (f === 'bonk') { ln(c, [-22, -7, -9, 0, -22, 6], 4); ln(c, [22, -7, 9, 0, 22, 6], 4); blush(1); rr(c, -12, 12, 24, 10, 4); fs(c, '#fff', 3.2); ln(c, [-4, 12, -4, 22], 2); ln(c, [4, 12, 4, 22], 2); }
  else if (f === 'sleepy') { qd(c, [-22, 0, -14, 5, -6, 0], 3.8); qd(c, [6, 0, 14, 5, 22, 0], 3.8); nose(); mouth(0, 18, 4, 3); el(c, -14, 9, 8, 3, rgba('#7a5a9a', .35), 0); el(c, 14, 9, 8, 3, rgba('#7a5a9a', .35), 0); }
  else if (f === 'pant') { eye(-1, 8.5, 4.4); eye(1, 8.5, 4.4); brow(-1, -12, -17); brow(1, -12, -17); mouth(0, 19, 9, 7); }
  else { eye(-1, o.small ? 7 : 8.5); eye(1, o.small ? 7 : 8.5); brow(-1, -13 + (o.brow || 0), -13 - (o.brow || 0)); brow(1, -13 + (o.brow || 0), -13 - (o.brow || 0)); nose(); if (f === 'smirk') qd(c, [-5, 16, 6, 23, 14, 13], 3.6); else if (f === 'talk') mouth(0, 18, 7, 5.5); else if (f === 'pout') qd(c, [-7, 20, 0, 14, 7, 20], 3.6); else ln(c, [-6, 18, 6, 18], 3.6); }
}
function head(c, o, s = 1) { const L = o.look || [0, 0], q = v => Math.round(v * 2) / 2, k = o.chew ? Math.round(o.chew * 3) / 3 : 0, u = Object.assign({}, o, { look: [q(L[0]), q(L[1])], chew: k }); cached(c, ['H', o.view, o.hs, o.hair, o.skin, o.cap, o.face, o.blink ? 1 : 0, u.look, k, o.glass, o.mask, o.old, o.band, o.phones, o.beard, o.stache, o.ears, o.ear, o.lash, o.brow, o.gold, o.blush, o.small].join(), -52, -62, 104, 126, s, q2 => headArt(q2, u)); }

/* ── 一个人 ── 脚底在 (x,y)，s=1 时约 150 高。view: back | front */
function person(c, x, y, s, o = {}) {
  const ph = o.ph || 0, amp = o.amp === undefined ? 1 : o.amp, sw = Math.sin(ph) * amp, bob = Math.abs(Math.cos(ph)) * amp * 4;
  const top = o.top || '#5aa9e6', bot = o.bot || '#45426b', skin = o.skin || '#ffdcbc', F = o.view === 'front', fat = o.fat || 0, sl = o.sleeve || top;
  c.save(); c.translate(x, y); c.scale(s * (o.flip ? -1 : 1), s); c.lineJoin = c.lineCap = 'round';
  if (!o.nosh) { c.globalAlpha *= .22; el(c, 2, 0, 36 + fat, 8.5, '#2b1d3d', 0); c.globalAlpha /= .22; }
  if (o.rot) { c.translate(0, -60); c.rotate(o.rot); c.translate(0, 60); }
  if (!o.noleg) for (const d of [-1, 1]) {
    const lift = Math.max(0, d * sw) * 17, bx = d * 11;
    limb(c, [d * 10, -34, bx, -9 - lift], o.skirt ? skin : bot, 12); if (o.sock) { ln(c, [bx, -15 - lift, bx, -9 - lift], 11, d < 0 ? '#ff5d73' : '#35bfd0'); ln(c, [bx - 5, -14 - lift, bx + 5, -14 - lift], 2, '#fff'); }
    c.beginPath(); c.moveTo(bx - 9, -11 - lift); c.quadraticCurveTo(bx, -16 - lift, bx + 8, -10 - lift); c.quadraticCurveTo(bx + 13 * (F ? d : 1) * (F ? 1 : d), -3 - lift, bx + 9, -1 - lift); c.lineTo(bx - 9, -1 - lift); c.quadraticCurveTo(bx - 13, -5 - lift, bx - 9, -11 - lift); c.closePath(); fs(c, gv(c, -14 - lift, 0 - lift, o.shoe || '#ffffff', dk(o.shoe || '#e9e4f2', .18)), 3.5); ln(c, [bx - 9, -3.5 - lift, bx + 9, -3.5 - lift], 2, o.shoe ? rgba('#ffffff', .5) : '#ff7d8f'); if (F) { ln(c, [bx - 3, -10 - lift, bx + 3, -8 - lift], 1.8); }
  }
  c.translate(0, -bob);
  const arm = o.arm || 'walk', A = (d, p) => { limb(c, p, sl, 10); const n = p.length, hx = p[n - 2], hy = p[n - 1]; ln(c, [lerp(hx, p[n - 4], .28) - 3, lerp(hy, p[n - 3], .28), lerp(hx, p[n - 4], .28) + 3, lerp(hy, p[n - 3], .28)], 3, dk(sl, .2)); el(c, hx, hy, 7.5, 7.5, skin, 3.5); qd(c, [hx - 3, hy + 2, hx, hy + 4, hx + 3, hy + 2], 1.8, dk(skin, .35)); };
  const arms = { walk: d => [d * 23, -74, d * 31, -56, d * 29, -42 + d * sw * 10], up: d => [d * 22, -74, d * 42, -98, d * 36, -126], hold: d => [d * 22, -72, d * 28, -52, d * 11, -48], phone: d => d < 0 ? [-23, -74, -31, -56, -29, -42] : [22, -74, 38, -66, 27, -84], point: d => d < 0 ? [-23, -74, -31, -56, -29, -42] : [22, -74, 42, -76, 62, -80], shrug: d => [d * 22, -72, d * 38, -58, d * 48, -74], hip: d => [d * 23, -74, d * 41, -58, d * 23, -46], read: d => [d * 22, -72, d * 32, -58, d * 23, -68], strap: d => d < 0 ? [-23, -74, -32, -56, -30, -42] : [22, -76, 32, -100, 27, -130], stop: d => d < 0 ? [-22, -74, -44, -72, -62, -84] : [22, -72, 30, -54, 14, -48] }[arm];
  const drawArms = () => { A(-1, arms(-1)); A(1, arms(1)); };
  if (!F && arm !== 'up') drawArms();
  // 身子
  const hem = o.skirt ? -22 : -30, body = () => { c.beginPath(); c.moveTo(-19, -84); c.quadraticCurveTo(0, -91, 19, -84); c.quadraticCurveTo(29 + fat, -62, 27 + fat + (o.skirt ? 7 : 0), hem); c.quadraticCurveTo(0, hem + 6, -27 - fat - (o.skirt ? 7 : 0), hem); c.quadraticCurveTo(-29 - fat, -62, -19, -84); c.closePath(); };
  body(); shaded(c, top, -28 - fat, -88, 56 + fat * 2, 60, 0); c.save(); body(); c.clip(); const k = o.kit;
  if (k === 'stripe') { c.fillStyle = o.col2 || '#fff'; for (let i = 0; i < 4; i++) c.fillRect(-45, -80 + i * 15, 90, 6); }
  if (k === 'plaid') { c.fillStyle = rgba('#ffffff', .35); for (let i = -3; i < 4; i++) c.fillRect(i * 12 - 2, -95, 4, 80); c.fillStyle = rgba(o.col2 || '#2b1d3d', .35); for (let i = 0; i < 6; i++) c.fillRect(-45, -86 + i * 11, 90, 4); }
  if (k === 'dots') { c.fillStyle = o.col2 || '#fff'; for (let i = 0; i < 15; i++) { c.beginPath(); c.arc(-28 + i % 5 * 14 + (Math.floor(i / 5) % 2) * 7, -76 + Math.floor(i / 5) * 16, 2.6, 0, TAU); c.fill(); } }
  if (k === 'track') { c.fillStyle = o.col2 || '#fff'; c.fillRect(-45, -64, 90, 34); c.fillStyle = '#e8435a'; c.fillRect(-45, -66, 90, 4); }
  if (k === 'suit' && F) { poly(c, [-10, -90, 10, -90, 0, -56], '#fff'); ln(c, [-12, -88, -3, -58, -12, -52], 3, dk(top, .45)); ln(c, [12, -88, 3, -58, 12, -52], 3, dk(top, .45)); ln(c, [0, -56, 0, -28], 2.5, dk(top, .45)); el(c, 4, -46, 1.8, 1.8, '#ffd34d', 0); el(c, 4, -38, 1.8, 1.8, '#ffd34d', 0); }
  if (k === 'suit' && !F) ln(c, [0, -50, 0, -26], 2.5, dk(top, .4));
  if (k === 'hood') { if (F) { c.beginPath(); c.moveTo(-18, -88); c.quadraticCurveTo(0, -66, 18, -88); c.lineWidth = 7; c.strokeStyle = dk(top, .2); c.stroke(); ln(c, [-6, -76, -7, -62], 2.2, '#fff'); ln(c, [6, -76, 7, -62], 2.2, '#fff'); rr(c, -14, -52, 28, 14, 6); fs(c, null, 2.2, dk(top, .3)); } else { c.beginPath(); c.ellipse(0, -80, 20, 13, 0, 0, TAU); fs(c, dk(top, .14), 3); } }
  if (k === 'apron' && F) { rr(c, -16, -68, 32, 44, 6); fs(c, o.col2 || '#fff', 2.5); }
  if (k === 'vest') { c.fillStyle = '#ffe14d'; c.fillRect(-14, -95, 6, 80); c.fillRect(8, -95, 6, 80); c.fillRect(-45, -52, 90, 6); }
  if (k === 'hero') { c.fillStyle = rgba('#c77f00', .28); for (let i = -4; i < 5; i++) c.fillRect(i * 7, -40, 2.4, 14); c.fillRect(-45, -42, 90, 2); if (F) { poly(c, [-11, -92, 11, -92, 0, -66], '#fffaf0', 2.2, rgba('#2b1d3d', .5)); ln(c, [0, -66, 0, -26], 2.2, dk(top, .32)); for (const v of [-58, -49]) el(c, 4, v, 1.9, 1.9, '#fff', 1); for (const d of [-1, 1]) { rr(c, d * 15 - 7, -50, 14, 11, 3); fs(c, null, 2, dk(top, .32)); } } else qd(c, [-14, -84, 0, -77, 14, -84], 5, '#fffaf0'); }
  c.restore(); body(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
  if (F && o.tie) { poly(c, [-4, -82, 4, -82, 7, -54, 0, -46, -7, -54], o.tie, 2.5); ln(c, [-4, -66, 5, -70], 2, lt(o.tie, .5)); }
  if (o.badge && F) { ln(c, [-10, -84, 0, -60, 10, -84], 2.8, '#35bfd0'); rr(c, -9, -61, 18, 21, 3.5); fs(c, '#fff', 2.6); el(c, 0, -53, 3.6, 3.6, '#ffdcbc', 1.4); c.fillStyle = '#9a8fb8'; c.fillRect(-5, -47, 10, 2); }
  if (F) { if (arm !== 'none') drawArms(); } else if (arm === 'up') drawArms();
  if (arm === 'phone') { c.save(); c.translate(27, -93); c.rotate(.12); rr(c, -8, -13, 17, 26, 4); fs(c, '#39304f', 3); if (F) el(c, -3, -7, 2, 2, '#9ad8ff', 0); else { rr(c, -5, -10, 11, 19, 2); fs(c, '#9ad8ff', 0); } c.restore(); }
  if (arm === 'read') { c.save(); c.translate(0, -66); poly(c, [-27, -15, 0, -10, 27, -15, 27, 17, 0, 22, -27, 17], '#f4f0e4', 3); ln(c, [0, -10, 0, 22], 2); for (let i = 0; i < 4; i++) { ln(c, [-22, -7 + i * 6, -5, -4 + i * 6], 1.8, '#a79fb5'); ln(c, [5, -4 + i * 6, 22, -7 + i * 6], 1.8, '#a79fb5'); } c.restore(); }
  if (o.leek) { c.save(); c.translate(-30, -44); for (const a of [-.35, -.1, .18]) { c.save(); c.rotate(a); limb(c, [0, 0, 0, -46], '#e9f7d8', 4); limb(c, [0, -40, -6, -70], '#4fae55', 4); limb(c, [0, -40, 6, -72], '#63c466', 4); c.restore(); } poly(c, [-15, -8, 15, -8, 12, 24, -12, 24], '#ff8fa0', 3); c.restore(); }
  if (!F && o.bag) { const w = o.bagw || 1, h = o.bagh || 1; rr(c, -25 * w, -88, 50 * w, 56 * h, 14); shaded(c, o.bag, -25 * w, -88, 50 * w, 56 * h); rr(c, -17 * w, -62, 34 * w, 23 * h, 7); fs(c, lt(o.bag, .22), 3); ln(c, [-20 * w, -70, 20 * w, -70], 2.2, dk(o.bag, .35)); }
  c.save(); c.translate(0, -112 + (o.nod || 0)); if (o.hrot) c.rotate(o.hrot); head(c, o, s); c.restore();
  if (o.sweat) { const t = G.tick * .05; for (const d of [-1, 1]) { const q = (t + (d > 0 ? .5 : 0)) % 1; c.globalAlpha = 1 - q; c.save(); c.translate(d * (38 + q * 16), -128 - q * 12 + q * q * 26); poly(c, [0, -7, 4.5, 2, 0, 5.5, -4.5, 2], '#8fdcff', 2); c.restore(); } c.globalAlpha = 1; }
  c.restore();
}

/* 女主角小满：丸子头插着铅笔，黄开衫，蓝裤子，两只袜子不成对，斜挎「班」字包，手里拎着还剩下的早餐 */
const HERO = { hs: 'hero', hair: '#6b3352', top: '#ffc633', bot: '#3c5ba0', sock: 1, skin: '#ffe0c4', badge: 1, blush: 1, kit: 'hero', lash: 1 };
function fire(c, n, R, spin = 1) { for (let L = 0; L < 3; L++) for (let i = 0; i < n; i++) { const a = (i + L * .33) / n * TAU, w = 1 + .22 * Math.sin(G.tick * .5 * spin + i * 2 + L), r = R * [1, .84, .66][L]; c.beginPath(); c.moveTo(Math.cos(a - .32) * r * .55, Math.sin(a - .32) * r * .8); c.quadraticCurveTo(Math.cos(a - .12) * r * 1.05, Math.sin(a - .12) * r * 1.2, Math.cos(a) * r * w, Math.sin(a) * r * 1.25 * w - r * .2); c.quadraticCurveTo(Math.cos(a + .14) * r * .9, Math.sin(a + .14) * r * 1.1, Math.cos(a + .32) * r * .55, Math.sin(a + .32) * r * .8); c.fillStyle = ['#ff5a24', '#ff9a1f', '#ffe066'][L]; c.fill(); } }
function hero(c, x, y, s, o = {}) {
  if (o.rage) { c.save(); c.translate(x, y - 84 * s); c.scale(s, s); glow(c, 0, 0, 130, '#ffb020', .55); fire(c, 9, 78); c.restore(); }
  person(c, x, y, s, Object.assign({}, HERO, o));
  if (o.view === 'front' || o.nobag) return;
  c.save(); c.translate(x, y); c.scale(s, s); if (o.rot) { c.translate(0, -60); c.rotate(o.rot); c.translate(0, 60); } const amp = o.amp === undefined ? 1 : o.amp, sw = Math.sin(o.ph || 0) * amp; c.translate(0, -Math.abs(Math.cos(o.ph || 0)) * amp * 4);
  c.save(); c.translate(18, -80); c.rotate(sw * .12); ln(c, [-32, -3, 2, 20], 8); ln(c, [-32, -3, 2, 20], 4, '#d83f5c'); rr(c, -15, 17, 33, 32, 7); shaded(c, '#ff7078', -15, 17, 33, 32, 3.5); rr(c, -15, 17, 33, 12, 6); fs(c, lt('#ff7078', .18), 2.6); txt(c, '班', 1.5, 37, 16, { st: '#a8273f', lw: 4, deco: 1 }); c.restore();
  if ((o.arm || 'walk') === 'walk' && foodLeft()) { c.save(); c.translate(-29, -42 - sw * 10); c.rotate(-sw * .25); ln(c, [-6, 0, -8, 12], 2.4); ln(c, [6, 0, 8, 12], 2.4); c.beginPath(); c.moveTo(-14, 11); c.lineTo(14, 11); c.quadraticCurveTo(17, 32, 11, 35); c.lineTo(-11, 35); c.quadraticCurveTo(-17, 32, -14, 11); c.closePath(); fs(c, 'rgba(255,255,255,.72)', 3); let n = 0; for (let i = 2; i >= 0; i--) if (G.food[i]) { food(c, i, n % 2 ? 4 : -4, 28 - n * 6, .42); n++; } c.restore(); }
  c.restore();
}
/* 满车的人：十二张脸，各有各的早晨 */
const CAST = [
  { hs: 'curly', hair: '#7a5566', top: '#e9618a', kit: 'dots', leek: 1, old: 1, ear: 1, skin: '#ffd9b5' }, { hs: 'part', hair: '#2c2433', top: '#3f5688', kit: 'suit', tie: '#e0485a', arm: 'strap', glass: 1 },
  { hs: 'pony', hair: '#3b2a3a', top: '#3f86e0', kit: 'track', phones: '#ff7d8f', bot: '#3f86e0' }, { hs: 'bald', hair: '#a9a3ad', top: '#e8e2cf', old: 1, arm: 'read', stache: 1, bot: '#8a7a68' },
  { hs: 'long', hair: '#a84e63', top: '#8a6fe0', mask: 1, lash: 1 }, { hs: 'crew', hair: '#2c2433', top: '#ff8a3d', kit: 'vest', skin: '#e9b58c', fat: 4 }, { hs: 'bob', hair: '#2b2b44', top: '#4cc2a5', kit: 'hood', glass: 2, face: 'pout' },
  { hs: 'short', hair: '#4a3222', top: '#d9534f', kit: 'plaid', glass: 1, beard: 0 }, { hs: 'cap', cap: '#3aa0d8', hair: '#3b2a3a', top: '#f4f1ea', kit: 'stripe', col2: '#3aa0d8' }, { hs: 'bun', hair: '#8d8896', top: '#7aa86a', old: 1, glass: 2, arm: 'hold' },
  { hs: 'curly', hair: '#e07a3f', top: '#3e3a5c', kit: 'hood', phones: '#8ff0c0' }, { hs: 'short', hair: '#1f1b2b', top: '#9aa6bf', kit: 'suit', tie: '#4cc2a5', face: 'sleepy', beard: 1 }
];
const cast = i => CAST[((i % 12) + 12) % 12];
function courier(c, x, y, s, o = {}) { person(c, x, y, s, Object.assign({ hs: 'helmet', cap: '#ffb31f', ears: 1, top: '#ffb31f', bot: '#39304f', bag: '#ff9a1f', bagw: 1.3, bagh: 1.2, hair: '#3b2a3a', shoe: '#5b4a78' }, o)); if (!o.noplate) plate(c, x, y - 172 * s, '外卖员', '超时倒计时 00:59', '#ffcf4d', .9 * s); }
const BOSS = { view: 'front', hs: 'bald', hair: '#4a3c52', top: '#37456f', kit: 'suit', tie: '#e0a52f', face: 'smile', gold: 1, fat: 9, bot: '#2c3358', shoe: '#4a3040', skin: '#ffd6b0' };
const COACH = { hs: 'crew', hair: '#2c2433', band: '#ffe14d', top: '#ff4d5e', bot: '#39304f', view: 'front', face: 'smile', fat: 8, skin: '#f0bb90', sleeve: '#f0bb90' };
const RIVAL = { hs: 'part', hair: '#2c2433', glass: 1, top: '#eef1fa', kit: 'suit', tie: '#3f76c8', bot: '#39466e' };

/* ── 早餐 ── */
function food(c, i, x, y, s, gone) {
  c.save(); c.translate(x, y); c.scale(s, s); c.lineJoin = c.lineCap = 'round'; if (gone) c.globalAlpha *= .32;
  if (i === 0) { c.beginPath(); c.moveTo(-20, 11); c.bezierCurveTo(-25, -13, -8, -15, 0, -15); c.bezierCurveTo(8, -15, 25, -13, 20, 11); c.quadraticCurveTo(0, 19, -20, 11); c.closePath(); fs(c, gv(c, -15, 16, '#fffdf7', '#efdcc4'), 3); c.beginPath(); c.moveTo(-11, -12); c.quadraticCurveTo(-4, -6, -2, -14); c.quadraticCurveTo(2, -5, 9, -12); c.quadraticCurveTo(7, 0, 2, 4); c.quadraticCurveTo(-7, 3, -11, -12); fs(c, gv(c, -14, 4, '#e0523c', '#9c2a24'), 2); el(c, -3, -5, 2, 1.5, '#ff9a7a', 0); qd(c, [-16, 4, -15, -5, -11, -8], 2, 'rgba(255,255,255,.9)'); }
  if (i === 1) for (const [a, b] of [[-9, -5], [9, -5], [0, 7]]) { c.beginPath(); c.moveTo(a - 14, b + 5); c.quadraticCurveTo(a, b - 18, a + 14, b + 5); c.quadraticCurveTo(a, b + 11, a - 14, b + 5); c.closePath(); fs(c, gv(c, b - 9, b + 9, '#fff0c4', '#f0b25a'), 2.8); qd(c, [a - 10, b + 5, a, b + 9, a + 10, b + 5], 3.4, '#c9742a'); for (const v of [-6, 0, 6]) qd(c, [a + v - 2, b - 2, a + v, b - 5, a + v + 2, b - 2], 1.6, '#c98a3a'); }
  if (i === 2) { c.beginPath(); c.moveTo(-20, -11); c.quadraticCurveTo(0, -19, 20, -11); c.quadraticCurveTo(24, 2, 19, 13); c.quadraticCurveTo(0, 18, -19, 13); c.quadraticCurveTo(-24, 2, -20, -11); c.closePath(); fs(c, gv(c, -16, 16, '#86c46a', '#3f7a3c'), 3); c.save(); c.clip(); for (let a = 0; a < 9; a++) ln(c, [0, 2, Math.cos(a * .7) * 30, 2 + Math.sin(a * .7) * 24], 1.5, 'rgba(38,84,40,.5)'); c.restore(); ln(c, [0, -15, 0, 16], 3.6, '#f6e3ae'); ln(c, [-22, 1, 21, 1], 3.6, '#f6e3ae'); qd(c, [0, 0, -10, -11, -9, -2], 2.6, '#f6e3ae'); qd(c, [0, 0, 10, -11, 9, -2], 2.6, '#f6e3ae'); }
  c.restore();
}
function steam(c, x, y, n = 3, s = 1) { c.lineCap = 'round'; for (let i = 0; i < n; i++) { const k = (G.tick * .011 + i / n) % 1, a = Math.sin(k * Math.PI) * .75; c.beginPath(); const sx = x + (i - (n - 1) / 2) * 22 * s; c.moveTo(sx, y - k * 46 * s); c.bezierCurveTo(sx + 9 * s, y - k * 46 * s - 9 * s, sx - 9 * s, y - k * 46 * s - 18 * s, sx + 2 * s, y - k * 46 * s - 28 * s); c.lineWidth = 6 * s; c.strokeStyle = `rgba(255,255,255,${a})`; c.stroke(); } }
function star(c, x, y, r, fill, rot = 0, lw = 3) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + rot + i * Math.PI / 5, q = i % 2 ? r * .5 : r; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); fs(c, fill, lw); }

/* ── 侧面的单车 ── bad: seat 没坐垫 / chain 掉链 / flat 瘪胎；low 坐垫卡最低；best 崭新 */
function bikeArt(c, o) {
  const col = o.col, d = dk(col, .25); c.lineJoin = c.lineCap = 'round'; c.globalAlpha = .22; el(c, 0, 1, 74, 7, INK, 0); c.globalAlpha = 1;
  const wheel = (x, flat) => { const y = flat ? -17 : -25, a = flat ? 26 : 24, b = flat ? 17 : 24; el(c, x, y, a, b, 'rgba(255,255,255,.25)', 8.5); el(c, x, y, a - 1, b - 1, null, 2, '#6c6080'); for (let i = 0; i < 7; i++) { const t = i * Math.PI / 7 + .2; ln(c, [x - Math.cos(t) * (a - 4), y - Math.sin(t) * (b - 4), x + Math.cos(t) * (a - 4), y + Math.sin(t) * (b - 4)], 1.3, '#9a92ad'); } if (flat) { c.beginPath(); c.moveTo(x - 30, -2); c.quadraticCurveTo(x - 20, -9, x, -5); c.quadraticCurveTo(x + 20, -9, x + 31, -2); c.quadraticCurveTo(x, 4, x - 30, -2); fs(c, INK, 2); qd(c, [x + 30, -10, x + 38, -12, x + 42, -7], 2.5, '#9a92ad'); qd(c, [x + 32, -4, x + 40, -4, x + 46, 0], 2.5, '#9a92ad'); } el(c, x, y, 5, 5, '#d9d4e6', 2.5); };
  wheel(-43); wheel(43, o.bad === 'flat'); qd(c, [-70, -34, -60, -56, -36, -52], 6); qd(c, [-70, -34, -60, -56, -36, -52], 2.6, col);
  limb(c, [-43, -25, -17, -58], col, 6); limb(c, [-43, -25, 2, -24], d, 5); limb(c, [43, -25, 30, -62, 25, -80], col, 7); limb(c, [-17, -58, 2, -24, 29, -61], col, 8); limb(c, [-17, -56, 28, -60], col, 7);
  rr(c, -4, -62, 22, 13, 3); fs(c, '#fff', 2.5); c.fillStyle = INK; for (let i = 0; i < 9; i++) if (hsh(i + 5) > .35) c.fillRect(-1.5 + i % 3 * 3.2, -59.5 + Math.floor(i / 3) * 3, 2.4, 2.4); c.fillStyle = col; c.fillRect(10, -58, 5, 5);
  limb(c, [25, -80, 14, -86, 10, -84], '#4b3f63', 5); limb(c, [25, -80, 36, -86], '#4b3f63', 5); el(c, 20, -88, 4, 4, '#ffd34d', 2.2);
  c.beginPath(); c.moveTo(33, -79); c.lineTo(60, -79); c.lineTo(55, -56); c.lineTo(37, -56); c.closePath(); fs(c, gv(c, -79, -56, '#f7f3ff', '#c9c0dc'), 3); for (let i = 1; i < 4; i++) ln(c, [33 + i * 6.6, -77, 37 + i * 4.6, -58], 1.6, '#8d83a6'); ln(c, [35, -68, 58, -68], 1.6, '#8d83a6');
  const sy = o.bad === 'seat' ? -75 : o.low ? -60 : -78; limb(c, [-17, -56, -20, sy], '#cfc8de', 5);
  if (o.bad === 'seat') { el(c, -20, sy - 2, 5, 3, '#8d83a6', 2.5); c.setLineDash([5, 5]); c.beginPath(); c.ellipse(-22, sy - 9, 18, 7, -.06, 0, TAU); c.lineWidth = 2.5; c.strokeStyle = '#e0364a'; c.stroke(); c.setLineDash([]); txt(c, '？', -21, sy - 26, 19, { fill: '#ff5d73', deco: 1 }); }
  else { c.beginPath(); c.moveTo(-41, sy - 6); c.quadraticCurveTo(-36, sy - 13, -22, sy - 9); c.quadraticCurveTo(-8, sy - 11, -4, sy - 5); c.quadraticCurveTo(-10, sy, -22, sy + 1); c.quadraticCurveTo(-40, sy + 3, -41, sy - 6); fs(c, gv(c, sy - 12, sy + 2, '#6a5a86', '#2f2544'), 3); qd(c, [-34, sy - 7, -28, sy - 10, -18, sy - 7], 2, 'rgba(255,255,255,.5)'); }
  if (o.low) { ln(c, [-52, -62, -52, -84], 3, '#e0364a'); poly(c, [-57, -66, -47, -66, -52, -58], '#e0364a'); }
  el(c, 2, -24, 9, 9, '#eee8f6', 3); el(c, 2, -24, 3, 3, INK, 0); limb(c, [2, -24, 7, -9], '#8d83a6', 3.5); rr(c, 1, -10, 14, 6, 3); fs(c, '#4b3f63', 2.2);
  if (o.bad === 'chain') { for (const [w, k] of [[7, INK], [3.4, '#c98a4a']]) { c.setLineDash(w > 5 ? [] : [3, 4]); c.beginPath(); c.moveTo(-14, -21); c.bezierCurveTo(-16, 4, 4, 10, 14, 0); c.bezierCurveTo(22, -8, 32, 2, 26, 9); c.lineWidth = w; c.strokeStyle = k; c.stroke(); } c.setLineDash([]); }
  else { ln(c, [3, -32, -43, -29], 2.2); ln(c, [3, -16, -43, -21], 2.2); }
  if (o.best) { qd(c, [-12, -52, 4, -34, 6, -30], 2.6, 'rgba(255,255,255,.9)'); rr(c, 38, -104, 30, 17, 5); fs(c, '#ffe14d', 2.6); txt(c, '新', 53, -95.5, 12, { st: null, fill: '#d8304a', deco: 1 }); ln(c, [53, -87, 50, -79], 2); }
}
function bike(c, x, y, s, o = {}) { c.save(); c.translate(x, y); c.scale(s, s); cached(c, ['B', o.col, o.bad, o.low, o.best].join(), -82, -112, 168, 130, s, q => bikeArt(q, o)); if (o.best) for (let i = 0; i < 4; i++) { const k = (G.tick * .03 + i * .25) % 1; star(c, -50 + i * 34, -92 + (i % 2) * 34, 9 * Math.sin(k * Math.PI), '#fff6b0', k, 2); } c.restore(); }

/* ── 矮座车 ── 背后看：膝盖比耳朵还高 */
function lowRider(c, x, y, s, ph, o = {}) {
  c.save(); c.translate(x, y); c.scale(s, s); c.rotate(o.rot || 0); c.lineJoin = c.lineCap = 'round'; c.globalAlpha *= .24; el(c, 0, 0, 46 - Math.min(18, (o.up || 0) * .2), 9, INK, 0); c.globalAlpha /= .24; c.translate(0, -(o.up || 0));
  rr(c, -7, -48, 14, 48, 7); fs(c, '#39304f', 3.5); ln(c, [-2, -40, -2, -8], 2.5, '#7d7096'); rr(c, -11, -40, 22, 9, 4); fs(c, '#4fc27f', 2.8); rr(c, -9, -24, 18, 8, 3); fs(c, '#ff5d73', 2.5);
  limb(c, [-42, -96, -30, -101, 30, -101, 42, -96], '#8d83a6', 4); for (const d of [-1, 1]) limb(c, [d * 34, -100, d * 44, -95], '#39304f', 6);
  const a = Math.sin(ph), K = d => { const u = d * a, ky = -98 - u * 34, kx = d * (43 + Math.abs(u) * 5), fy = -14 - u * 12; limb(c, [d * 11, -38, kx, ky], HERO.bot, 15); limb(c, [kx, ky, d * 18, fy - 6], HERO.bot, 12); ln(c, [d * 19, fy - 9, d * 18.4, fy - 3], 11, d < 0 ? '#ff5d73' : '#35bfd0'); el(c, d * 20, fy + 1, 12, 7, '#fff', 3.5); ln(c, [d * 20 - 9, fy + 4, d * 20 + 9, fy + 4], 2, '#ff7d8f'); el(c, kx - d * 2, ky - 2, 5.5, 4, rgba('#ffffff', .35), 0); };
  K(-1); K(1); c.translate(0, 8); person(c, 0, 0, .96, Object.assign({}, HERO, { noleg: 1, nosh: 1, amp: 0, hrot: a * .13, nod: -Math.abs(a) * 6, arm: 'hip', sweat: o.sweat }));
  c.save(); c.translate(16, -76); ln(c, [-30, -2, 2, 18], 7); ln(c, [-30, -2, 2, 18], 3.6, '#d83f5c'); rr(c, -12, 15, 28, 27, 6); shaded(c, '#ff7078', -12, 15, 28, 27, 3.2); txt(c, '班', 2, 30, 14, { st: '#a8273f', lw: 4, deco: 1 }); c.restore();
  rr(c, -19, -35, 38, 12, 6); fs(c, gv(c, -36, -22, '#6a5a86', '#2f2544'), 3.5); c.restore();
}
/* 正面特写：膝盖一下一下顶在下巴上 */
function kneeShot(c, t, ph) {
  const a = Math.sin(ph), cy = H * .5 + 118, s = clamp(H / 430, 1.45, 1.9); c.save(); c.translate(W / 2, cy + Math.sin(ph * 2) * 2); c.scale(s, s); c.rotate(a * .045); c.lineJoin = c.lineCap = 'round';
  c.globalAlpha = .25; el(c, 0, 24, 62, 11, INK, 0); c.globalAlpha = 1;
  const hit = Math.pow(Math.abs(a), 3), hy = -96 - hit * 13;
  person(c, 0, 14, 1, Object.assign({}, HERO, { view: 'front', noleg: 1, nosh: 1, amp: 0, arm: 'none', badge: 0, hrot: a * .2, nod: -hit * 13, face: hit > .3 ? 'bonk' : 'shock' }));
  for (const d of [-1, 1]) limb(c, [d * 22, -60, d * 44, -44, d * 42, -34], HERO.top, 10);
  // 车头
  limb(c, [-50, -32, -24, -38, 24, -38, 50, -32], '#8d83a6', 5); for (const d of [-1, 1]) { limb(c, [d * 42, -35, d * 54, -30], '#39304f', 7); el(c, d * 46, -36, 7.5, 7.5, HERO.skin, 3.4); }
  const K = d => { const u = Math.max(0, d * a), lo = Math.max(0, -d * a), kx = d * (31 - u * 19), ky = -44 - u * 27 + lo * 20; limb(c, [d * 20, -14, kx, ky], HERO.bot, 19); limb(c, [kx, ky, d * 23, 8 - u * 16], HERO.bot, 15); el(c, kx - 3, ky - 4, 8, 6, rgba('#ffffff', .33), 0); rr(c, kx - 7, ky - 2, 13, 10, 3); fs(c, lt(HERO.bot, .25), 2.2); ln(c, [d * 23 - 4, 5 - u * 16, d * 23 + 4, 5 - u * 16], 9, d < 0 ? '#ff5d73' : '#35bfd0'); el(c, d * 25, 15 - u * 16, 14, 8, '#fff', 3.6); ln(c, [d * 25 - 10, 18 - u * 16, d * 25 + 10, 18 - u * 16], 2.2, '#ff7d8f'); };
  rr(c, -8, -30, 16, 56, 8); fs(c, '#39304f', 3.6); ln(c, [-3, -20, -3, 18], 2.6, '#7d7096'); K(a > 0 ? -1 : 1); K(a > 0 ? 1 : -1);
  c.beginPath(); c.moveTo(-25, -37); c.lineTo(25, -37); c.lineTo(19, -14); c.lineTo(-19, -14); c.closePath(); fs(c, gv(c, -37, -14, '#f7f3ff', '#c9c0dc'), 3.4); for (let i = -3; i < 4; i++) ln(c, [i * 7, -35, i * 5.4, -16], 1.7, '#8d83a6'); let n = 0; for (let i = 2; i >= 0; i--) if (G.food[i]) { food(c, i, -12 + n * 13, -40, .52); n++; }
  if (hit > .55) { const sx = a > 0 ? 1 : -1; for (let i = 0; i < 5; i++) { const q = -2.6 + i * .5; ln(c, [sx * 12 + Math.cos(q) * 24, hy + 20 + Math.sin(q) * 17, sx * 12 + Math.cos(q) * 36, hy + 20 + Math.sin(q) * 27], 4, '#ffe14d'); } }
  c.restore(); if (hit > .5) txt(c, '咚！', clamp(W / 2 + (a > 0 ? 92 : -96), Z.l + 42, Z.r2 - 40), cy - 128 * s, 32, { fill: '#ffe14d', rot: a > 0 ? .15 : -.15 });
}
function dog(c, x, y, s, t) {
  c.save(); c.translate(x, y); c.scale(s, s); c.lineCap = c.lineJoin = 'round'; const f = '#e6a75a'; c.globalAlpha *= .22; el(c, 0, 0, 62, 9, INK, 0); c.globalAlpha /= .22; const w = Math.sin(t * 16) * 9; c.beginPath(); c.moveTo(42, -42); c.quadraticCurveTo(66, -44, 64 + w, -72); c.lineWidth = 17; c.strokeStyle = INK; c.stroke(); c.lineWidth = 10; c.strokeStyle = f; c.stroke();
  for (const a of [-2, 40]) limb(c, [a, -16, a, -5], dk(f, .2), 9); el(c, 12, -33, 43, 27, gv(c, -60, -6, lt(f, .25), dk(f, .18)), 4); el(c, 18, -18, 26, 9, '#fff1da', 0); for (const a of [-14, 30]) limb(c, [a, -14, a, -5], f, 9);
  c.translate(-30, -46 + Math.abs(Math.sin(t * 7)) * 6); poly(c, [-23, -12, -35, -42, -5, -25], '#b87833', 4); poly(c, [21, -14, 33, -42, 5, -25], '#b87833', 4); el(c, 0, 0, 30, 26, gv(c, -26, 26, lt(f, .25), dk(f, .12)), 4); el(c, -2, 11, 18, 12, '#fff6e6', 3); el(c, -2, 5, 6, 4.5, INK, 0); el(c, -4, 4, 2, 1.3, '#fff', 0); qd(c, [-18, -4, -12, -12, -6, -4], 3.6); qd(c, [6, -4, 12, -12, 18, -4], 3.6); qd(c, [-8, 13, -2, 18, 4, 13], 2.6); el(c, 13, 5, 5, 3.5, '#ff9c9c', 0); rr(c, -16, 22, 34, 8, 4); fs(c, '#e0485a', 3); c.restore();
}

/* ── 立体感的面 ── */
function quad(c, x1, y1, z1, x2, y2, z2, fill) { const a = pj(x1, y1, z1), b = pj(x2, y1, z1), d = pj(x2, y2, z2), e = pj(x1, y2, z2); poly(c, [a[0], a[1], b[0], b[1], d[0], d[1], e[0], e[1]], fill); }
function wall(c, x, y1, y2, z1, z2, fill, lw, st) { const a = pj(x, y1, z1), b = pj(x, y2, z1), d = pj(x, y2, z2), e = pj(x, y1, z2); poly(c, [a[0], a[1], b[0], b[1], d[0], d[1], e[0], e[1]], fill, lw, st); }
const dot = (c, x, y, z, a, fill) => { const p = pj(x, y, z); c.beginPath(); c.ellipse(p[0], p[1], a * p[2], a * p[2] * Math.min(1, 1.9 / z), 0, 0, TAU); c.fillStyle = fill; c.fill(); };
// 把 w×h 的平面图贴到侧墙上（近似）
function onWall(c, x, y0, y1, z1, z2, w, h, draw) { const a = pj(x, y1, z1), b = pj(x, y1, z2), e = pj(x, y0, z1), f = pj(x, y0, z2); c.save(); poly(c, [a[0], a[1], b[0], b[1], f[0], f[1], e[0], e[1]]); c.clip(); const L = x < 0, p = L ? a : b, q = L ? b : a, hl = L ? e[1] - a[1] : f[1] - b[1], hr = L ? f[1] - b[1] : e[1] - a[1], ha = (hl + hr) / 2, mid = ((p[1] + q[1]) + (L ? e[1] + f[1] : f[1] + e[1])) / 4; c.transform((q[0] - p[0]) / w, 0, 0, Math.max(hl, hr) / h, p[0], mid - Math.max(hl, hr) / 2); draw(c); c.restore(); }
