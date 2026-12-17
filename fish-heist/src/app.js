// 偷鱼干 · 画面、声音、输入。规则全在 core.js。
(() => {
'use strict';
const C = window.FishCore, $ = (s) => document.querySelector(s), Q = new URLSearchParams(location.search);
const stage = $('#stage'), cv = $('#cv'), x2 = cv.getContext('2d'), awake = $('#awake');
let W = 1, H = 1, DPR = 1, IW = 1, IH = 1, OX = 0, OY = 0, seed = +(Q.get('seed') || (Date.now() % 1e6)), g = C.create(seed), T = 0, started = false;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), R = Math.random;
const ART = {}, load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('素材没载入 ' + src)); i.src = src; });
const blank = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function trim(img) { // 裁掉透明边
  const s = Math.min(1, 900 / Math.max(img.width, img.height)), c = blank(img.width * s | 0, img.height * s | 0), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data; let a = c.width, b = c.height, e = 0, f = 0;
  for (let j = 0; j < c.height; j += 2) for (let i = 0; i < c.width; i += 2) if (d[(j * c.width + i) * 4 + 3] > 60) { if (i < a) a = i; if (i > e) e = i; if (j < b) b = j; if (j > f) f = j; }
  const o = blank(e - a + 2, f - b + 2); o.getContext('2d').drawImage(c, a, b, o.width, o.height, 0, 0, o.width, o.height); return o;
}
function shade(img, blur, al) { const p = blur * 1.4 | 0, s = blank(img.width + p * 2, img.height + p * 2), y = s.getContext('2d'); y.shadowColor = `rgba(52,26,6,${al})`; y.shadowBlur = blur; y.shadowOffsetX = 5000; y.drawImage(img, p - 5000, p); s.pad = p; return s; }

// ---------- 竹匾透视：场景图里四个内角（占图宽高的比例） ----------
const TRAY = { tl: [110 / 675, 548 / 1200], tr: [556 / 675, 548 / 1200], bl: [14 / 675, 1066 / 1200], br: [661 / 675, 1066 / 1200] };
function at(x, y) { const L = lerp(TRAY.tl[0], TRAY.bl[0], y), Rr = lerp(TRAY.tr[0], TRAY.br[0], y); return { x: OX + lerp(L, Rr, x) * IW, y: OY + lerp(TRAY.tl[1], TRAY.bl[1], y) * IH, u: (Rr - L) * IW }; }
const perY = () => (TRAY.bl[1] - TRAY.tl[1]) * IH; // y 走 1 等于多少像素
function layout() {
  W = stage.clientWidth; H = stage.clientHeight; DPR = Math.min(2, window.devicePixelRatio || 1); cv.width = W * DPR; cv.height = H * DPR; x2.setTransform(DPR, 0, 0, DPR, 0, 0);
  const k = Math.max(W / 9, H / 16); IW = 9 * k; IH = 16 * k; OX = (W - IW) / 2; OY = (H - IH) / 2;
}

