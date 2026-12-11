// 十三行江岸：渲染、三种视角（俯瞰 / 第一人称步行 / 跟随）、界面与验收钩子。
import * as THREE from 'three';
import * as C from './core.js';
import { buildWorld } from './world.js';
import { createPeople } from './people.js';
import { createAudio } from './audio.js';
import * as G from './gfx.js';

const Q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const canvas = $('scene');
const coarse = matchMedia('(pointer:coarse)').matches;
const renderer = G.createRenderer(canvas, coarse);

const scene = new THREE.Scene();
const FOG = new THREE.Color('#e0d5ba');
const HAZE = 0.0015;   // 薄雾：指数平方，两三百米外开始发淡，对岸半隐
scene.fog = new THREE.FogExp2(FOG, HAZE);
const camera = new THREE.PerspectiveCamera(55, 1, 0.25, 5000);
camera.rotation.order = 'YXZ';

const SUN = new THREE.Vector3(-0.72, 0.37, 0.59).normalize();   // 日光方向，随天色转：黄昏压到西边低处，入夜换成东南的月光
const hemi = new THREE.HemisphereLight('#c6d5ea', '#c4a878', 1.75); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffdcab', 4.5);
sun.position.copy(SUN).multiplyScalar(300).add(new THREE.Vector3(0, 0, -40)); sun.target.position.set(0, 0, -40);
sun.castShadow = true; sun.shadow.mapSize.set(coarse ? 2048 : 4096, coarse ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -215, right: 215, top: 130, bottom: -130, near: 10, far: 700 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.25;
sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true;   // 阴影一帧只算一次（倒影那一遍沿用），手机上只在开场算一次
scene.add(sun, sun.target);

// 天穹
const sky = G.makeSky(SUN, FOG);
scene.add(sky);
const post = G.createPost(renderer, { ao: !coarse, levels: coarse ? 3 : 5, off: Q.has('nopost') });

// 江水
const water = G.makeWater(SUN, FOG, C.WATER_Y, HAZE); scene.add(water.mesh);

// ---- 模拟与场景 ----
const sim = C.createSim(Number(Q.get('seed')) || 1805, Number(Q.get('crowd')) || (coarse ? 0.25 : 1));
const skip = sec => { for (let t = 0; t < sec; t += 0.1) C.stepSim(sim, 0.1); };
if (Q.get('t')) skip(Number(Q.get('t')));
const world = buildWorld(scene, sim, { plainFlags: Q.get('flags') === 'plain', shadows: !coarse });
const people = createPeople(scene, sim, { shadows: !coarse, lite: coarse });
const audio = createAudio();
renderer.shadowMap.needsUpdate = true;

// 馆名标签（俯瞰时显示）
const labels = [...C.FACTORIES.map(f => ({ cn: f.cn, x: f.cx, y: f.storeys * 4.7 + 6, z: C.FRONT })), ...C.LANES.map(l => ({ cn: l.cn, x: l.cx, y: 3, z: C.FRONT + 4, lane: true }))];
for (const l of labels) { l.el = document.createElement('div'); l.el.textContent = l.cn; if (l.lane) l.el.className = 'lane'; $('labels').appendChild(l.el); }

// ---- 天色：午后 / 黄昏 / 入夜 ----
// 光的量按「画进中间画布、再做色调映射」来定：日光比天光强四倍上下，亮处可以超过 1。sd 是光的方向，ex 曝光，bl 泛光，lo/hi 暗部与亮部的偏色
const TOD = {
  day: { cn: '午后', hs: '#c6d5ea', hg: '#c4a878', hi: 1.75, sc: '#ffdcab', si: 4.5, sd: [-0.72, 0.37, 0.59], fog: '#e0d5ba', zen: '#4f82b8', deep: '#6a6c4c', wsky: '#cdd6d2', glow: 0, ex: 1.36, bl: 0.55, lo: [0.95, 0.99, 1.06], hi2: [1.05, 1.0, 0.93], star: 0, cs: 0.3 },
  dusk: { cn: '黄昏', hs: '#9aa6d6', hg: '#7a6452', hi: 1.1, sc: '#ffa25c', si: 3.6, sd: [-0.82, 0.2, 0.44], fog: '#e6b88e', zen: '#3f5c94', deep: '#56584f', wsky: '#e8c6a2', glow: 0.7, ex: 1.5, bl: 0.8, lo: [0.92, 0.96, 1.1], hi2: [1.06, 1.0, 0.91], star: 0, cs: 0.22 },
  night: { cn: '入夜', hs: '#4a5f9a', hg: '#1a1b24', hi: 0.72, sc: '#9db4e6', si: 0.8, sd: [-0.45, 0.55, 0.7], fog: '#131a2e', zen: '#050916', deep: '#0b121c', wsky: '#26344e', glow: 1, ex: 1.7, bl: 1.1, lo: [0.9, 0.96, 1.12], hi2: [1.08, 1.0, 0.9], star: 1, cs: 0 },
};
const todNow = { key: 'day', cs: 0.3, hi: 1.75, si: 4.5, glow: 0, ex: 1.36, bl: 0.5, star: 0, lo: [0.95, 0.99, 1.06], hi2: [1.05, 1.0, 0.93], zen: new THREE.Color('#4f82b8'), deep: new THREE.Color('#5d6f52'), wsky: new THREE.Color('#cdd6d2') };
const _tc = new THREE.Color(), _sd = new THREE.Vector3();
function setTod(key) { todNow.key = key; $('tod').textContent = TOD[key].cn; $('tod').classList.toggle('on', key !== 'day'); }
function updateTod(dt, snap) {
  const P = TOD[todNow.key], k = snap ? 1 : 1 - Math.exp(-dt * 1.6);
  hemi.color.lerp(_tc.set(P.hs), k); hemi.groundColor.lerp(_tc.set(P.hg), k); sun.color.lerp(_tc.set(P.sc), k);
  todNow.hi += (P.hi - todNow.hi) * k; todNow.si += (P.si - todNow.si) * k; todNow.glow += (P.glow - todNow.glow) * k;
  hemi.intensity = todNow.hi; sun.intensity = todNow.si;
  todNow.ex += (P.ex - todNow.ex) * k; todNow.bl += (P.bl - todNow.bl) * k; todNow.star += (P.star - todNow.star) * k; todNow.cs += (P.cs - todNow.cs) * k; G.cloudU.k.value = todNow.cs;
  _sd.set(P.sd[0], P.sd[1], P.sd[2]).normalize();
  if (SUN.distanceToSquared(_sd) > 1e-7) { SUN.lerp(_sd, k).normalize(); sun.position.copy(SUN).multiplyScalar(300).add(sun.target.position); sun.shadow.needsUpdate = true; }   // 光转了方向，影子要重算（手机上平时只算一次）
  for (let i = 0; i < 3; i++) { todNow.lo[i] += (P.lo[i] - todNow.lo[i]) * k; todNow.hi2[i] += (P.hi2[i] - todNow.hi2[i]) * k; }
  post.P.exposure = todNow.ex; post.P.bloomK = todNow.bl; post.P.low.fromArray(todNow.lo); post.P.high.fromArray(todNow.hi2); renderer.toneMappingExposure = todNow.ex * 0.6;
  FOG.lerp(_tc.set(P.fog), k); todNow.zen.lerp(_tc.set(P.zen), k); todNow.deep.lerp(_tc.set(P.deep), k); todNow.wsky.lerp(_tc.set(P.wsky), k);
  scene.fog.color.copy(FOG);   // Fog 构造时拷了一份颜色，要单独跟着改
  sky.setColors(FOG, todNow.zen, sun.color, todNow.star); water.setColors(todNow.deep, todNow.wsky, FOG, todNow.zen, sun.color, todNow.si); world.setGlow(todNow.glow); world.setSky(FOG); lampK = todNow.glow; G.rimColor.value.copy(hemi.color).multiplyScalar(todNow.hi * 0.42);
  document.body.style.background = '#' + FOG.getHexString();
}

// 入夜的真灯：只给离镜头最近的几只灯笼各配一盏点光（数目固定，不会重编着色器），墙、摊档和人身上才有暖光；远处的灯只靠泛光和地上的光圈
let lampK = 0;
const lamps = Array.from({ length: coarse ? 3 : 6 }, () => { const l = new THREE.PointLight('#ff9d55', 0, 15, 1.6); scene.add(l); return l; });
function updateLamps() {
  if (lampK < 0.02) { for (const l of lamps) l.intensity = 0; return; }
  const L = world.lanterns, c = camera.position;
  for (const q of L) q.d = (q.x - c.x) ** 2 + (q.z - c.z) ** 2 + (q.y - c.y) ** 2;
  L.sort((a, b) => a.d - b.d);
  lamps.forEach((l, i) => { const q = L[i]; if (!q) { l.intensity = 0; return; } l.position.set(q.x, q.y - 0.15, q.z); l.intensity = 11 * lampK * Math.min(1, 900 / (q.d + 1)); });
}

// ---- 视角 ----
const S = {
  mode: 'top', follow: null, speed: Number(Q.get('speed')) || 1, started: false,
  top: { az: 0.42, pol: 1.08, dist: 250, tx: 4, tz: -22, idle: 99 },
  walk: { x: 27, z: -7, yaw: 0.55, pitch: 0.04, bob: 0, v: 0 },
  fol: { yaw: 0, pitch: 0.24, dist: 4, h: 0, pos: new THREE.Vector3(), init: false },
};
const FOLLOW_DIST = { sampan: 9, ferry: 12, chop: 17, junk: 34, flower: 24, sedan: 6 };
const keys = new Set();
const lerpA = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function setMode(mode, follow = null) {
  S.mode = mode; S.follow = follow;
  if (mode === 'follow') {
    const f = sim.follow[follow];
    S.fol.dist = f.boat != null ? FOLLOW_DIST[sim.boats[f.boat].type] : 4; S.fol.pitch = f.boat != null ? 0.3 : 0.2; S.fol.yaw = follow === 'sedan' ? 0.9 : 0; S.fol.low = 0; S.fol.init = false;
    if (follow === 'tea' && sim.boats[0].hidden) hint('茶艇还没进港，稍等片刻；右下 ×1 可以调快');
  }
  if (mode === 'walk') hint(coarse ? '左下摇杆走动 · 其余地方拖动转头' : 'WASD 走动 · 拖动转头 · Shift 快走');
  if (mode === 'top') { S.top.idle = 0; hint('拖动旋转 · 滚轮或双指缩放'); }
  document.querySelectorAll('#views button[data-mode], #views button[data-follow]').forEach(b => b.classList.toggle('on', b.dataset.mode === mode || (mode === 'follow' && b.dataset.follow === follow)));
  $('joyHint').style.display = coarse && mode === 'walk' ? 'grid' : 'none';
  $('where').style.display = mode === 'top' ? 'none' : 'block';
  $('labels').style.display = mode === 'top' ? 'block' : 'none';
  resize();
}
let hintTimer = 0;
function hint(text) { const h = $('hint'); h.textContent = text; h.classList.add('show'); clearTimeout(hintTimer); hintTimer = setTimeout(() => h.classList.remove('show'), 4200); }

function followTarget(out, key = S.follow) {
  const f = sim.follow[key];
  if (f.boat != null) { const b = sim.boats[f.boat]; out.set(b.x, b.land ? 1.5 : C.WATER_Y + C.DECK[b.type] + (b.type === 'junk' ? 4 : 1.8), b.z); return b.h; }
  const a = sim.agents[f.agent], w = C.agentWorld(sim, a); out.set(w.x, w.y + 1.5 * a.scale, w.z); return w.h;
}
const _t = new THREE.Vector3(), _want = new THREE.Vector3(), _look = new THREE.Vector3();
function updateCamera(dt) {
  if (S.mode === 'free') {   // 录片用：机位由录制脚本逐帧给
    const F = S.free; camera.position.set(F.p[0], F.p[1], F.p[2]); camera.lookAt(F.l[0], F.l[1], F.l[2]);
    if (camera.fov !== F.fov) { camera.fov = F.fov; camera.updateProjectionMatrix(); }
  } else if (S.mode === 'top') {
    const T = S.top; T.idle += dt; if (T.idle > 10 && S.started) T.az += dt * 0.025;
    const sp = Math.sin(T.pol);
    camera.position.set(T.tx + T.dist * sp * Math.sin(T.az), T.dist * Math.cos(T.pol), T.tz + T.dist * sp * Math.cos(T.az));
    camera.lookAt(T.tx, 4, T.tz);
  } else if (S.mode === 'walk') {
    const W = S.walk;
    let ix = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy.x;
    let iy = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) + joy.y;
    const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
    const v = (keys.has('shift') ? 5.5 : 2.5), fx = -Math.sin(W.yaw), fz = -Math.cos(W.yaw);
    const dx = (fx * iy + Math.cos(W.yaw) * ix) * v * dt, dz = (fz * iy - Math.sin(W.yaw) * ix) * v * dt;
    const r = C.moveWalker(W.x, W.z, dx, dz);
    W.v = Math.hypot(r.x - W.x, r.z - W.z) / Math.max(dt, 1e-4); W.x = r.x; W.z = r.z; W.bob += W.v * dt * 3.2;
    camera.position.set(W.x, C.groundY(W.x, W.z) + 1.62 + Math.sin(W.bob) * 0.03 * Math.min(1, W.v), W.z);
    camera.rotation.set(W.pitch, W.yaw, 0);
  } else {
    const Fo = S.fol, h = followTarget(_t); _t.y -= Fo.low || 0;
    Fo.h = Fo.init ? lerpA(Fo.h, h, 1 - Math.exp(-dt * 2.5)) : h;
    const A = Fo.h + Math.PI + Fo.yaw, cp = Math.cos(Fo.pitch);
    _want.set(_t.x + Math.sin(A) * cp * Fo.dist, _t.y + Math.sin(Fo.pitch) * Fo.dist + 0.25, _t.z + Math.cos(A) * cp * Fo.dist);
    const floor = (_want.z > 0 ? C.WATER_Y : 0) + 0.5; if (_want.y < floor) _want.y = floor;
    if (!Fo.init) { Fo.pos.copy(_want); Fo.init = true; } else Fo.pos.lerp(_want, 1 - Math.exp(-dt * 5));
    camera.position.copy(Fo.pos);
    _look.set(_t.x + Math.sin(Fo.h) * Fo.dist * 0.4, _t.y, _t.z + Math.cos(Fo.h) * Fo.dist * 0.4);
    camera.lookAt(_look);
  }
}

