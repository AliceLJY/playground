// 戳流沙包 · 画面、声音、输入。规则全在 core.js。
(() => {
'use strict';
const C = window.BunCore, $ = (s) => document.querySelector(s), Q = new URLSearchParams(location.search);
const stage = $('#stage'), under = $('#under'), glc = $('#gl'), fx = $('#fx'), u2 = under.getContext('2d'), f2 = fx.getContext('2d');
const gl = glc.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true });
let W = 1, H = 1, DPR = 1, seed = +(Q.get('seed') || (Date.now() % 1e6)), g = C.create(seed), T = 0, started = false, dirty = 0;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------- 素材：载入时裁掉透明边 ----------
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('素材没载入 ' + src)); i.src = src; });
function trim(img, square) {
  const c = document.createElement('canvas'), s = Math.min(1, 900 / Math.max(img.width, img.height));
  c.width = img.width * s | 0; c.height = img.height * s | 0;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let a = c.width, b = c.height, e = 0, f = 0;
  for (let j = 0; j < c.height; j += 2) for (let i = 0; i < c.width; i += 2) if (d[(j * c.width + i) * 4 + 3] > 60) { if (i < a) a = i; if (i > e) e = i; if (j < b) b = j; if (j > f) f = j; }
  const w = e - a + 2, h = f - b + 2, o = document.createElement('canvas');
  if (!square) { o.width = w; o.height = h; o.getContext('2d').drawImage(c, a, b, w, h, 0, 0, w, h); return o; }
  const k = 512 / (Math.max(w, h) * 1.06); o.width = o.height = 512;
  o.getContext('2d').drawImage(c, a, b, w, h, (512 - w * k) / 2, (512 - h * k) / 2, w * k, h * k); return o;
}

// ---------- 包子着色器：照片打底，坑、透光、裂纹现算 ----------
const VS = `attribute vec2 p;uniform vec2 uC,uRes,uSway;uniform float uS,uSq,uSwell;varying vec2 v;varying float vh;
void main(){v=p;vec2 q=p-.5;float h=1.-smoothstep(0.,.27,dot(q,q));vh=h;
q*=1.+uSwell;q.x*=1.+uSq;q.y*=1.-uSq;q+=uSway*(h*.8+.2*(1.-p.y));
vec2 s=(uC+q*uS)/uRes*2.-1.;gl_Position=vec4(s.x,-s.y,0.,1.);}`;
const FS = `precision highp float;varying vec2 v;varying float vh;uniform sampler2D uT;uniform vec3 uDent,uGlow;uniform vec2 uSway;uniform float uGA,uCrack,uFlip,uRot,uA,uSeed,uHot,uTint;
float hs(float x){return fract(sin(x*91.7+uSeed*13.1)*43758.5);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(hs(i),hs(i+1.),f);}
void main(){
vec2 d=v-uDent.xy;float r=length(d)+1e-4,z=uDent.z,s=.105+.055*z;vec2 dir=d/r;float D=exp(-r*r/(2.*s*s));
vec2 c=v+dir*z*.085*(r/s)*D-.5;float cr=cos(uRot),sr=sin(uRot);c=vec2(cr*c.x-sr*c.y,sr*c.x+cr*c.y);c.x*=uFlip;
vec4 t=texture2D(uT,c+.5);float a=t.a;vec3 col=a>.003?t.rgb/a:vec3(0.);
if(uTint>.5){float sat=col.r-col.b;float lum=dot(col,vec3(.35,.5,.15));col=mix(col,uGlow*(.35+lum*.95),smoothstep(.16,.42,sat));}
float rr=(r-2.05*s)/(.75*s),R=exp(-.5*rr*rr);
float dh=z*D*r/(s*s)-.30*z*R*rr/(.75*s);
float sh=-dh*dot(dir,vec2(-.6,-.72))*.062;sh+=dot(uSway,v-.5)*1.5*vh;
col*=1.+clamp(sh,-.55,.5);col*=1.-.30*z*D;
float gq=(r-.75*s)/(1.55*s);float ga=clamp(uGA*(.18*vh+exp(-gq*gq)),0.,.92);
col=mix(col,col*uGlow*1.12+uGlow*.06,ga);
if(uCrack>.001){float an=atan(d.y,d.x);float w=n1(an*3.2+7.)*.8+n1(r*38.)*.22;float l=abs(fract(an*1.43+w*.35)-.5);
float reach=s*(.8+2.1*uCrack);
float k=(1.-smoothstep(0.,.045+.05*uCrack,l))*(1.-smoothstep(reach*.55,reach,r))*smoothstep(.25*s,.6*s,r)*uCrack;
col=mix(col,uGlow*1.15,clamp(k,0.,1.));}
col+=uHot*.10*vec3(1.,.8,.4)*(1.-vh);
gl_FragColor=vec4(clamp(col,0.,1.)*a*uA,a*uA);}`;
let N = 0; const U = {}, tex = {};
function compile(t, s) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
function initGL() {
  const prog = gl.createProgram(); gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)); gl.useProgram(prog);
  const n = 18, v = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i / n, b = j / n, c = (i + 1) / n, d = (j + 1) / n; v.push(a, b, c, b, a, d, c, b, c, d, a, d); } N = v.length / 2;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  const l = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
  for (let i = 0; i < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i++) { const m = gl.getActiveUniform(prog, i).name; U[m] = gl.getUniformLocation(prog, m); }
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}
function mkTex(c) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
}

