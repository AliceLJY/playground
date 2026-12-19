// 碎碎平安 · 闯关版 · page: input, drawing, feedback, level flow. Rules live in core.js (also run by the bot).
import * as Engine from '../vendor/dissolve-atlas.js';
import { Sound } from './sound.js';
import { draw, drawText, INK, PAL } from './draw.js';

const C = self.SuiRun, { W, H, G, KINDS, LEVELS, POWERS, MATS } = C;
const $ = (id) => document.getElementById(id);
const store = { get(k, d) { try { const v = localStorage.getItem('suisui-run.' + k); return v == null ? d : v; } catch { return d; } }, set(k, v) { try { localStorage.setItem('suisui-run.' + k, v); } catch {} } };
const params = new URLSearchParams(location.search);

const cv = $('field'), ctx = cv.getContext('2d');
const DPR = Math.min(2, window.devicePixelRatio || 1);
const sound = new Sound(); sound.muted = store.get('muted', '0') === '1';

// ---------- run state ----------
const run = { pw: {}, picks: [], worry: store.get('worry', ''), cleared: new Set(JSON.parse(store.get('cleared', '[]'))), seed: +params.get('seed') || 0 };
let st = null, paused = true, now = 0, clearAt = null, finale = null;
let picking = null;   // a power just tapped: its card lights up for a moment before the next level starts
const fx = { floats: [], rings: [], trails: [], confetti: [], trauma: 0, bursts: 0 };

// ---------- layout ----------
let vw = 0, vh = 0, S = 1, OX = 0, OY = 0;
const TOP = 104, BOTTOM = 64;
function resize() {
  vw = innerWidth; vh = innerHeight;
  cv.width = Math.round(vw * DPR); cv.height = Math.round(vh * DPR);
  cv.style.width = vw + 'px'; cv.style.height = vh + 'px';
  const availH = vh - TOP - BOTTOM;
  S = Math.min(vw / W, availH / H);
  OX = (vw - W * S) / 2; OY = TOP + (availH - H * S) / 2;
}
addEventListener('resize', resize); window.visualViewport?.addEventListener('resize', resize); resize();
const toScreen = (x, y) => [OX + x * S, OY + y * S];
const toField = (x, y) => [(x - OX) / S, (y - OY) / S];

// ---------- level flow ----------
function startLevel(n, { fromPick } = {}) {
  Engine.cancelAll(); fx.bursts = 0;
  const L = LEVELS[n - 1];
  let note = '';
  if (!fromPick) {
    const need = n - 1, have = run.picks.length;
    if (have < need) { const p = C.presetPowers(n); run.pw = { ...p.pw }; run.picks = p.got.slice(); if (need) note = '直接进这一关，先送你：' + summarizePowers(); }
  }
  st = C.newLevel(n, { pw: run.pw, worry: run.worry || C.WORRIES[0], seed: run.seed ? run.seed * 31 + n : undefined });
  clearAt = null; finale = null; paused = false; fx.floats.length = 0; fx.confetti.length = 0;
  closeSheet();
  $('lvl').textContent = `第${n}关 · ${L.day}`;
  $('ttl').textContent = L.title;
  setHint(L.phases ? L.phases[0].hint : L.hint, false);
  renderPowers(); renderProgress();
  if (note) toast(note);
  store.set('last', String(n));
  saveHot();
}
function summarizePowers() {
  const out = []; for (const k of C.POWER_IDS) if (run.pw[k]) out.push(POWERS[k].name + (run.pw[k] > 1 ? '×' + run.pw[k] : ''));
  return out.join('、') || '（还没有）';
}
function renderPowers() {
  const el = $('powers'); el.innerHTML = '';
  for (const k of C.POWER_IDS) if (run.pw[k]) { const s = document.createElement('span'); s.textContent = POWERS[k].name + (run.pw[k] > 1 ? '×' + run.pw[k] : ''); el.appendChild(s); }
  // one row only: chips that do not fit fold into a last 「+N 项」 chip instead of squeezing over each other
  const chips = [...el.children];
  if (el.scrollWidth > el.clientWidth + 1) {
    const more = document.createElement('span'); el.appendChild(more); let hidden = 0;
    do { chips[chips.length - 1 - hidden].remove(); hidden++; more.textContent = `+${hidden} 项`; } while (hidden < chips.length - 1 && el.scrollWidth > el.clientWidth + 1);
  }
}
function renderProgress() {
  const L = st.L, bar = $('bar'), lab = $('prog');
  if (L.boss) {
    const b = st.boss, f = b ? Math.max(0, b.hp) / b.max : 0;
    bar.style.width = (100 * (1 - f)).toFixed(1) + '%';
    const ph = C.phaseNeed(st);
    lab.textContent = L.phases ? `第 ${Math.min(st.phase + 1, L.phases.length)}/${L.phases.length} 段` + (ph && ph.count ? ` · ${st.phaseCount}/${ph.count}` : '') : `砸穿它 ${Math.round(100 * (1 - f))}%`;
  } else {
    const n = Math.min(st.broken, L.goal);
    bar.style.width = (100 * n / L.goal).toFixed(1) + '%';
    lab.textContent = `清掉 ${n}/${L.goal}`;
  }
}