// ---------- 声音（现合成） ----------
let ac = null, out = null, nbuf = null, mute = Q.has('mute');
function setMute(v) { mute = v; if (out) out.gain.value = v ? 0 : 0.8; }
function audio() { if (mute) return; if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = 0.8; const k = ac.createDynamicsCompressor(); out.connect(k); k.connect(ac.destination); } if (ac.state !== 'running') ac.resume(); }
function env(a, t, d, v) { a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + 0.008); a.gain.exponentialRampToValueAtTime(0.0008, t + d); }
function tone(f0, f1, d, v, type, at0 = 0) { if (!ac || mute) return; const t = ac.currentTime + at0, o = ac.createOscillator(), a = ac.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); env(a, t, d, v); o.connect(a); a.connect(out); o.start(t); o.stop(t + d + 0.03); }
function hiss(f, q, d, v, at0 = 0, f1) { if (!ac || mute) return; if (!nbuf) { nbuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const x = nbuf.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = R() * 2 - 1; } const t = ac.currentTime + at0, s = ac.createBufferSource(), b = ac.createBiquadFilter(), a = ac.createGain(); s.buffer = nbuf; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (f1) b.frequency.exponentialRampToValueAtTime(f1, t + d); env(a, t, d, v); s.connect(b); b.connect(a); a.connect(out); s.start(t); s.stop(t + d + 0.03); }
const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* 不支持震动 */ } };
const ding = (v, at0 = 0) => [2093, 3322, 4710, 5920].forEach((f, i) => tone(f * (1 + (R() - 0.5) * 0.012), f, 0.5 - i * 0.09, v / (i + 1), 'sine', at0));
const SND = {
  touch() { hiss(700, 1, 0.07, 0.16); },
  feel: { none() { buzz(8); }, bell() { ding(0.05); buzz([6, 40, 6]); }, snap() { hiss(3400, 5, 0.03, 0.3); tone(1300, 900, 0.03, 0.1, 'square'); buzz([14, 50, 14]); }, fake() { tone(820, 1250, 0.09, 0.14); buzz([30, 30, 30]); }, zap() { hiss(5200, 6, 0.12, 0.07); buzz([5, 12, 5, 12, 5, 12, 5]); }, glue() { hiss(260, 3, 0.16, 0.25); buzz(45); } },
  tick(v) { ding(0.03 + v * 0.05); }, ring() { for (let i = 0; i < 6; i++) ding(0.17 * Math.exp(-i * 0.25), i * 0.085); buzz([20, 40, 20, 40, 20, 40, 20]); },
  snap() { hiss(2600, 0.6, 0.06, 0.9); tone(210, 70, 0.1, 0.6); buzz([80, 30, 30]); }, squeak() { tone(900, 1750, 0.09, 0.22); tone(1750, 800, 0.12, 0.2, 'sine', 0.09); buzz([20, 20, 20]); },
  zap() { for (let i = 0; i < 9; i++) hiss(3000 + R() * 4000, 2, 0.035, 0.55, i * 0.032); tone(120, 60, 0.3, 0.35, 'sawtooth'); buzz([15, 10, 15, 10, 15, 10, 60]); },
  stretch(v) { hiss(300 + v * 500, 5, 0.08, 0.14); }, free() { tone(260, 620, 0.09, 0.3); hiss(900, 1, 0.06, 0.2); buzz(20); },
  snore(inn) { if (inn) hiss(170, 5, 0.75, 0.20, 0, 240); else hiss(420, 2.5, 0.65, 0.07, 0, 260); }, huh() { tone(300, 430, 0.22, 0.16, 'triangle'); }, who() { tone(420, 300, 0.12, 0.22, 'sawtooth'); tone(380, 620, 0.24, 0.2, 'sawtooth', 0.13); },
  slipper() { hiss(800, 0.8, 0.25, 0.35, 0, 2200); hiss(1400, 0.5, 0.08, 0.9, 0.26); tone(160, 60, 0.14, 0.7, 'sine', 0.26); buzz([0, 260, 90]); }, meow() { tone(620, 940, 0.13, 0.11, 'sawtooth'); tone(940, 460, 0.28, 0.1, 'sawtooth', 0.12); },
  got(extra) { [659, 880, extra ? 1319 : 1047].forEach((f, i) => tone(f, f, 0.22, 0.14, 'triangle', i * 0.06)); for (let i = 0; i < 3; i++) hiss(1700, 1.6, 0.05, 0.2, 0.2 + i * 0.11); buzz(25); }, leave() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.4, 0.13, 'triangle', i * 0.07)); },
};