// ---------- 布局：SCENE 记蒸笼纸在场景图里的位置（中心与横竖半径，占图宽高的比例） ----------
let view = [], CX = 0, CY = 0, RX = 1, RY = 1;
const SCENE = { w: 9, h: 16, cx: 0.504, cy: 0.504, rx: 0.407, ry: 0.231 };
function layout() {
  W = stage.clientWidth; H = stage.clientHeight; DPR = Math.min(2, window.devicePixelRatio || 1);
  for (const c of [under, glc, fx]) { c.width = W * DPR; c.height = H * DPR; }
  u2.setTransform(DPR, 0, 0, DPR, 0, 0); f2.setTransform(DPR, 0, 0, DPR, 0, 0); gl.viewport(0, 0, glc.width, glc.height);
  const k = Math.max(W / SCENE.w, H / SCENE.h), iw = SCENE.w * k, ih = SCENE.h * k;
  CX = (W - iw) / 2 + SCENE.cx * iw; CY = (H - ih) / 2 + SCENE.cy * ih; RX = SCENE.rx * iw; RY = SCENE.ry * ih;
  const n = g.buns.length, ringN = n <= 5 ? n : n - 1, rr = n <= 4 ? 0.50 : n === 5 ? 0.60 : n <= 7 ? 0.64 : 0.67, size = RX * (n <= 4 ? 0.82 : n === 5 ? 0.72 : n <= 7 ? 0.64 : 0.57);
  const r = C.rng(seed + g.level * 31 + 5), off = r() * 0.6 - 0.3 - Math.PI / 2;
  view = g.buns.map((b, i) => {
    const mid = n > 5 && i === n - 1, old = view[i] && view[i].b === b ? view[i] : null;
    const at = { a0: off + i / ringN * Math.PI * 2, rr: mid ? 0 : rr, s: size * (0.97 + r() * 0.06), rot: (r() - 0.5) * 0.3, flip: r() < 0.5 ? -1 : 1, seed: r() };
    return Object.assign({ b, dep: 0, rel: 0, t: 9, dx: 0.5, pop: 0, gone: 0, x: 0, y: 0, dragged: false }, old, at);
  }); place();
}
function place() { for (const o of view) if (!o.dragged) { const a = o.a0 + g.angle; o.x = CX + Math.cos(a) * RX * o.rr; o.y = CY + Math.sin(a) * RY * o.rr; } }