let hintTimer = 0;
function setHint(text, ok) {
  // the finale's line says the slip is what the player wrote; when nothing was written it carries a stand-in, so say that
  if (!run.worry && text.startsWith('这是你写下的烦心事')) text = text.replace('这是你写下的烦心事', `没写烦心事，就砸「${C.WORRIES[0]}」`);
  const h = $('hint');
  clearTimeout(hintTimer);
  h.textContent = text; h.classList.remove('gone'); h.classList.toggle('ok', !!ok);
  h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop');
  if (ok) hintTimer = setTimeout(() => h.classList.add('gone'), 900);
}
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 3600); }

// ---------- sheets ----------
function openSheet(html, cls = '') { const s = $('sheet'); s.className = 'on ' + cls; $('card').innerHTML = html; paused = true; }
function closeSheet() { $('sheet').className = ''; }
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function showStart() {
  openSheet(`<p class="eyebrow">腊月走到除夕 · 十二关 · 没有失败 · 不限时</p>
  <h1>碎碎平安<small>闯关版</small></h1>
  <div class="legend"><span><b>点</b>砸碎</span><span><b>划</b>一路切开</span><span><b>按住</b>蓄力炸开</span></div>
  <label for="worry">写一件今年的烦心事，除夕那关砸它</label>
  <input id="worry" maxlength="10" autocomplete="off" placeholder="比如：${esc(C.WORRIES[Math.floor(Math.random() * 6)])}" value="${esc(run.worry)}">
  <div class="row"><button class="primary" data-act="go1">从腊八开始</button><button data-act="levels">选关</button></div>`, 'start');
}
function showLevels() {
  const cards = LEVELS.map((L) => `<button class="lv${run.cleared.has(L.id) ? ' done' : ''}" data-lv="${L.id}"><i>第${L.id}关 · ${esc(L.day)}</i><b>${esc(L.title)}</b><em>新：${esc(L.news)}</em></button>`).join('');
  openSheet(`<h2>随便选一关</h2><p class="sub">全部开放。直接进后面的关，会先送你前面几关的强化。</p><div class="grid">${cards}</div>
  <div class="row"><button data-act="start">改写烦心事</button>${st && !st.done ? '<button class="primary" data-act="resume">接着砸</button>' : ''}</div>`, 'levels');
}
function showClear() {
  const n = st.n, secs = Math.round(st.t);
  run.cleared.add(n); store.set('cleared', JSON.stringify([...run.cleared]));
  if (n === LEVELS.length) return showFinale();
  const r = C.rng((run.seed || 1) * 131 + n * 17 + run.picks.length);
  const ch = C.offer(r, run.pw);
  const btn = (k) => `<button class="pw" data-pw="${k}"><b>${esc(POWERS[k].name)}${run.pw[k] ? ` <i>已有×${run.pw[k]}</i>` : ''}</b><span>${esc(POWERS[k].desc)}</span></button>`;
  openSheet(`<p class="eyebrow">第${n}关 · ${esc(st.L.day)}</p><h2>清了！用时 ${secs} 秒</h2>
  <p class="sub">挑一样强化，带进下一关：${esc(LEVELS[n].title)}</p>${ch.map(btn).join('')}
  <div class="row"><button data-act="levels">换一关</button></div>`, 'clear');
}
function showFinale() {
  finale = { t0: now };
  openSheet(`<h1 class="big">碎碎平安</h1><p class="sub">「${esc(run.worry || C.WORRIES[0])}」碎了。来年岁岁平安。</p>
  <div class="row"><button class="primary" data-act="again">从头再砸一遍</button><button data-act="levels">选关</button></div>`, 'finale');
}