// ---------- 画面 ----------
const paw = { x: 0, y: 0 }, fly = []; let shake = 0, flash = 0, clamp1 = null, slip = null, zzz = [], zT = 0, snoreIn = true, stars = [], wake = 0, hurtT = 0;
const LEN = 0.40, DRAW = { bell: 0.115, snap: 0.26, zap: 0.46, glue: 0.30 };
function sprite(img, sh, x, y, h, rot, lift, al = 1) { const s = h / img.height; x2.save(); x2.globalAlpha = al; if (sh) { x2.save(); x2.translate(x + 3 + lift * 9, y + 4 + lift * 13); x2.rotate(rot); x2.globalAlpha = al * lerp(0.95, 0.55, lift); x2.drawImage(sh, (-img.width / 2 - sh.pad) * s, (-img.height / 2 - sh.pad) * s, sh.width * s, sh.height * s); x2.restore(); } x2.translate(x, y); x2.rotate(rot); x2.drawImage(img, -img.width * s / 2, -img.height * s / 2, img.width * s, img.height * s); x2.restore(); }
function drawFish(f, i) {
  if (f.gone) return; const o = at(f.x0, f.y0), p = at(f.x0 + f.dx, f.y0 + f.dy), held = g.hold && g.hold.i === i, k = f.peek, u = o.u, side = f.x0 > 0.5 ? -1 : 1;
  // 先画压在底下的机关
  if (f.trap === 'zap') {
    const h = DRAW.zap * u, red = g.red(f), cy = o.y + h * 0.237; sprite(ART.racket, ART.racketS, o.x, cy, h, 0, 0); const lx = o.x, ly = cy + h * 0.228, rad = red ? u * 0.075 : u * 0.018, gr = x2.createRadialGradient(lx, ly, 0, lx, ly, rad); gr.addColorStop(0, red ? '#fff2ec' : '#5a1410'); gr.addColorStop(red ? 0.22 : 0.7, red ? '#ff2a1a' : '#3a0c0a'); gr.addColorStop(1, 'rgba(255,30,10,0)'); x2.fillStyle = gr; x2.fillRect(lx - rad, ly - rad, rad * 2, rad * 2);
    if (red) { x2.strokeStyle = 'rgba(150,215,255,.75)'; x2.lineWidth = 1; for (let n = 0; n < 2; n++) { let ax = o.x + (R() - 0.5) * u * 0.17, ay = o.y + (R() - 0.5) * u * 0.2 - h * 0.1; x2.beginPath(); x2.moveTo(ax, ay); for (let m = 0; m < 4; m++) { ax += (R() - 0.5) * 14; ay += (R() - 0.5) * 14; x2.lineTo(ax, ay); } x2.stroke(); } }
  }
  if (f.trap === 'glue' && (k > 0.02 || f.dy > 0.01)) {
    const a = Math.max(k, f.dy > 0.01 ? 1 : 0), w = u * 0.20, h = u * DRAW.glue; x2.save(); x2.globalAlpha = a; x2.translate(o.x + side * a * u * 0.035, o.y); x2.rotate(side * 0.06); x2.fillStyle = 'rgba(60,30,8,.35)'; x2.fillRect(-w / 2 + 3, -h / 2 + 4, w, h); x2.fillStyle = '#d9cfa8'; x2.beginPath(); x2.roundRect(-w / 2, -h / 2, w, h, 5); x2.fill(); const gr = x2.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2); gr.addColorStop(0, 'rgba(255,250,215,.95)'); gr.addColorStop(0.5, 'rgba(205,186,120,.9)'); gr.addColorStop(1, 'rgba(236,222,165,.95)'); x2.fillStyle = gr; x2.beginPath(); x2.roundRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 4); x2.fill(); x2.restore();
    if (f.stuck > 0 && held) { x2.strokeStyle = 'rgba(244,232,180,.85)'; for (let n = 0; n < 7; n++) { if (n / 7 > f.stuck) continue; const ax = o.x + (n / 6 - 0.5) * w * 0.8, ay = o.y + ((n * 37 % 7) / 7 - 0.5) * h * 0.7; x2.lineWidth = 1 + f.stuck * 2.2; x2.beginPath(); x2.moveTo(ax, ay); x2.quadraticCurveTo((ax + p.x) / 2, (ay + p.y) / 2 + 5, p.x + (n / 6 - 0.5) * u * 0.07, p.y + (ay - o.y)); x2.stroke(); } }
  }
  if (f.trap === 'snap' && !(clamp1 && clamp1.i === i) && (k > 0.02 || f.fuse >= 0 || f.sprung)) { const a = f.fuse >= 0 || f.sprung ? 1 : k, j = f.fuse >= 0 ? (R() - 0.5) * 3 : 0; sprite(ART.trap, ART.trapS, o.x + side * a * u * (f.fuse >= 0 || f.sprung ? 0 : 0.085) + j, o.y - u * 0.01, DRAW.snap * u, side * 0.05, 0, a); if (f.sprung) { x2.save(); x2.strokeStyle = '#5d6066'; x2.lineWidth = 3; x2.strokeRect(o.x - u * 0.05, o.y - u * 0.11, u * 0.1, u * 0.09); x2.restore(); } }
  if (f.trap === 'bell' && (k > 0.02 || f.dy > 0.02 || f.swing > 0.05)) {
    const a = f.dy > 0.02 || f.swing > 0.05 ? 1 : k, bx = o.x + side * u * 0.115, by = o.y - u * 0.17, sw = Math.sin(T * 26) * f.swing * 0.5, ten = clamp(f.swing, 0, 1), hx = p.x, hy = p.y - LEN * p.u * 0.42; x2.save(); x2.globalAlpha = a; x2.strokeStyle = `rgb(${lerp(168, 255, ten) | 0},${lerp(34, 60, ten) | 0},30)`; x2.lineWidth = lerp(1.6, 2.8, ten); x2.beginPath(); x2.moveTo(bx, by - u * 0.03); const sag = Math.max(0, 1 - f.dy * 3) * u * 0.06, jit = ten * Math.sin(T * 90) * 2.5; x2.quadraticCurveTo((bx + hx) / 2 + jit, (by + hy) / 2 + sag, hx, hy); x2.stroke(); x2.restore(); sprite(ART.bell, ART.bellS, bx + sw * u * 0.05, by, DRAW.bell * u, sw, 0, a);
  }
  // 鱼干：一摸就被掀起一角
  const lift = held ? 0.35 + k * 0.5 : k * 0.4, trail = held ? clamp(-f.dx * 0.8, -0.25, 0.25) : 0, squash = f.trap === 'fake' && held ? 1 + Math.sin(T * 34) * 0.035 * k : 1, rot = side * k * (f.trap === 'none' ? 0.05 : 0.17) + trail + f.rot0; x2.save();
  if (f.trap === 'fake' && k > 0.3) x2.filter = 'saturate(1.5) brightness(1.1)'; sprite(ART.fish, ART.fishS, p.x - side * k * (f.trap === 'none' ? 0.01 : 0.045) * u, p.y - k * 0.02 * u, LEN * p.u * squash, rot, lift); x2.restore();
  if (f.trap === 'fake' && k > 0.5) { x2.save(); x2.translate(p.x - side * k * 0.045 * u, p.y - k * 0.02 * u); x2.rotate(rot); x2.fillStyle = `rgba(255,255,255,${0.5 * k})`; x2.beginPath(); x2.ellipse(-u * 0.018, -u * 0.06, u * 0.010, u * 0.045, 0.12, 0, 7); x2.fill(); x2.restore(); }
}
function drawPaw() {
  const p = g.frizz ? ART.frizz : ART.paw, sh = g.frizz ? ART.frizzS : ART.pawS, base = W * 0.205, pw = g.frizz ? base * 1.8 : base, s = pw / p.width, ph = p.height * s, cut = 0.45, rest = Math.max(ph * (1 - cut), H * 1.06 - paw.y - ph * cut), rot = clamp((W / 2 - paw.x) / W, -0.5, 0.5) * -0.5, k = (ph * cut + rest) / ph;
  x2.save(); x2.translate(paw.x, paw.y); x2.rotate(rot); x2.globalAlpha = 0.8; x2.drawImage(sh, -pw / 2 - sh.pad * s + 7, -sh.pad * s + 9, sh.width * s, sh.height * s * k); x2.globalAlpha = 1; x2.drawImage(p, 0, p.height * cut, p.width, p.height * (1 - cut), -pw / 2, ph * cut - 0.5, pw, rest); x2.drawImage(p, 0, 0, p.width, p.height * cut, -pw / 2, 0, pw, ph * cut);
  if (clamp1) { const h = base * 1.35;  x2.drawImage(ART.trap, -h * ART.trap.width / ART.trap.height / 2, -h * 0.18 + Math.sin(T * 40) * 2, h * ART.trap.width / ART.trap.height, h); } x2.restore();
}
function draw() {
  x2.clearRect(0, 0, W, H); const ox = Math.sin(T * 91) * shake * 8, oy = Math.cos(T * 77) * shake * 7; $('#bg').style.transform = awake.style.transform = `translate(${ox}px,${oy}px) scale(1.015)`; awake.style.opacity = wake; x2.save(); x2.translate(ox, oy);
  g.fish.map((f, i) => [f, i]).sort((a, b) => a[0].y0 - b[0].y0 || 0).filter(([, i]) => !(g.hold && g.hold.i === i)).forEach(([f, i]) => drawFish(f, i)); if (g.hold) drawFish(g.fish[g.hold.i], g.hold.i);
  for (const f of fly) sprite(ART.fish, ART.fishS, f.x, f.y, f.h, f.r, 0.6, clamp(f.t / 0.15, 0, 1));
  for (const z of zzz) { x2.save(); x2.globalAlpha = Math.sin(Math.PI * z.t) * 0.9; x2.fillStyle = '#fff'; x2.strokeStyle = 'rgba(40,20,8,.55)'; x2.lineWidth = 3; x2.font = `700 ${14 + z.t * 16}px "PingFang SC",sans-serif`; const zx = OX + IW * (0.60 + z.t * 0.12 + Math.sin(z.t * 6 + z.s) * 0.015), zy = OY + IH * (0.17 - z.t * 0.075); x2.strokeText('z', zx, zy); x2.fillText('z', zx, zy); x2.restore(); }
  drawPaw();
  if (slip) { const t = clamp(slip.t / 0.26, 0, 1), s = lerp(0.5, 1.5, t); sprite(ART.slipper, null, lerp(slip.x0, slip.x1, t), lerp(slip.y0, slip.y1, t) - Math.sin(Math.PI * t) * H * 0.06 + (slip.t > 0.26 ? (slip.t - 0.26) * H * 0.9 : 0), W * 0.24 * s, t * 9 + (slip.t > 0.26 ? (slip.t - 0.26) * 5 : 0), 0, clamp((0.9 - slip.t) * 4, 0, 1)); }
  for (const s of stars) { x2.save(); x2.globalAlpha = clamp(1 - s.t / s.d, 0, 1); x2.translate(s.x, s.y); x2.rotate(s.r + s.t * 4); x2.fillStyle = s.c; x2.beginPath(); for (let i = 0; i < 10; i++) { const q = (i % 2 ? 0.45 : 1) * s.s, a = i / 10 * Math.PI * 2; x2.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x2.fill(); x2.restore(); }
  x2.restore(); if (flash > 0.01) { x2.fillStyle = `rgba(205,235,255,${flash * 0.75})`; x2.fillRect(0, 0, W, H); } if (hurtT > 0) { const gr = x2.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75); gr.addColorStop(0, 'rgba(160,20,0,0)'); gr.addColorStop(1, `rgba(160,20,0,${hurtT * 0.8})`); x2.fillStyle = gr; x2.fillRect(0, 0, W, H); }
  const dusk = 1 - g.left / C.LEVELS[g.level].time; if (dusk > 0.55) { x2.fillStyle = `rgba(30,20,70,${(dusk - 0.55) * 0.75})`; x2.fillRect(0, 0, W, H); }
}
const burst = (x, y, c, n = 8) => { for (let i = 0; i < n; i++) { const a = R() * 6.283, v = W * (0.2 + R() * 0.5); stars.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: a, s: 4 + R() * 8, t: 0, d: 0.35 + R() * 0.35, c }); } };