// ---------- 声音（现合成） ----------
let ac = null, out = null, nbuf = null, mute = Q.has('mute');
function setMute(v) { mute = v; if (out) out.gain.value = v ? 0 : 0.8; }
function audio() {
  if (mute) return;
  if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = 0.8; const k = ac.createDynamicsCompressor(); out.connect(k); k.connect(ac.destination); }
  if (ac.state !== 'running') ac.resume();
}
function env(a, t, d, v) { a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + 0.01); a.gain.exponentialRampToValueAtTime(0.0008, t + d); }
function tone(f0, f1, d, v, type, at = 0) {
  if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), a = ac.createGain(); o.type = type || 'sine';
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); env(a, t, d, v); o.connect(a); a.connect(out); o.start(t); o.stop(t + d + 0.03);
}
function hiss(f, q, d, v, at = 0, f1) {
  if (!ac) return; if (!nbuf) { nbuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const x = nbuf.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; }
  const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), a = ac.createGain(); s.buffer = nbuf; s.loop = true; b.type = 'bandpass'; b.Q.value = q;
  b.frequency.setValueAtTime(f, t); if (f1) b.frequency.exponentialRampToValueAtTime(f1, t + d); env(a, t, d, v); s.connect(b); b.connect(a); a.connect(out); s.start(t); s.stop(t + d + 0.03);
}
const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* 不支持震动 */ } };
const SND = {
  down() { hiss(420, 1.2, 0.16, 0.22); tone(190, 120, 0.14, 0.16); },
  creak() { tone(620 + Math.random() * 260, 420, 0.05, 0.05, 'triangle'); },
  up(kind, d) {
    hiss(900, 0.8, 0.07, 0.10);
    if (kind === 'lava') {
      const a = C.sloshAt({ kind }, d);
      if (a > 0.02) for (let i = 0; i < 5; i++) { const v = a * 1.1 * Math.exp(-i * 0.5), at = i * 0.217 + 0.04; tone(105 - i * 4, 62, 0.26, Math.min(0.4, v), 'sine', at); hiss(330, 2.5, 0.2, Math.min(0.25, v * 0.6), at, 190); }
      buzz(a > 0.05 ? [26, 190, 20, 195, 14, 200, 9] : 10);
    } else if (kind === 'mantou') { tone(240, 330, 0.07, 0.2); buzz(12); }
    else if (kind === 'dousha') { hiss(210, 1.4, 0.35, 0.12, 0, 120); buzz(6); }
    else { tone(170, 150, 0.09, 0.2); tone(165, 140, 0.08, 0.09, 'sine', 0.15); buzz([14, 60, 8]); }
  },
  burst() { hiss(1500, 0.5, 0.2, 0.7, 0, 260); tone(150, 42, 0.4, 0.7); for (let i = 0; i < 9; i++) hiss(500 + Math.random() * 500, 3, 0.09, 0.16, 0.16 + Math.random() * 0.5); buzz([60, 40, 30, 30, 20, 30, 12]); },
  right() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.5, 0.15, 'triangle', i * 0.08)); hiss(240, 1.5, 1.2, 0.2, 0.1, 130); },
  wrong() { tone(260, 180, 0.22, 0.2, 'triangle'); tone(200, 130, 0.3, 0.18, 'triangle', 0.16); },
  sneak() { tone(520, 760, 0.16, 0.07, 'triangle'); tone(760, 600, 0.2, 0.06, 'triangle', 0.15); },
  hah() { hiss(3200, 0.7, 0.34, 0.5, 0, 1700); buzz([20, 20, 20]); },
  meow() { tone(620, 900, 0.14, 0.12, 'sawtooth'); tone(900, 480, 0.3, 0.10, 'sawtooth', 0.13); },
  rattle(v) { hiss(1900 + Math.random() * 900, 4, 0.05, 0.22 * v); tone(130, 90, 0.05, 0.2 * v); },
  jolt() { hiss(300, 0.7, 0.3, 0.6); tone(110, 50, 0.3, 0.5); buzz([50, 30, 40, 30, 25]); },
  pick() { hiss(2500, 1, 0.04, 0.2); tone(900, 700, 0.04, 0.08, 'triangle'); },
};

// ---------- 爆浆 ----------
let drops = [], splats = [], shake = 0, freeze = 0; const paw = { x: 0, y: 0, tx: 0, ty: 0, push: 0 };
const splat = (x, y, r, ink) => splats.push({ x, y, r, ink, seed: Math.random() * 1e5 | 0 });
function drawSplat(s) {
  const r = C.rng(s.seed), n = 11, P = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, m = s.r * (0.8 + r() * 0.38); P.push([s.x + Math.cos(a) * m, s.y + Math.sin(a) * m * 0.9]); }
  const gr = u2.createRadialGradient(s.x - s.r * 0.3, s.y - s.r * 0.35, s.r * 0.1, s.x, s.y, s.r * 1.2); const k = s.ink || ['#ffd257', '#f7a51c', '#d97c08']; gr.addColorStop(0, k[0]); gr.addColorStop(0.55, k[1]); gr.addColorStop(1, k[2]);
  const path = (dx, dy) => { u2.beginPath(); for (let i = 0; i <= n; i++) { const p = P[i % n], o = P[(i + 1) % n], mx = (p[0] + o[0]) / 2 + dx, my = (p[1] + o[1]) / 2 + dy; if (i === 0) u2.moveTo(mx, my); else u2.quadraticCurveTo(p[0] + dx, p[1] + dy, mx, my); } u2.closePath(); u2.fill(); };
  u2.fillStyle = 'rgba(80,36,4,.32)'; path(s.r * 0.10, s.r * 0.16); u2.fillStyle = gr; path(0, 0);
  u2.fillStyle = 'rgba(255,243,196,.7)'; u2.beginPath(); u2.ellipse(s.x - s.r * 0.35, s.y - s.r * 0.4, s.r * 0.24, s.r * 0.11, -0.6, 0, Math.PI * 2); u2.fill();
}
const INK = { charsiu: ['#cf8a45', '#94501f', '#5e2d10'], dousha: ['#8a4a50', '#5c2830', '#40181f'], soup: ['#f3e2c2', '#dcbf90', '#c09a64'] };
function burst(i) {
  const o = view[i], ink = INK[o.b.kind]; o.pop = 0.0001; shake = 1; freeze = 0.09; if (!ink) dirty = Math.min(1, dirty + 0.6); SND.burst(); const R = Math.random;
  for (let k = 0; k < 34; k++) { const a = R() * 6.283, v = W * (0.35 + R() * 1.05); drops.push({ ink, x: o.x, y: o.y - o.s * 0.15, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, z: o.s * 0.2, vz: W * (0.5 + R() * 1.1), r: W * (0.007 + R() ** 2 * 0.030) }); } drops.forEach((d) => { d.x += d.vx * 0.05; d.y += d.vy * 0.05; d.z += d.vz * 0.05; });
  for (let k = 0; k < 5; k++) { const a = R() * 6.283; splat(o.x + Math.cos(a) * o.s * 0.45, o.y + Math.sin(a) * o.s * 0.42 + o.s * 0.1, o.s * (0.1 + R() * 0.14), ink); }
}