$('card').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  sound.unlock();
  const w = $('worry'); if (w) { run.worry = cleanNote(w.value); store.set('worry', run.worry); }
  if (b.dataset.lv) return startLevel(+b.dataset.lv);
  if (b.dataset.pw) { if (picking) return; picking = { k: b.dataset.pw, at: now }; if (b.classList) { b.classList.add('picked'); $('card').classList.add('picking'); } return; }
  const a = b.dataset.act;
  if (a === 'go1') { run.pw = {}; run.picks = []; startLevel(1, { fromPick: true }); }
  else if (a === 'levels') showLevels();
  else if (a === 'start') showStart();
  else if (a === 'resume') { closeSheet(); paused = false; }
  else if (a === 'again') { run.pw = {}; run.picks = []; startLevel(1, { fromPick: true }); }
});
$('card').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'worry') { e.preventDefault(); $('card').querySelector('[data-act=go1]').click(); } });
$('lvlbtn').addEventListener('click', () => { sound.unlock(); showLevels(); });
const muteBtn = $('mute');
function paintMute() { muteBtn.textContent = sound.muted ? '静音' : '有声'; muteBtn.setAttribute('aria-pressed', String(!sound.muted)); }
muteBtn.addEventListener('click', () => { sound.muted = !sound.muted; store.set('muted', sound.muted ? '1' : '0'); if (!sound.muted) { sound.unlock(); sound.play('appear', 1.2); } paintMute(); });
paintMute();
function cleanNote(s) { const t = String(s || '').replace(/\s+/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').trim(); return Array.from(t).slice(0, G.noteMax).join(''); }

// ---------- input ----------
const ptrs = new Map();
let holding = null;
cv.addEventListener('pointerdown', (e) => {
  if (paused || !st || st.done) return;
  sound.unlock();
  cv.setPointerCapture?.(e.pointerId);
  ptrs.set(e.pointerId, { x0: e.clientX, y0: e.clientY, t0: performance.now(), mode: 'pending', pts: [[e.clientX, e.clientY, performance.now()]], stroke: null });
});
cv.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId); if (!p || !st) return;
  const t = performance.now(), last = p.pts[p.pts.length - 1];
  p.pts.push([e.clientX, e.clientY, t]); if (p.pts.length > 40) p.pts.shift();
  if (p.mode === 'pending' && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) >= G.moveTol) { p.mode = 'swipe'; p.stroke = { seen: new Set(), n: 0, segs: 0 }; p.trail = { pts: [], t0: t }; fx.trails.push(p.trail); p.trail.pts.push([p.x0, p.y0, t]); swipePiece(p, [p.x0, p.y0], [e.clientX, e.clientY]); if (sound.ready) sound.play('whoosh', 0.35); }
  else if (p.mode === 'swipe') swipePiece(p, [last[0], last[1]], [e.clientX, e.clientY]);
  if (p.trail) p.trail.pts.push([e.clientX, e.clientY, t]);
});
function swipePiece(p, a, b) {
  const v = velocity(p);
  C.swipe(st, [toField(a[0], a[1]), toField(b[0], b[1])], v, p.stroke);
  handleEvents();
}
function velocity(p) {
  const t = performance.now(), pts = p.pts.filter((q) => t - q[2] <= G.flingWindow);
  if (pts.length < 2) return { x: G.flingMin, y: 0 };
  const a = pts[0], b = pts[pts.length - 1], dt = Math.max(0.008, (b[2] - a[2]) / 1000);
  let vx = (b[0] - a[0]) / dt, vy = (b[1] - a[1]) / dt; const s = Math.hypot(vx, vy) || 1, k = Math.min(G.flingMax, Math.max(G.flingMin, s)) / s;
  return { x: vx * k, y: vy * k };
}
function endPointer(e, cancel) {
  const p = ptrs.get(e.pointerId); if (!p) return; ptrs.delete(e.pointerId);
  if (!st || st.done || paused) { if (holding === p) stopHold(); return; }
  if (p.mode === 'pending' && !cancel) { const [x, y] = toField(p.x0, p.y0); C.tap(st, x, y); handleEvents(); }
  else if (p.mode === 'hold') { if (cancel) stopHold(); else fireHold(p); }
  else if (p.mode === 'swipe') { C.swipeEnd(st, p.stroke, toField(e.clientX, e.clientY)); handleEvents(); }
}
cv.addEventListener('pointerup', (e) => endPointer(e, false));
cv.addEventListener('pointercancel', (e) => endPointer(e, true));
cv.addEventListener('contextmenu', (e) => e.preventDefault());