// ---- 输入 ----
const joy = { x: 0, y: 0, id: -1, ox: 0, oy: 0 };
const ptrs = new Map();
let pinch = 0;
function look(dx, dy) {
  if (S.mode === 'top') { S.top.az -= dx * 0.006; S.top.pol = clamp(S.top.pol - dy * 0.004, 0.12, 1.5); S.top.idle = 0; }
  else if (S.mode === 'walk') { S.walk.yaw -= dx * (coarse ? 0.0065 : 0.0045); S.walk.pitch = clamp(S.walk.pitch - dy * 0.004, -1.1, 1.1); }
  else { S.fol.yaw -= dx * 0.006; S.fol.pitch = clamp(S.fol.pitch + dy * 0.004, -0.05, 1.25); }
}
function zoom(k) {
  if (S.mode === 'top') { S.top.dist = clamp(S.top.dist * k, 45, 560); S.top.idle = 0; }
  else if (S.mode === 'follow') S.fol.dist = clamp(S.fol.dist * k, 1.6, 90);
}
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  const p = { x: e.clientX, y: e.clientY, role: 'look' };
  if (S.mode === 'walk' && e.pointerType === 'touch' && joy.id < 0 && e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.35) {
    p.role = 'joy'; joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY;
    const j = $('joy'); j.style.display = 'block'; j.style.left = e.clientX - 55 + 'px'; j.style.top = e.clientY - 55 + 'px'; j.firstElementChild.style.transform = ''; $('joyHint').classList.add('held');
  }
  ptrs.set(e.pointerId, p); pinch = 0;
});
canvas.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  if (p.role === 'joy') {
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy; const m = Math.hypot(dx, dy), R = 46; if (m > R) { dx *= R / m; dy *= R / m; }
    joy.x = dx / R; joy.y = -dy / R; if (m > 12) $('joyHint').classList.add('used'); $('joy').firstElementChild.style.transform = `translate(${dx}px,${dy}px)`;
  } else {
    const looks = [...ptrs.values()].filter(q => q.role === 'look');
    if (looks.length >= 2) {
      const px = p.x, py = p.y; p.x = e.clientX; p.y = e.clientY;
      const d = Math.hypot(looks[0].x - looks[1].x, looks[0].y - looks[1].y);
      if (pinch > 0 && d > 0) zoom(pinch / d); pinch = d; void px; void py;
      return;
    }
    look(e.clientX - p.x, e.clientY - p.y);
  }
  p.x = e.clientX; p.y = e.clientY;
});
const release = e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  if (p.role === 'joy') { joy.id = -1; joy.x = joy.y = 0; $('joy').style.display = 'none'; $('joyHint').classList.remove('held'); }
  ptrs.delete(e.pointerId); pinch = 0;
};
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(ev, release);
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
addEventListener('keydown', e => { const k = e.key.toLowerCase(); keys.add(k); if (k === '1') setMode('top'); if (k === '2') setMode('walk'); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => { keys.clear(); joy.x = joy.y = 0; joy.id = -1; $('joy').style.display = 'none'; $('joyHint').classList.remove('held'); ptrs.clear(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { keys.clear(); joy.x = joy.y = 0; } });

// ---- 界面 ----
document.querySelectorAll('#views button[data-mode], #views button[data-follow]').forEach(b => b.addEventListener('click', () => { audio.start(); b.dataset.mode ? setMode(b.dataset.mode) : setMode('follow', b.dataset.follow); }));
$('event').addEventListener('click', () => setMode('follow', sim.event.stage === 'load' || sim.event.stage === 'inspect' ? 'porter' : 'tea'));
$('speed').addEventListener('click', () => { S.speed = S.speed === 1 ? 4 : 1; $('speed').textContent = '×' + S.speed; $('speed').classList.toggle('on', S.speed > 1); });
$('mute').addEventListener('click', () => { audio.start(); audio.setMuted(!audio.muted); $('mute').textContent = audio.muted ? '声音 关' : '声音 开'; });
$('tod').addEventListener('click', () => setTod({ day: 'dusk', dusk: 'night', night: 'day' }[todNow.key]));
$('infoBtn').addEventListener('click', () => { $('info').style.display = 'block'; });
$('infoClose').addEventListener('click', () => { $('info').style.display = 'none'; });
function begin(mode, follow) { S.started = true; $('intro').style.display = 'none'; setMode(mode, follow); }
$('goTop').addEventListener('click', () => { audio.start(); begin('top'); });
$('goWalk').addEventListener('click', () => { audio.start(); begin('walk'); });
if (Q.has('mute')) audio.setMuted(true);

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w < h ? (S.mode === 'top' ? 62 : 72) : (S.mode === 'top' ? 46 : 60);
  camera.updateProjectionMatrix();
  if (S.mode === 'top' && !S.top.fit) S.top.dist = w < h ? 330 : 250;
}
addEventListener('resize', resize);

// 画质档：桌面默认有倒影和逐帧阴影；连续掉到 28 帧以下就先关倒影、再关逐帧阴影（人改用圆片影）
const quality = { reflect: !coarse && !Q.has('noreflect'), shadows: !coarse, low: 0 };
function guard() {
  if (stat.fps >= (coarse ? 24 : 28) || document.hidden) { quality.low = 0; return; }
  if (++quality.low < 4) return;
  quality.low = 0;
  if (post.P.ao) post.P.ao = false;                                             // 先关接触暗角
  else if (coarse) { if (post.P.bloom) post.P.bloom = false; else post.P.on = false; }   // 手机：再关泛光，最后连后期整遍不做
  else if (quality.reflect) { quality.reflect = false; water.noReflect(); }
  else if (quality.shadows) { quality.shadows = false; for (const k in people.meshes) people.meshes[k].castShadow = false; if (people.headNear) people.headNear.castShadow = false; people.meshes.blob.visible = true; sun.shadow.needsUpdate = true; }
  else if (post.P.bloom) post.P.bloom = false;
}

// ---- 主循环 ----
const stat = { fps: 0, frames: 0, acc: 0, calls: 0, tris: 0 };
let last = performance.now(), T = 0, tick = 0;
const EXACT = Q.has('capture') || Q.has('exact');
const _v = new THREE.Vector3();
function frame(now) {
  const real = Math.min(0.1, (now - last) / 1000); last = now;
  step(real);
  stat.frames++; stat.acc += real;
  if (stat.acc >= 0.5) { stat.fps = Math.round(stat.frames / stat.acc); stat.frames = 0; stat.acc = 0; guard(); hud(); }
  requestAnimationFrame(frame);
}
function step(real) {
  const n = Math.max(1, Math.round(S.speed));
  for (let i = 0; i < n; i++) C.stepSim(sim, Math.min(0.05, real));
  T += real;
  world.update(T); updateCamera(real); people.update(T, camera.position); updateTod(real);
  water.update(T, camera.position); sky.position.copy(camera.position); sky.tick(T); G.cloudU.t.value = T * 0.006; updateLamps();
  audio.update(real, sim, { x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: camera.rotation.y }, S.mode === 'walk' ? S.walk.v : 0);
  // 影子和倒影隔帧轮流重算（各自每秒三十次，看不出来），一帧少画一整遍场景；录片和截图时每帧都算
  tick++;
  if (quality.shadows && (EXACT || (tick & 1))) sun.shadow.needsUpdate = true;
  if (quality.reflect && (EXACT || !(tick & 1))) {   // 倒影那一遍不画北面的远景；镜头在高处时水里映不出岸上的人，也不画
    const hid = [world.far]; if (camera.position.y > 30) for (const k in people.meshes) if (people.meshes[k].visible) hid.push(people.meshes[k]);
    if (people.headNear && camera.position.y > 30 && people.headNear.visible) hid.push(people.headNear);
    for (const m of hid) m.visible = false;
    water.reflect(renderer, scene, camera);
    for (const m of hid) m.visible = true;
  }
  post.render(scene, camera);
  const fi = G.frameInfo(renderer); stat.calls = fi.calls; stat.tris = fi.tris;
  if (S.mode === 'top') {
    const placed = [], cw = innerWidth < 520 ? 11 : 13;
    for (const l of labels) {
      _v.set(l.x, l.y, l.z).project(camera);
      let ok = _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05 && camera.position.z > l.z + 20;
      const sx = (_v.x * 0.5 + 0.5) * innerWidth, sy = (-_v.y * 0.5 + 0.5) * innerHeight, hw = l.cn.length * cw / 2 + 7;
      if (ok && placed.some(q => Math.abs(q.x - sx) < q.hw + hw && Math.abs(q.y - sy) < 20)) ok = false;   // 挤在一起时只留先放下的
      l.el.style.display = ok ? 'block' : 'none';
      if (ok) { placed.push({ x: sx, y: sy, hw }); l.el.style.left = sx + 'px'; l.el.style.top = sy + 'px'; }
    }
  }
}
function hud() {
  $('stats').innerHTML = `${stat.fps} fps · ${stat.calls} 次绘制 · ${G.backend}<br>${(stat.tris / 10000).toFixed(1)} 万三角面 · ${sim.agents.length} 人 ${sim.boats.filter(b => !b.land).length} 船`;
  const e = sim.event, total = { wait: C.EVENT.wait, inspect: C.EVENT.inspect, hoist: C.EVENT.hoist }[e.stage];
  const prog = e.stage === 'load' ? e.loaded / C.EVENT.chests : total ? e.t / total : e.stage === 'arrive' ? Math.min(1, e.t / 50) : Math.min(1, e.t / 85);
  $('event').querySelector('span').textContent = `${innerWidth < 520 ? '名场面' : '名场面 · 茶箱落艇'}｜${C.STAGE_CN[e.stage]}${e.stage === 'load' ? ` ${e.loaded}/${C.EVENT.chests}` : ''}`;
  $('event').querySelector('i').style.width = Math.round(prog * 100) + '%';
  if (S.mode !== 'top') {
    const p = camera.position;
    $('where').textContent = S.mode === 'follow' ? sim.follow[S.follow].note : p.z > 0.2 ? '码头' : p.z < C.FRONT ? C.nearestFactory(p.x) : `${C.nearestFactory(p.x)}前`;
  }
}

// ---- 验收钩子与固定机位 ----
const VIEWS = {
  top: () => begin('top'),
  wide: () => { begin('top'); Object.assign(S.top, { az: 0.05, pol: 1.25, dist: 300, fit: true }); },
  walk: () => begin('walk'),
  quay: () => { begin('walk'); Object.assign(S.walk, { x: 40, z: 9, yaw: 2.2, pitch: -0.05 }); },
  lane: () => { begin('walk'); Object.assign(S.walk, { x: C.LANES[0].cx, z: -70, yaw: 0, pitch: 0.05 }); },
  facade: () => { begin('walk'); Object.assign(S.walk, { x: 70, z: -22, yaw: -0.5, pitch: 0.16 }); },
};
for (const k of Object.keys(sim.follow)) VIEWS[k] = () => begin('follow', k);
VIEWS.gait = () => { begin('follow', 'porter'); Object.assign(S.fol, { yaw: 1.5, pitch: 0.04, dist: 3.0, low: 0.7 }); };   // 侧面近看一个人走路
window.__hong = {
  sim, C, S, stat, views: Object.keys(VIEWS), ready: false, post: post.P,
  setView(v) { if (!VIEWS[v]) return null; VIEWS[v](); step(0.016); step(0.016); hud(); return { mode: S.mode, follow: S.follow }; },
  skip(sec) { skip(sec); step(0.016); hud(); return sim.event.stage; },
  gpu() { return G.gpuName(renderer); }, backend: G.backend,
  uncoloured: () => people.uncoloured(), variety: () => people.variety(), people,
  // 录片钩子：自由机位、天色、声音、跟随对象的位置
  free(o) { S.mode = 'free'; S.free = o; }, setTod(k) { setTod(k); }, audio,
  where(key) {   // 跟随键，或「kind:序号」指某一类里的第几个人（贴近检查用）
    if (sim.follow[key]) { const f = sim.follow[key], h = followTarget(_t.set(0, 0, 0), key), a = f.agent != null ? sim.agents[f.agent] : null; return { x: _t.x, y: _t.y, z: _t.z, h, scale: a ? a.scale : 1, kind: a ? a.kind : 'boat', pose: a ? a.pose : '' }; }
    const [kind, n] = String(key).split(':'), all = sim.agents.filter(q => q.kind === kind), a = (all.filter(q => q.role === 'walker')[Number(n) || 0]) || all[Number(n) || 0]; if (!a) return null;
    const w = C.agentWorld(sim, a); return { x: w.x, y: w.y + 1.5 * a.scale, z: w.z, h: w.h, scale: a.scale, kind: a.kind, pose: a.pose };
  },
  press(k, on) { on ? keys.add(k) : keys.delete(k); },
};
window.__PLAYTEST__ = {
  ready: false,
  snapshot: () => ({ tod: todNow.key, reflect: quality.reflect, shadows: quality.shadows, post: post.P.on, ao: post.P.on && post.P.ao, bloom: post.P.on && post.P.bloom, mode: S.mode, follow: S.follow, t: +sim.t.toFixed(2), stage: sim.event.stage, loaded: sim.event.loaded, cycles: sim.event.cycles, cam: camera.position.toArray().map(v => +v.toFixed(2)), walk: { x: +S.walk.x.toFixed(2), z: +S.walk.z.toFixed(2) }, fps: stat.fps, calls: stat.calls, tris: stat.tris }),
  step(ms) { for (let t = 0; t < ms; t += 16) step(0.016); hud(); },
};
G.ready(renderer).then(() => {
  resize(); setMode('top');
  if (Q.get('view') && VIEWS[Q.get('view')]) VIEWS[Q.get('view')]();
  if (TOD[Q.get('tod')]) { setTod(Q.get('tod')); updateTod(0, true); }
  if (Q.has('capture')) { document.body.classList.add('capture'); begin('top'); }   // 录片：不显示界面
  step(0.016); hud();
  if (G.backend !== 'WebGL') { $('alt').href = './'; $('alt').textContent = `当前是 WebGPU 版（${G.backend}），点这里回 WebGL 版`; }
  window.__hong.ready = window.__PLAYTEST__.ready = true;
  requestAnimationFrame(t => { last = t; frame(t); });
});