// ---------- 画面 ----------
const ART = {};
const blank = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function pawArt() {
  const p = ART.paw, w = p.width, h = p.height, c = blank(w, h), x = c.getContext('2d'); x.drawImage(p, 0, 0);
  if (dirty > 0) { // 戳爆过，爪子就一直黄着：先算沾到哪（底边往下淌），正片叠底留住毛，再加一层湿亮
    const m = blank(w, h), q = m.getContext('2d'), r = C.rng(77), line = w * (0.42 + dirty * 0.28); q.fillStyle = '#ffb21c'; q.fillRect(0, 0, w, line);
    for (let i = 0; i < 9; i++) { const dx = (i + 0.5) / 9 * w, len = w * (0.05 + r() * 0.34), dw = w * (0.05 + r() * 0.035); q.beginPath(); q.ellipse(dx, line, dw, len, 0, 0, Math.PI * 2); q.fill(); }
    q.globalCompositeOperation = 'destination-in'; q.drawImage(p, 0, 0);
    x.globalCompositeOperation = 'multiply'; x.drawImage(m, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.42; x.drawImage(m, 0, 0); x.globalAlpha = 1;
    for (let i = 0; i < 12; i++) { const hx = w * (0.14 + (i % 4) * 0.19 + r() * 0.1), hy = line * (0.12 + (i / 12) * 0.8 + r() * 0.08), gr = x.createRadialGradient(hx, hy, 0, hx, hy, w * 0.05); gr.addColorStop(0, 'rgba(255,240,180,.34)'); gr.addColorStop(1, 'rgba(255,246,205,0)'); x.fillStyle = gr; x.fillRect(hx - w * 0.1, hy - w * 0.1, w * 0.2, w * 0.2); }
  }
  ART.pawNow = c; ART.pawDirty = dirty;
  if (!ART.shade) { const pad = 40, bake = (img) => { const s = blank(img.width + pad * 2, img.height + pad), y = s.getContext('2d'); y.shadowColor = 'rgba(34,14,4,.62)'; y.shadowBlur = 34; y.shadowOffsetX = 5000; y.drawImage(img, pad - 5000, pad); return s; }; ART.shade = bake(p); ART.catShade = bake(ART.cat); ART.pad = pad; }
}
// 三花：从上沿伸下来；被拍就缩回去，得手就把包子拖走
const cat = { x: 0, y: -999, loot: null, on: false };
function drawCat() {
  if (cat.y < -H * 0.04) return;
  const p = ART.cat, pw = W * 0.20, sc = pw / p.width, ph = p.height * sc, cut = 0.45, rest = Math.max(ph * (1 - cut), cat.y + H * 0.06 - ph * cut);
  f2.save(); f2.translate(cat.x, cat.y); f2.rotate(Math.PI + clamp((cat.x - W / 2) / W, -0.5, 0.5) * -0.35);
  f2.globalAlpha = 0.8; f2.drawImage(ART.catShade, -pw / 2 - ART.pad * sc - 6, -ART.pad * sc - 8, ART.catShade.width * sc, ART.catShade.height * sc * (ph * cut + rest) / ph); f2.globalAlpha = 1;
  f2.drawImage(p, 0, p.height * cut, p.width, p.height * (1 - cut), -pw / 2, ph * cut - 0.5, pw, rest); f2.drawImage(p, 0, 0, p.width, p.height * cut, -pw / 2, 0, pw, ph * cut); f2.restore();
}
function stepCat(dt) {
  if (g.thief) {
    const o = view[g.thief.i], t = g.thief.t, k = t * t * (3 - 2 * t); if (!cat.on) { cat.on = true; cat.x = o.x; SND.sneak(); }
    cat.loot = null; cat.x = lerp(cat.x, o.x, 1 - Math.exp(-10 * dt)); cat.y = lerp(-H * 0.03, o.y + o.s * 0.02, k) + Math.sin(T * 9) * 2; return;
  }
  cat.on = false; if (cat.y > -H * 0.3) cat.y -= H * (cat.loot ? 0.9 : 2.2) * dt;
  if (cat.loot) { const o = cat.loot; o.x = cat.x; o.y = cat.y - o.s * 0.02; if (cat.y < -H * 0.25) { o.dragged = false; cat.loot = null; } }
}
const onCat = (x, y) => !!g.thief && y < cat.y + 26 && Math.abs(x - cat.x) < W * 0.13;
function drawBun(o, i) {
  if ((o.gone >= 1 && !o.dragged) || o.y < -o.s) return;
  const b = o.b, K = C.KINDS[b.kind], L = C.LEVELS[g.level], on = !!g.press && g.press.i === i, rg = on ? { skin: 0, fill: 0, dent: o.dep } : C.ring(b, o.rel, o.t);
  const popped = o.pop > 0, punch = popped ? 0.30 * Math.exp(-7 * o.pop) * Math.cos(16 * o.pop) : 0, strain = on ? C.strainAt(b, o.dep) : 0;
  const dent = popped ? 0 : Math.max(rg.dent, b.scar * 0.9), glow = popped ? 0 : C.glowAt(b, on ? o.dep : Math.max(0, rg.dent), L.skin), side = o.seed > 0.5 ? 1 : -1, c = K.glow || [1, 1, 1];
  gl.bindTexture(gl.TEXTURE_2D, popped ? tex.burst : tex.bun);
  gl.uniform2f(U.uC, o.x, o.y - (o.dragged ? 0 : o.gone * o.s * 1.2)); gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uS, o.s * (popped ? 1.26 : 1) * (1 + o.gone * 0.2));
  const bp = g.bump(), jig = bp.on ? Math.sin(T * 17 + o.seed * 40) * bp.on * 0.07 : 0; gl.uniform2f(U.uSway, rg.fill * 0.24 * side + jig, -rg.fill * 0.07 + jig * 0.4); gl.uniform1f(U.uSq, on ? o.dep * 0.075 + strain * Math.sin(T * 70) * 0.006 : -rg.skin * 0.13 + rg.fill * 0.05);
  gl.uniform1f(U.uSwell, punch + strain * 0.04); gl.uniform1f(U.uRot, popped ? 0 : o.rot); gl.uniform1f(U.uFlip, popped ? 1 : o.flip);
  gl.uniform3f(U.uDent, o.dx, 0.47, dent); const hx = popped && INK[b.kind] ? INK[b.kind][1] : null, cc = hx ? [1, 3, 5].map((q) => parseInt(hx.slice(q, q + 2), 16) / 255 * 1.25) : c; gl.uniform3f(U.uGlow, cc[0], cc[1], cc[2]); gl.uniform1f(U.uGA, glow); gl.uniform1f(U.uCrack, strain); gl.uniform1f(U.uSeed, o.seed);
  gl.uniform1f(U.uA, o.dragged ? 1 : 1 - o.gone); gl.uniform1f(U.uTint, popped && K.glow && b.kind !== 'lava' && b.kind !== 'naihuang' ? 1 : 0); gl.uniform1f(U.uHot, g.last === i && !popped ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, N);
}
function shadowUnder(o, i) {
  if (o.gone > 0.6 || o.dragged) return; const s = o.s, x = o.x + s * 0.06, y = o.y + s * 0.10, r = s * 0.56, gr = u2.createRadialGradient(x, y, r * 0.5, x, y, r);
  gr.addColorStop(0, `rgba(58,30,12,${0.5 * (1 - o.gone)})`); gr.addColorStop(1, 'rgba(58,30,12,0)'); u2.fillStyle = gr; u2.fillRect(x - r, y - r, r * 2, r * 2);
  if (g.last === i && g.phase === 'play' && !o.b.popped) { u2.strokeStyle = 'rgba(255,194,74,.85)'; u2.lineWidth = 2.5; u2.beginPath(); u2.ellipse(o.x, o.y, s * 0.54, s * 0.48, 0, 0, Math.PI * 2); u2.stroke(); }
}
const steam = Array.from({ length: 9 }, (_, i) => ({ x: Math.random(), t: i / 9, s: 0.6 + Math.random() * 0.7 }));
function draw() {
  const ox = Math.sin(T * 91) * shake * 7, oy = Math.cos(T * 77) * shake * 6; under.style.transform = glc.style.transform = `translate(${ox}px,${oy}px)`; $('#bg').style.transform = `translate(${ox}px,${oy}px) scale(1.02)`;
  u2.clearRect(0, 0, W, H); view.forEach(shadowUnder); splats.forEach(drawSplat);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); view.map((o, i) => [o, i]).sort((a, b) => a[0].y - b[0].y).forEach(([o, i]) => drawBun(o, i));
  f2.clearRect(0, 0, W, H); const heat = g.left / C.LEVELS[g.level].time;
  for (const s of steam) {
    const t = (s.t + T * 0.09 * s.s) % 1, x = CX + (s.x - 0.5) * W * 0.8 + Math.sin(T * 0.7 + s.x * 20) * 16, y = CY + H * 0.1 - t * H * 0.5, r = W * (0.10 + t * 0.22), a = 0.17 * heat * Math.sin(Math.PI * t);
    const gr = f2.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,250,240,${a})`); gr.addColorStop(1, 'rgba(255,250,240,0)'); f2.fillStyle = gr; f2.fillRect(x - r, y - r, r * 2, r * 2);
  }
  if (ART.pawDirty !== dirty) pawArt();
  const p = ART.pawNow, pw = W * 0.235 * (1 + (1 - paw.push) * 0.05), ph = pw * p.height / p.width, cut = 0.45, rest = Math.max(ph * (1 - cut), H * 1.06 - paw.y - ph * cut);
  f2.save(); f2.translate(paw.x, paw.y); f2.rotate(clamp((W / 2 - paw.x) / W, -0.5, 0.5) * -0.5);
  const sc = pw / p.width, far = lerp(1, 0.28, paw.push); f2.globalAlpha = lerp(0.7, 1, paw.push); f2.drawImage(ART.shade, -pw / 2 - ART.pad * sc + 12 * far, -ART.pad * sc + 15 * far, ART.shade.width * sc, ART.shade.height * sc * (ph * cut + rest) / ph); f2.globalAlpha = 1;
  f2.drawImage(p, 0, p.height * cut, p.width, p.height * (1 - cut), -pw / 2, ph * cut - 0.5, pw, rest); f2.drawImage(p, 0, 0, p.width, p.height * cut, -pw / 2, 0, pw, ph * cut); f2.restore();
  drawCat();
  for (const d of drops) {
    const vy = d.vy - d.vz, sp = Math.min(1.5, Math.hypot(d.vx, vy) / W * 0.75), r = d.r; f2.save(); f2.translate(d.x, d.y - d.z); f2.rotate(Math.atan2(vy, d.vx));
    const gr = f2.createLinearGradient(0, -r, 0, r); const k = d.ink || ['#ffdc6a', '#fbb02a', '#e8900f']; gr.addColorStop(0, k[0]); gr.addColorStop(0.5, k[1]); gr.addColorStop(1, k[2]); f2.fillStyle = gr;
    f2.beginPath(); f2.moveTo(-r * (1 + sp * 2.2), 0); f2.quadraticCurveTo(-r * 0.4, -r, r * 0.25, -r * 0.92); f2.arc(r * 0.25, 0, r * 0.92, -Math.PI / 2, Math.PI / 2); f2.quadraticCurveTo(-r * 0.4, r, -r * (1 + sp * 2.2), 0); f2.fill(); f2.restore();
  }
}

// ---------- 流程 ----------
let busy = 0, after = null, toastT = 0, creakT = 0, rattleT = 0, shown = 0, conts = 0;
const SHORT = { lava: '流沙', charsiu: '叉烧', dousha: '豆沙', naihuang: '奶黄', soup: '灌汤', mantou: '馒头' };
const cardOn = () => $('#card').classList.contains('on');
const toast = (s, d) => { const e = $('#toast'); e.textContent = s; e.classList.add('on'); toastT = d; };
const wait = (s, fn) => { busy = s; after = fn; };
function hud() {
  const L = C.LEVELS[g.level]; $('#order').innerHTML = '要 ' + Object.keys(L.want).map((k) => `<span class="${g.need[k] ? '' : 'ok'}">${SHORT[k]} <b>${g.need[k] || '好了'}</b></span>`).join('');
  $('#hearts').innerHTML = `<u>第 ${g.level + 1} 笼 ▾</u>` + Array.from({ length: C.HEARTS }, (_, i) => `<i class="${i < g.hearts ? '' : 'off'}"></i>`).join('');
  const b = g.buns[g.last]; $('#pick').disabled = !(g.phase === 'play' && !g.press && b && !b.gone && !b.popped && !busy);
}
function deal() { cat.y = -999; cat.on = false; cat.loot = null; view = []; splats = []; drops = []; layout(); started = false; $('#tip').textContent = C.LEVELS[g.level].tip; paw.x = W * 0.5; paw.y = H * 1.1; hud(); if (g.level > 2 && g.level !== shown) { shown = g.level; toast(C.LEVELS[g.level].tip, 2.6); } }
function card(h, p, btns) {
  const c = $('#card'), box = c.querySelector('.btns'); c.querySelector('h1').textContent = h; c.querySelector('p').textContent = p; box.textContent = '';
  btns.forEach(([label, fn], i) => { const k = document.createElement('button'); k.textContent = label; if (i) k.className = 'second'; k.onclick = () => { audio(); c.classList.remove('on'); fn(); }; box.appendChild(k); }); c.classList.add('on');
}
function fresh(from = 0) { seed = (seed * 16807 + 11) % 2147483647; g = C.create(seed, from); if (!from) conts = 0; shown = 0; dirty = 0; deal(); }
// 十笼随便选：过了的记在本机，读写失败也照玩
const KEY = 'bun-poke-cleared'; let cleared = new Set(), jumped = false;
try { cleared = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) { /* 隐私窗口读不到 */ }
function markClear(lv) { cleared.add(lv); try { localStorage.setItem(KEY, JSON.stringify([...cleared])); } catch (e) { /* 存不了就算了 */ } }
function grid() {
  const d = document.createElement('section'); d.className = 'grid';
  C.LEVELS.forEach((L, i) => { const k = document.createElement('button'); k.innerHTML = `<b>${i + 1}</b>${L.name}`; k.className = (cleared.has(i) ? 'done' : '') + (i === g.level && started ? ' now' : ''); k.setAttribute('aria-label', `第 ${i + 1} 笼 ${L.name}${cleared.has(i) ? '，已过' : ''}`); k.onclick = () => { audio(); $('#card').classList.remove('on'); fresh(i); jumped = i > 0; }; d.appendChild(k); }); return d;
}
function menu(h, p, btns) {
  card(h, p, btns); const box = $('#card .btns'), k = document.createElement('button'); box.appendChild(grid());
  k.className = 'sound'; k.textContent = mute ? '声音：关' : '声音：开'; k.onclick = () => { setMute(!mute); audio(); k.textContent = mute ? '声音：关' : '声音：开'; }; box.appendChild(k);
}
function pause() { if (busy || cardOn() || g.phase !== 'play') return; release(); menu('换一笼', '十笼都开着，想玩哪笼点哪笼。亮边的是过了的。', [['接着玩', () => {}]]); }
function settle() {
  const tail = [g.burstCount && `戳爆 ${g.burstCount} 只`, g.stolenCount && `三花顺走 ${g.stolenCount} 只`].filter(Boolean).join('，');
  if (g.phase === 'won' || g.phase === 'next') markClear(g.level);
  if (g.phase === 'won') { const rest = C.LEVELS.length - cleared.size; return menu(rest ? '压轴拿下了' : '十笼全过', `${g.score} 分${tail ? '，' + tail : ''}。${rest ? `还有 ${rest} 笼没过。` : conts || jumped ? '' : '一口气打完的！'}`, [['从第一笼再来', () => { jumped = false; fresh(); }]]); }
  if (g.phase === 'over') { const at = g.level; return menu(g.burstCount >= 2 ? '爪子都黄了' : '客人走了', `倒在第 ${at + 1} 笼${tail ? '，' + tail : ''}。再来，或者换一笼：`, [[at ? `接着第 ${at + 1} 笼` : '再来一次', () => { const n = conts + 1; fresh(at); conts = n; }]]); }
  g.next(); deal();
}
function onEvent(e) {
  if (!e) return;
  if (e.type === 'burst') { burst(e.i); toast(e.needed ? `爆了！要的就是这只${C.KINDS[e.kind].name}` : `${C.KINDS[e.kind].name}给你戳穿了`, 1.9); if (g.phase !== 'play') wait(2.2, settle); }
  if (e.type === 'jolt') { shake = 0.8; SND.jolt(); }
  if (e.type === 'stolen') { const o = view[e.i]; o.dragged = true; o.gone = 0.0001; cat.loot = o; SND.meow(); toast(`三花叼走一只${SHORT[e.kind]}${e.bad ? '，不够上菜了' : ''}`, 1.8); if (g.phase !== 'play') wait(2, settle); }
  if (e.type === 'cold') { SND.wrong(); toast('凉了，流沙都不流了', 1.8); wait(1.9, settle); }
  hud();
}
function choose() {
  const i = g.last, r = g.pick(i); if (!r) return; SND.pick(); view[i].gone = 0.0001;
  if (r.type === 'wrong') { SND.wrong(); toast(C.KINDS[r.kind].say, 1.7); if (g.phase !== 'play') wait(1.8, settle); }
  else if (!r.done || r.kind !== 'lava') { SND.right(); toast(`${SHORT[r.kind]}！+${r.pts}`, 1.1); if (r.done) wait(1.3, settle); }
  else { const R = $('#reveal'); R.querySelector('p').innerHTML = `流沙！<small>+${r.pts}${r.treat ? '，老板送你一次机会' : ''}</small>`; wait(0.28, () => { SND.right(); R.classList.add('on'); wait(g.level ? 1.5 : 2.3, () => { R.classList.remove('on'); settle(); }); }); }
  hud();
}
function hit(x, y) { let b = -1, m = 1e9; view.forEach((o, i) => { if (o.b.gone || o.b.popped) return; const d = Math.hypot(x - o.x, y - o.y); if (d < o.s * 0.62 && d < m) { m = d; b = i; } }); return b; }
function press(i, px) { if (busy || cardOn() || !g.down(i)) return false; started = true; const o = view[i]; o.dx = clamp(0.5 + ((px == null ? o.x : px) - o.x) / o.s * 0.5, 0.36, 0.64); o.dep = 0; SND.down(); hud(); return true; }
function release() { const r = g.up(); if (!r) return; const o = view[r.i]; o.rel = r.depth; o.t = 0; SND.up(r.kind, r.depth); hud(); }
stage.addEventListener('pointerdown', (e) => { if (e.target.closest('button, #hearts') || cardOn()) return; audio(); e.preventDefault(); const q = stage.getBoundingClientRect(), x = e.clientX - q.left, y = e.clientY - q.top; if (onCat(x, y) && g.shoo()) { SND.hah(); toast('哈——！', 0.7); return; } const i = hit(x, y); if (i >= 0) press(i, x); });
for (const n of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(n, release);
$('#hearts').addEventListener('click', () => { audio(); pause(); }); $('#pick').addEventListener('click', () => { audio(); if (!busy) choose(); }); window.addEventListener('contextmenu', (e) => e.preventDefault()); window.addEventListener('resize', layout);
function step(dt) {
  T += dt; if (freeze > 0) { freeze -= dt; return; }
  if (busy > 0) { busy -= dt; if (busy <= 0) { busy = 0; const a = after; after = null; if (a) a(); hud(); } } else if (started && !cardOn()) onEvent(g.tick(dt));
  if (toastT > 0 && (toastT -= dt) <= 0) $('#toast').classList.remove('on');
  creakT -= dt; place(); stepCat(dt);
  { const bp = g.bump(); if (bp.warn && g.phase === 'play') { shake = Math.max(shake, bp.warn * 0.22); if ((rattleT -= dt) <= 0) { SND.rattle(0.4 + bp.warn * 0.6); rattleT = 0.085; } } }
  view.forEach((o, i) => {
    if (g.press && g.press.i === i) { o.dep = g.press.depth; const s = C.strainAt(o.b, o.dep); if (s > 0.05 && creakT <= 0) { SND.creak(); buzz(7); creakT = 0.11 - 0.06 * s; } } else o.t += dt;
    if (o.pop > 0) o.pop += dt; if (o.gone > 0 && o.gone < 1) o.gone = Math.min(1, o.gone + dt * 4);
  });
  shake = shake < 0.01 ? 0 : shake * Math.exp(-6 * dt);
  for (const d of drops) { d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.vz -= W * 5.2 * dt; if (d.z < 0) { d.dead = true; if (Math.hypot((d.x - CX) / (RX * 1.05), (d.y - CY) / (RY * 1.05)) < 1) splat(d.x, d.y, d.r * 1.7, d.ink); } }
  drops = drops.filter((d) => !d.dead);
  const on = g.press && view[g.press.i], o = on || (g.last >= 0 && view[g.last]);
  if (on) { paw.tx = o.x + (o.dx - 0.5) * o.s; paw.ty = o.y + o.s * (0.03 - o.dep * 0.05); } else { paw.tx = o ? o.x : W * 0.5; paw.ty = CY + RY * 1.08 + Math.sin(T * 2) * 4; }
  paw.push = lerp(paw.push, on ? 1 : 0, 1 - Math.exp(-(on ? 30 : 12) * dt)); const k = 1 - Math.exp(-(on ? 38 : 9) * dt); paw.x = lerp(paw.x, paw.tx, k); paw.y = lerp(paw.y, paw.ty, k);
  $('#heat div').style.transform = `scaleX(${g.left / C.LEVELS[g.level].time})`;
}
let last = 0, manual = false;
function loop(t) { const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; if (!manual) { step(dt); draw(); } requestAnimationFrame(loop); }
const API = window.__PLAYTEST__ = {
  ready: false, reset: () => fresh(), game: () => g, cat, press, release, choose, manual: (v) => { manual = v; },
  snapshot: () => ({ level: g.level + 1, phase: g.phase, hearts: g.hearts, score: g.score, left: +g.left.toFixed(2), busy: +busy.toFixed(2), bursts: g.burstCount, splats: splats.length, buns: g.buns.map((b, i) => ({ kind: b.kind, burst: +b.burst.toFixed(3), popped: b.popped, gone: b.gone, pokes: b.pokes, x: view[i].x, y: view[i].y, s: view[i].s })) }),
  setSeed: (n) => { seed = n; g = C.create(n); dirty = 0; $('#card').classList.remove('on'); deal(); }, jump: (lv) => { g.level = lv - 1; g.deal(); deal(); },
  step: (ms) => { for (let k = 0; k < ms / 10; k++) step(0.01); draw(); },
};
Promise.all([load('assets/bun.webp'), load('assets/burst.webp'), load('assets/paw.webp'), load('assets/paw-sanhua.webp'), load('assets/scene.webp')]).then(([a, b, c, d]) => {
  if (!gl) throw new Error('这个浏览器没有 WebGL'); initGL(); tex.bun = mkTex(trim(a, true)); tex.burst = mkTex(trim(b, true)); ART.paw = trim(c, false); ART.cat = trim(d, false); pawArt(); deal(); API.ready = true; requestAnimationFrame(loop);
  menu('戳流沙包', '一笼包子长得一样，里面藏着流沙包。按住戳深一点，松手看它怎么晃。别戳爆。', [['从第一笼开戳', () => {}]]);
}).catch((e) => { $('#tip').textContent = e.message; console.error(e); });
})();