function updateHolds(t) {
  for (const p of ptrs.values()) {
    if (p.mode === 'pending' && !holding && t - p.t0 >= G.tapMs) { p.mode = 'hold'; p.h0 = t; holding = p; p.hum = sound.charge(); vibrate(10); }
  }
  if (holding) {
    const p = holding, c = Math.min(1, (t - p.h0) / st.S.chargeMs);
    p.c = c; p.hum?.set(c);
    if (c >= 1) { fireHold(p); p.mode = 'spent'; }
  }
}
function stopHold() { if (holding) { holding.hum?.stop(); holding = null; } }
function fireHold(p) {
  if (holding !== p) return;
  const c = p.c || 0; stopHold();
  const [x, y] = toField(p.x0, p.y0);
  C.hold(st, x, y, c); handleEvents();
}

function vibrate(p) { try { navigator.vibrate?.(p); } catch {} }

// ---------- events -> feedback ----------
const WHY = { locks: '先开锁', swipe: '要划的', hold: '要按住', tap: '要点的' };
function handleEvents() {
  for (const e of C.drain(st)) {
    const [sx, sy] = toScreen(e.x ?? 0, e.y ?? 0);
    switch (e.type) {
      case 'hit': {
        if (e.weakCharge) { float('没蓄满', sx, sy, 22, '#7a7596'); break; }
        const it = st.items.find((i) => i.id === e.id);
        const mat = it ? MATS[KINDS[it.kind].mat] : MATS.book;
        float(e.boss ? (e.dmg > 1 ? '咔嚓 ' + e.dmg : '咔') : (it && KINDS[it.kind].stack ? '叮' : '咔'), sx, sy, e.boss ? 24 : 20, INK);
        ring(sx, sy, 10, 34 * S, 0.25, 'rgba(43,39,71,.5)');
        addShake(e.boss ? 0.22 : 0.15);
        if (sound.ready) sound.play(e.boss ? 'chip' : mat.sound === 'porcelain' ? 'chip' : 'chip', e.boss ? 0.9 : 0.6);
        vibrate(8);
        break;
      }
      case 'kill': breakFx(e); break;
      case 'bounce': float(e.boss ? WHY[e.why] || '不行' : '铛！', sx, sy, 24, '#5b6179'); ring(sx, sy, 8, 28 * S, 0.22, 'rgba(91,97,121,.6)'); if (sound.ready) sound.play('chip', 1.1); addShake(0.12); break;
      case 'miss': ring(sx, sy, 4, 22 * S, 0.3, 'rgba(43,39,71,.25)'); break;
      case 'combo': if (e.n >= 2) float(e.n >= 3 ? `连击 ×${e.n}` : '穿两张', sx, sy - 26, e.n >= 3 ? 30 : 22, e.n >= 3 ? PAL.gold2 : PAL.red2); break;
      case 'double': float('两响！', sx + 18, sy - 30, 24, PAL.red2); break;
      case 'weak': float('狠！', sx, sy - 20, 34, PAL.gold2); ring(sx, sy, 10, 70 * S, 0.4, 'rgba(255,201,74,.9)'); addShake(0.35); if (sound.ready) sound.play('jade', 0.8); break;
      case 'blast': ring(sx, sy, 10, e.R * S, 0.45, 'rgba(242,92,84,.85)', 6); ring(sx, sy, 6, e.R * S * 0.7, 0.35, 'rgba(255,201,74,.9)', 4); float(e.c >= 0.95 ? '炸！' : '砰', sx, sy - 34, e.c >= 0.95 ? 40 : 28, PAL.red2); addShake(0.35 + 0.5 * e.c); vibrate([30, 20, 40]); if (sound.ready) sound.play('firecracker', 0.6 + 0.6 * e.c); break;
      case 'nudge': setHint(e.hint, false); break;
      case 'learned': setHint('好！就是这样', true); break;
      case 'phase': setHint(e.hint, false); float('下一段', vw / 2, OY + 40, 30, PAL.blue2); addShake(0.3); if (sound.ready) sound.play('appear', 1.2); break;
      case 'spawn': if (e.split && sound.ready) sound.play('pop', 0.5); break;
      case 'escape': { const [ex] = toScreen(e.x ?? W / 2, 0); float('飘走了', Math.max(40, Math.min(vw - 40, ex)), OY + 18, 16, '#8f8aa8'); break; }
      case 'clear': clearAt = now; burstConfetti(vw / 2, OY + H * S * 0.45, 70); if (sound.ready) sound.play('firecracker', 1.2); break;
    }
  }
  renderProgress();
}