// ---------- 流程 ----------
let busy = 0, after = null, toastT = 0, shown = 0, conts = 0, jumped = false, accX = 0, accY = 0, lastTick = 0, frozen = 0;
const cardOn = () => $('#card').classList.contains('on'), wait = (s, fn) => { busy = s; after = fn; };
const toast = (s, d) => { const e = $('#toast'); e.textContent = s; e.classList.add('on'); toastT = d; };
function hud() {
  const L = C.LEVELS[g.level], more = g.got >= L.need; $('#order').innerHTML = `鱼干 <b>${g.got}</b>/${L.need}`; $('#hearts').innerHTML = `<u>第 ${g.level + 1} 匾 ▾</u>` + Array.from({ length: C.HEARTS }, (_, i) => `<i class="${i < g.hearts ? '' : 'off'}"></i>`).join('');
  const b = $('#leave'); b.classList.toggle('on', more && g.phase === 'play' && !busy); b.textContent = g.real() ? `溜！（还剩 ${g.real()} 条）` : '溜！'; $('#tip').style.visibility = more ? 'hidden' : 'visible';
}
function deal() { layout(); g.fish.forEach((f) => { f.rot0 = (R() - 0.5) * 0.16; }); started = false; slip = clamp1 = null; fly.length = 0; stars = []; wake = 0; accX = accY = 0; $('#tip').textContent = C.LEVELS[g.level].tip; paw.x = W * 0.5; paw.y = H * 1.1; hud(); if (g.level > 0 && g.level !== shown) { shown = g.level; toast(C.LEVELS[g.level].tip, 2.4); } }
function card(h, p, btns) { const c = $('#card'), box = c.querySelector('.btns'); $('#toast').classList.remove('on'); toastT = 0; c.querySelector('h1').textContent = h; c.querySelector('p').textContent = p; box.textContent = ''; btns.forEach(([label, fn]) => { const k = document.createElement('button'); k.textContent = label; k.onclick = () => { audio(); c.classList.remove('on'); fn(); }; box.appendChild(k); }); c.classList.add('on'); }
function fresh(from = 0) { seed = (seed * 16807 + 11) % 2147483647; g = C.create(seed, from); if (!from) conts = 0; shown = from ? 0 : from; deal(); }
const KEY = 'fish-heist-cleared'; let cleared = new Set(); try { cleared = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) { /* 隐私窗口读不到 */ }
function markClear(lv) { cleared.add(lv); try { localStorage.setItem(KEY, JSON.stringify([...cleared])); } catch (e) { /* 存不了就算了 */ } }
function menu(h, p, btns) {
  card(h, p, btns); const box = $('#card .btns'), d = document.createElement('section'); d.className = 'grid';
  C.LEVELS.forEach((L, i) => { const k = document.createElement('button'); k.innerHTML = `<b>${i + 1}</b>${L.name}`; k.className = (cleared.has(i) ? 'done' : '') + (i === g.level && started ? ' now' : ''); k.setAttribute('aria-label', `第 ${i + 1} 匾 ${L.name}${cleared.has(i) ? '，已过' : ''}`); k.onclick = () => { audio(); $('#card').classList.remove('on'); fresh(i); jumped = i > 0; }; d.appendChild(k); }); box.appendChild(d);
  const s = document.createElement('button'), lab = () => { s.textContent = mute ? '声音：关' : '声音：开'; }; s.className = 'sound'; lab(); s.onclick = () => { setMute(!mute); audio(); lab(); }; box.appendChild(s);
}
function pause() { if (busy || cardOn() || g.phase !== 'play') return; letgo(); menu('换一匾', '九匾都开着，想偷哪匾点哪匾。亮边的是过了的。', [['接着偷', () => {}]]); }
function settle() {
  const s = g.stats, tail = [s.slipper && `挨了 ${s.slipper} 拖鞋`, s.snapped && `被夹 ${s.snapped} 次`, s.zapped && `触电 ${s.zapped} 次`].filter(Boolean).join('，');
  if (g.phase === 'won' || g.phase === 'next') markClear(g.level);
  if (g.phase === 'won') { const rest = C.LEVELS.length - cleared.size; return menu(rest ? '压轴得手' : '偷遍九匾', `${g.score} 分${tail ? '，' + tail : '，毛都没掉一根'}。${rest ? `还有 ${rest} 匾没过。` : ''}`, [['从第一匾再来', () => { jumped = false; fresh(); }]]); }
  if (g.phase === 'over') { const lv = g.level; return menu(s.zapped && g.frizz ? '炸毛收场' : '被阿婆轰走了', `倒在第 ${lv + 1} 匾${tail ? '，' + tail : ''}。`, [[lv ? `接着第 ${lv + 1} 匾` : '再来一次', () => { const n = conts + 1; fresh(lv); conts = n; }]]); }
  g.next(); deal();
}
const pos = (i) => at(g.fish[i].x0 + g.fish[i].dx, g.fish[i].y0 + g.fish[i].dy);
function onEvent(e) {
  const f = e.i != null ? g.fish[e.i] : null, p = f ? at(f.x0 + f.dx, f.y0 + f.dy) : null;
  switch (e.type) {
    case 'feel': SND.feel[e.trap](); if (e.trap !== 'none' && C.TRAPS[e.trap].hint) toast(C.TRAPS[e.trap].hint, 1.0); break;
    case 'ring': SND.ring(); toast('叮铃铃！线绷紧，鱼弹回去了', 1.3); shake = 0.35; break;
    case 'squeak': SND.squeak(); toast('吱——', 0.6); break;
    case 'unstick': SND.stretch(1); toast('硬拽不动，左右晃', 1.1); break;
    case 'free': SND.free(); toast('松了！', 0.6); break;
    case 'miss': SND.snap(); shake = 0.4; burst(at(f.x0, f.y0).x, at(f.x0, f.y0).y, '#ffe9b0', 6); break;
    case 'rubber': SND.squeak(); toast('偷了条橡皮的，白忙', 1.4); break;
    case 'got': SND.got(e.extra); toast(e.extra ? `多偷一条！+${e.pts}` : `到手 +${e.pts}`, 0.8); fly.push({ x: p.x, y: p.y, h: LEN * p.u, r: 0, t: 0.45 }); break;
    case 'stir': SND.huh(); toast('嗯……？', 0.6); break;
    case 'stare': SND.who(); toast('边个？！', 1.1); break;
    case 'nap': toast('又睡过去了', 0.8); break;
    case 'clamp': SND.snap(); SND.meow(); shake = 1; hurtT = 0.5; clamp1 = { t: 1.1, i: e.i }; frozen = 0.07; toast('嗷！夹到了', 1.2); break;
    case 'zap': SND.zap(); SND.meow(); shake = 0.8; flash = 1; hurtT = 0.4; burst(paw.x, paw.y, '#bfe6ff', 12); toast('滋——！炸毛了', 1.3); break;
    case 'slipper': SND.slipper(); shake = 0.2; hurtT = 0.5; { const q = at(f.x0, f.y0); slip = { t: 0, x0: OX + IW * 0.33, y0: OY + IH * 0.14, x1: paw.x || q.x, y1: (paw.y || q.y) + 20, hit: false }; } toast('拖鞋！', 1.1); break;
    case 'dark': toast('天黑了，没偷够', 1.7); break;
    case 'dusk': toast('天黑收工，够数了', 1.2); break;
  }
  hud();
}
const feed = (e) => { if (!e) return; const was = g.phase; [].concat(e).forEach(onEvent); if (was !== 'play' && !busy) wait(was === 'next' || was === 'won' ? 1.3 : 1.7, () => settle()); hud(); };
function leave() { if (busy || cardOn() || !g.leave()) return; SND.leave(); toast(`溜了！得手 ${g.got} 条`, 1.2); wait(1.3, settle); hud(); }
function hit(x, y) { let b = -1, m = 1e9; g.fish.forEach((f, i) => { if (f.gone) return; const p = pos(i), dx = (x - p.x) / (p.u * 0.115), dy = (y - p.y) / (p.u * 0.23), d = Math.hypot(dx, dy); if (d < 1.15 && d < m) { m = d; b = i; } }); return b; }
function grab(i) { if (busy || cardOn() || frozen > 0 || clamp1) return false; const e = g.down(i); if (!e) return false; started = true; accX = accY = 0; if (e.type === 'zap') { paw.x = pos(i).x; paw.y = pos(i).y; feed(e); } else SND.touch(); return true; }
function letgo() { g.up(); accX = accY = 0; }
let px = 0, py = 0, pid = null;
stage.addEventListener('pointerdown', (e) => { if (e.target.closest('button, #hearts') || cardOn()) return; audio(); e.preventDefault(); const q = stage.getBoundingClientRect(), i = hit(e.clientX - q.left, e.clientY - q.top); if (i >= 0 && grab(i)) { pid = e.pointerId; px = e.clientX; py = e.clientY; } });
window.addEventListener('pointermove', (e) => { if (e.pointerId !== pid || !g.hold) return; accX += e.clientX - px; accY += e.clientY - py; px = e.clientX; py = e.clientY; });
for (const n of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(n, (e) => { if (n === 'blur' || e.pointerId === pid) { pid = null; letgo(); } });
$('#leave').addEventListener('click', () => { audio(); leave(); }); $('#hearts').addEventListener('click', () => { audio(); pause(); }); window.addEventListener('contextmenu', (e) => e.preventDefault()); window.addEventListener('resize', layout);
function step(dt) {
  T += dt; if (frozen > 0) { frozen -= dt; return; }
  if (toastT > 0 && (toastT -= dt) <= 0) $('#toast').classList.remove('on');
  if (busy > 0) { busy -= dt; if (busy <= 0) { busy = 0; const a = after; after = null; if (a) a(); hud(); } }
  else if (started && !cardOn()) {
    if (g.hold) { const f = g.fish[g.hold.i], u = at(f.x0, f.y0 + f.dy).u, e = g.drag(accX / u, accY / perY(), dt); if (f.stuck > 0 && Math.abs(accX) > 1 && T - lastTick > 0.09) { SND.stretch(1 - f.stuck); lastTick = T; } if (f.trap === 'bell' && f.swing > 0.25 && T - lastTick > 0.16) { SND.tick(f.swing); buzz(4 + f.swing * 10 | 0); lastTick = T; } if (e) feed(e); }
    accX = accY = 0; feed(g.tick(dt));
  }
  // 阿婆的呼噜
  if (g.granny === 'sleep' && !cardOn() && g.phase === 'play') { if ((zT -= dt) <= 0) { SND.snore(snoreIn); if (!snoreIn) zzz.push({ t: 0, s: R() * 6 }); snoreIn = !snoreIn; zT = 0.95 + g.noise * 0.35; } }
  zzz.forEach((z) => { z.t += dt / 2.2; }); zzz = g.granny === 'sleep' ? zzz.filter((z) => z.t < 1) : [];
  const want = g.granny === 'stare' || slip ? 1 : g.granny === 'stir' ? (Math.sin(T * 38) > 0 ? 0.28 : 0.1) : 0; wake = lerp(wake, want, 1 - Math.exp(-(want === 1 ? 26 : 14) * dt));
  shake = shake < 0.01 ? 0 : shake * Math.exp(-6 * dt); flash *= Math.exp(-7 * dt); hurtT = Math.max(0, hurtT - dt); if (clamp1 && (clamp1.t -= dt) <= 0) clamp1 = null;
  if (slip) { slip.t += dt; if (!slip.hit && slip.t > 0.26) { slip.hit = true; shake = 1; burst(slip.x1, slip.y1, '#ffd75e', 10); SND.meow(); } if (slip.t > 0.9) slip = null; }
  for (const s of stars) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += W * 1.4 * dt; } stars = stars.filter((s) => s.t < s.d);
  for (const f of fly) { f.t -= dt; f.y += H * 0.5 * dt; f.r += dt * 2; } for (let i = fly.length - 1; i >= 0; i--) if (fly[i].t <= 0) fly.splice(i, 1);
  let tx = paw.x, ty = H * 0.955 + Math.sin(T * 2) * 4, k = 1 - Math.exp(-8 * dt); if (g.hold) { const p = pos(g.hold.i); tx = p.x; ty = p.y + p.u * 0.015; k = 1 - Math.exp(-42 * dt); } else if (clamp1 || slip) { tx = paw.x + Math.sin(T * 60) * 3; ty = Math.min(H * 0.8, paw.y + H * 0.35 * dt); k = 0.9; } paw.x = lerp(paw.x, tx, k); paw.y = lerp(paw.y, ty, k);
  $('#dusk div').style.transform = `scaleX(${g.left / C.LEVELS[g.level].time})`; const n = clamp(g.noise, 0, 1); $('#noise div').style.transform = `scaleX(${n})`; $('#noise').classList.toggle('hot', n > 0.62 || g.granny !== 'sleep');
}
let last = 0, manual = false; function loop(t) { const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; if (!manual) { step(dt); draw(); } requestAnimationFrame(loop); }
const API = window.__PLAYTEST__ = {
  ready: false, reset: () => fresh(), game: () => g, manual: (v) => { manual = v; }, setSeed: (n) => { seed = n; g = C.create(n); $('#card').classList.remove('on'); deal(); }, jump: (lv) => { g.level = lv - 1; g.deal(); deal(); }, step: (ms) => { for (let k = 0; k < ms / 10; k++) step(0.01); draw(); },
  snapshot: () => ({ level: g.level + 1, phase: g.phase, hearts: g.hearts, score: g.score, got: g.got, left: +g.left.toFixed(2), noise: +g.noise.toFixed(2), granny: g.granny, busy: +busy.toFixed(2), frizz: g.frizz, holding: !!g.hold, exitY: at(0.5, C.EXIT).y, perY: perY(), fish: g.fish.map((f, i) => { const p = pos(i); return { trap: f.trap, gone: f.gone, red: g.red(f), stuck: +f.stuck.toFixed(2), x: p.x, y: p.y, u: p.u }; }) }),
};
Promise.all([load('assets/fish.webp'), load('assets/trap.webp'), load('assets/bell.webp'), load('assets/racket.webp'), load('assets/slipper.webp'), load('assets/paw.webp'), load('assets/paw-frizz.webp')]).then((im) => {
  [ART.fish, ART.trap, ART.bell, ART.racket, ART.slipper, ART.paw, ART.frizz] = im.map(trim); ART.fishS = shade(ART.fish, 22, 0.6); ART.trapS = shade(ART.trap, 18, 0.5); ART.bellS = shade(ART.bell, 20, 0.5); ART.racketS = shade(ART.racket, 16, 0.4); ART.pawS = shade(ART.paw, 34, 0.6); ART.frizzS = shade(ART.frizz, 34, 0.5);
  deal(); API.ready = true; requestAnimationFrame(loop); menu('偷鱼干', '阿婆睡着了。按住鱼干先摸一下，底下可能有机关，摸清楚再往回拖。她一睁眼，马上松手。', [['从第一匾开偷', () => {}]]);
}).catch((e) => { $('#tip').textContent = e.message; console.error(e); });
})();