function breakFx(e) {
  const it = e.item, K = KINDS[it.kind], mat = MATS[K.mat];
  const [sx, sy] = toScreen(it.x, it.y), R = it.r * S;
  const words = K.words[Math.floor(Math.random() * K.words.length)];
  const big = K.boss;
  float(e.cause === 'boss' && it.kind === 'slip' ? '碎碎平安' : words, sx, sy - R * 0.3, big ? 46 : e.cause === 'hold' ? 30 : 24, PAL.red2, true);
  addShake(big ? 1 : mat.shake * (e.cause === 'hold' ? 1.4 : e.cause === 'swipe' ? 0.8 : 1));
  if (sound.ready) sound.play(mat.sound, big ? 1.6 : e.cause === 'splash' || e.cause === 'chain' ? 0.5 : 1);
  vibrate(big ? [40, 30, 60] : 14);
  if (big) burstConfetti(sx, sy, 90);
  // particles: the vendored engine breaks a snapshot of the thing by its material and the gesture
  const light = e.cause === 'splash' || e.cause === 'chain';
  if (fx.bursts > (light ? 8 : 16)) { burstConfetti(sx, sy, 10); return; }
  const pad = 1.25, sz = Math.ceil(R * 2 * pad);
  const src = Engine.snapshot(sz, sz, (c) => { c.translate(sz / 2, sz / 2); draw(c, { ...it, hitAt: -9 }, R, now, { still: true }); });
  const box = { x: sx - sz / 2, y: sy - sz / 2, w: sz, h: sz };
  const local = { x: Math.max(0, Math.min(sz, (e.x - it.x) * S + sz / 2)), y: Math.max(0, Math.min(sz, (e.y - it.y) * S + sz / 2)) };
  let o;
  if (e.cause === 'swipe') o = { preset: 'fling', velocity: { x: e.vx || G.flingMin, y: e.vy || 0 } };
  else if (e.cause === 'hold') o = { preset: 'snap', origin: local, n: [1.6], duration: 950 };
  else {
    o = { preset: mat.fx, ...mat.opts };
    if (mat.fx === 'shatter') o.n = [Math.max(24, Math.round(mat.opts.n[0] * Math.min(1.6, (sz / 120) ** 2) * (light ? 0.5 : 1)))];
    if (mat.fx === 'shatter' || mat.fx === 'snap') o.origin = local;
    if (mat.fx === 'dust') o.origin = local.x < sz / 2 ? 'left' : 'right';
    if (big) { o.preset = 'shatter'; o.n = [320]; o.origin = { x: sz / 2, y: sz / 2 }; o.duration = 1900; }
  }
  fx.bursts++;
  Engine.play({ source: src, ...box, ...o }).done.then(() => { fx.bursts--; });
}

function float(text, x, y, size, color, strong) { fx.floats.push({ text, x, y, size, color, t0: now, strong }); if (fx.floats.length > 40) fx.floats.shift(); }
function ring(x, y, r0, r1, dur, color, w = 3) { fx.rings.push({ x, y, r0, r1, dur, color, w, t0: now }); }
function addShake(k) { fx.trauma = Math.min(1, fx.trauma + k); }
function burstConfetti(x, y, n) {
  const cols = [PAL.red, PAL.gold, PAL.blue, PAL.green, PAL.pink2];
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 120 + Math.random() * 380; fx.confetti.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200, r: 3 + Math.random() * 4, c: cols[i % 5], t0: now, rot: Math.random() * 6 }); }
  if (fx.confetti.length > 500) fx.confetti.splice(0, fx.confetti.length - 500);
}

// ---------- drawing ----------
const ACCENT = ['#ffe1b8', '#e3efff', '#ffe3d6', '#e2f6ec', '#ffe0ea', '#e6e2ff', '#eef0f5', '#ffe9c7', '#fff6c4', '#e4ecf7', '#ffe0dc', '#ffd9d3'];
function background() {
  const a = st ? ACCENT[st.n - 1] : ACCENT[0];
  const g = ctx.createLinearGradient(0, 0, 0, vh);
  g.addColorStop(0, '#fffaf3'); g.addColorStop(1, a);
  ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh);
  // a soft table top the things sit on
  const fx0 = OX - 8, fy0 = OY + 30 * S, fw = W * S + 16, fh = H * S - 30 * S;
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.roundRect(fx0, fy0, fw, fh, 26); ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(43,39,71,.12)'; ctx.stroke();
  // dots
  ctx.fillStyle = 'rgba(43,39,71,.06)';
  for (let y = fy0 + 18; y < fy0 + fh - 8; y += 26) for (let x = fx0 + 18 + ((y / 26) % 2) * 13; x < fx0 + fw - 8; x += 26) { ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill(); }
  if (st) { ctx.globalAlpha = 0.07; drawText(ctx, st.L.day.split(' · ')[0], vw / 2, OY + H * S * 0.5, Math.min(96, W * S * 0.2), INK, 900, W * S * 0.9); ctx.globalAlpha = 1; }
}

function render(t) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  background();
  const sh = fx.trauma * fx.trauma, sx = (Math.random() * 2 - 1) * 12 * sh, sy = (Math.random() * 2 - 1) * 12 * sh;
  ctx.save(); ctx.translate(sx, sy);
  if (st) {
    // charge preview: what the blast will reach
    let hc = null;
    if (holding && holding.mode === 'hold') { const [fx0, fy0] = toField(holding.x0, holding.y0); hc = { x: fx0, y: fy0, R: st.S.blastR * (0.45 + 0.55 * (holding.c || 0)), c: holding.c || 0 }; }
    for (const it of st.items) {
      if (t < (it.appearAt || 0) + 0) continue;
      const age = t - Math.max(it.appearAt || 0, it.born || 0);
      const k = age < 0.28 ? backOut(age / 0.28) : 1;
      let [x, y] = toScreen(it.x, it.y);
      if (hc) { const d = Math.hypot(it.x - hc.x, it.y - hc.y); if (d < hc.R + it.r) { x += (Math.random() - 0.5) * 6 * hc.c; y += (Math.random() - 0.5) * 6 * hc.c; } }
      if (!KINDS[it.kind].boss && !KINDS[it.kind].move) y += Math.sin(t * 2 + it.id) * 1.5;
      ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
      draw(ctx, it, it.r * S, t);
      ctx.restore();
      if (it.max > 1 && !KINDS[it.kind].boss && !KINDS[it.kind].stack && it.hp < it.max) pips(x, y + it.r * S + 8, it.hp, it.max);
    }
    const b = st.boss;
    if (b && b.weak && st.items.includes(b)) {
      const [wx, wy] = toScreen(b.weak.x, b.weak.y), p = (Math.sin(t * 8) + 1) / 2;
      ctx.beginPath(); ctx.arc(wx, wy, (b.weak.r + 4 * p) * S, 0, 7); ctx.fillStyle = `rgba(255,201,74,${0.35 + 0.3 * p})`; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = PAL.gold2; ctx.stroke(); drawText(ctx, '✦', wx, wy, 22 * S, '#fff', 900);
    }
    if (hc) {
      const [hx, hy] = toScreen(hc.x, hc.y);
      ctx.beginPath(); ctx.arc(hx, hy, hc.R * S, 0, 7); ctx.fillStyle = `rgba(242,92,84,${0.08 + 0.12 * hc.c})`; ctx.fill();
      ctx.setLineDash([8, 6]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(242,92,84,.8)'; ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(hx, hy, 30, -Math.PI / 2, -Math.PI / 2 + 6.283 * hc.c); ctx.lineWidth = 7; ctx.strokeStyle = PAL.gold2; ctx.lineCap = 'round'; ctx.stroke();
      ctx.beginPath(); ctx.arc(hx, hy, 30, 0, 7); ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
      drawText(ctx, hc.c >= 1 ? '满' : '蓄', hx, hy, 18, INK, 900);
    }
  }
  // swipe trails
  for (let i = fx.trails.length - 1; i >= 0; i--) {
    const tr = fx.trails[i]; const live = tr.pts.filter((p) => performance.now() - p[2] < 180);
    if (!live.length && performance.now() - tr.t0 > 400) { fx.trails.splice(i, 1); continue; }
    if (live.length < 2) continue;
    for (const [w, c] of [[11, INK], [6, '#fff']]) { ctx.beginPath(); ctx.moveTo(live[0][0], live[0][1]); for (const p of live) ctx.lineTo(p[0], p[1]); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); }
  }
  for (let i = fx.rings.length - 1; i >= 0; i--) {
    const r = fx.rings[i], k = (now - r.t0) / r.dur; if (k >= 1) { fx.rings.splice(i, 1); continue; }
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * easeOut(k), 0, 7); ctx.globalAlpha = 1 - k; ctx.lineWidth = r.w; ctx.strokeStyle = r.color; ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.restore();
  for (let i = fx.confetti.length - 1; i >= 0; i--) {
    const p = fx.confetti[i], a = now - p.t0; if (a > 1.8) { fx.confetti.splice(i, 1); continue; }
    const x = p.x + p.vx * a, y = p.y + p.vy * a + 520 * a * a;
    ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot + a * 8); ctx.globalAlpha = Math.min(1, 2 - a); ctx.fillStyle = p.c; ctx.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r); ctx.restore();
  }
  for (let i = fx.floats.length - 1; i >= 0; i--) {
    const f = fx.floats[i], a = (now - f.t0) / (f.strong ? 1.1 : 0.8); if (a >= 1) { fx.floats.splice(i, 1); continue; }
    const y = f.y - 46 * easeOut(a), s = a < 0.15 ? 0.6 + a / 0.15 * 0.5 : 1.1 - Math.min(0.1, (a - 0.15));
    ctx.save(); ctx.globalAlpha = a > 0.7 ? (1 - a) / 0.3 : 1; ctx.translate(f.x, y); ctx.scale(s, s);
    ctx.font = `900 ${f.size}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(4, f.size * 0.22); ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round'; ctx.strokeText(f.text, 0, 0);
    ctx.fillStyle = f.color; ctx.fillText(f.text, 0, 0); ctx.restore();
  }
  if (finale) fireworks(now);
}
function pips(x, y, hp, max) { const n = Math.min(max, 6), w = 9; for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(x + (i - (n - 1) / 2) * w, y, 3.2, 0, 7); ctx.fillStyle = i < hp ? INK : 'rgba(43,39,71,.18)'; ctx.fill(); } }
function fireworks(t) {
  const a = t - finale.t0; if (a > 12) return;
  if (Math.random() < 0.06) burstConfetti(vw * (0.2 + Math.random() * 0.6), vh * (0.15 + Math.random() * 0.3), 40);
}
const easeOut = (k) => 1 - (1 - k) * (1 - k);
const backOut = (t) => { const u = t - 1; return 1 + 2.7 * u * u * u + 1.7 * u * u; };

// ---------- loop ----------
let last = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000); last = ts; now += dt;
  if (st && !paused) {
    updateHolds(ts);
    C.tick(st, dt); handleEvents();
    if (clearAt != null && now - clearAt > 1.0) { clearAt = null; stopHold(); ptrs.clear(); showClear(); }
  }
  if (picking && now - picking.at > 0.42) { const k = picking.k; picking = null; $('card').classList.remove('picking'); run.pw[k] = (run.pw[k] || 0) + 1; run.picks.push(k); startLevel(st.n + 1, { fromPick: true }); }
  fx.trauma = Math.max(0, fx.trauma - dt * 1.6);
  render(st ? st.t : 0);
  requestAnimationFrame(frame);
}

// ---------- hooks for checks (AGENTS.md 3); normal play never uses them ----------
function saveHot() { window.claude?.hot?.snapshot?.(() => ({ level: st ? st.n : 0, pw: run.pw, picks: run.picks })); }
window.__PLAYTEST__ = {
  ready: true,
  snapshot: () => ({ floats: fx.floats.length, shake: +fx.trauma.toFixed(2), level: st && st.n, hint: $('hint').textContent, hintShown: !$('hint').classList.contains('gone'), progress: $('prog').textContent, items: st ? st.items.length : 0, done: !!(st && st.done), t: st && +st.t.toFixed(2), sheet: $('sheet').className, powers: { ...run.pw } }),
  reset: () => startLevel(st ? st.n : 1),
  setSeed: (n) => { run.seed = n | 0; },
  step: (ms) => { if (!st) return; for (let i = 0; i < ms / 16; i++) { C.tick(st, 0.016); handleEvents(); } },
  start: (n) => startLevel(n),
  state: () => st,
  screen: (x, y) => toScreen(x, y),
};

// Fixed views for checks (SPEC.md 7): ?view=start | clear | finale, ?level=N opens level N. The page writes
// the view it really reached into <html data-view>, so a check can compare what it asked for with what it got.
function boot(data) {
  const lv = +params.get('level'), view = params.get('view');
  const mark = (v) => { document.documentElement.dataset.view = v; };
  if (view === 'start') { showStart(); mark('start'); }
  else if (view === 'clear') { startLevel(1, { fromPick: true }); st.broken = st.L.goal; st.done = true; showClear(); mark('clear'); }
  else if (view === 'finale') { startLevel(12); st.done = true; showClear(); mark('finale'); }
  else if (lv >= 1 && lv <= LEVELS.length) { startLevel(lv); mark('level-' + lv); }
  else if (data && data.level) { run.pw = data.pw || {}; run.picks = data.picks || []; startLevel(data.level, { fromPick: true }); }
  else showStart();
  requestAnimationFrame((ts) => { last = ts; frame(ts); });
}
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
