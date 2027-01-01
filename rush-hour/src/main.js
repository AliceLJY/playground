'use strict';
/* 网页这一层：画布大小、手指、键盘、循环、录像入口 */
(() => {
  const cv = document.getElementById('game'), c = cv.getContext('2d'), tip = document.getElementById('tip'), q = new URLSearchParams(location.search), wantDemo = q.get('demo') === '1' || location.hash === '#demo', manual = q.get('manual') === '1', VIEW = q.get('view');
  let scale = 1, ox = 0, oy = 0, pxr = 1, cap = 2.5, slow = 0, last = 0, acc = 0, quit = 0;
  View.mk = (w, h) => { const e = document.createElement('canvas'); e.width = Math.max(1, w); e.height = Math.max(1, h); return e; };
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (_) { return null; } };
  Snd.mute = store('rush-hour.muted') === '1'; (store('rush-hour.cleared') || '').split(',').forEach(n => { if (+n >= 1 && +n <= 3) G.cleared[+n] = 1; }); G.onClear = () => store('rush-hour.cleared', [1, 2, 3].filter(n => G.cleared[n]).join());
  function fit() {
    const vw = innerWidth, vh = innerHeight, sf = parseFloat(getComputedStyle(document.getElementById('sf')).paddingTop) || 0, old = H; scale = Math.min(vw / W, vh / 560); const h = Math.min(900, vh / scale);
    setSize(h, sf / scale); pxr = Math.min(window.devicePixelRatio || 1, cap); cv.width = Math.round(W * scale * pxr); cv.height = Math.round(H * scale * pxr); cv.style.width = W * scale + 'px'; cv.style.height = H * scale + 'px'; ox = (vw - W * scale) / 2; oy = (vh - H * scale) / 2; cv.style.left = ox + 'px'; cv.style.top = oy + 'px';
    Cache.clear(); if (Math.abs(old - H) > 1) { if (G.name === 'title') go('title'); else if (G.btns.length) G.btns.forEach(b => b.y += (H - old) * 1480 / 1920); } if (manual && G.scene) paint();
  }
  const showIcons = () => !G.demo && G.hud && G.name !== 'fail' && !G.paused && !G.scene.fin, P = e => [(e.clientX - ox) / scale, (e.clientY - oy) / scale], on = (t, f) => addEventListener(t, f, { passive: false });
  const mute = () => { Snd.mute = !Snd.mute; store('rush-hour.muted', Snd.mute ? 1 : 0); };
  on('pointerdown', e => {
    e.preventDefault(); const [x, y] = P(e);
    if (G.demo) { if (G.scene.fin || performance.now() - quit < 1500) { G.demo = false; In.reset(); go('title'); } else { quit = performance.now(); tip.style.opacity = 1; setTimeout(() => tip.style.opacity = 0, 1400); } return; }
    if (showIcons()) { const a = ICON.menu(), b = ICON.sound(), near = p => Math.abs(x - p.x) < 23 && Math.abs(y - p.y) < 23; if (near(a)) { pause(); In.reset(); return; } if (near(b)) { mute(); return; } }
    if (e.isPrimary) In.ptr.clear(); In.down(e.pointerId, x, y); try { cv.setPointerCapture(e.pointerId); } catch (_) { }
  });
  on('pointermove', e => { if (G.demo) return; const [x, y] = P(e); In.move(e.pointerId, x, y); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(t, e => { if (!G.demo) In.up(e.pointerId); if (t === 'pointerup') audioOn(); });
  for (const t of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'dblclick', 'contextmenu', 'selectstart']) on(t, e => { if (e.cancelable) e.preventDefault(); if (t === 'touchend') audioOn(); });
  on('blur', () => { if (!G.demo) In.ptr.clear(); }); document.addEventListener('visibilitychange', () => { last = 0; if (!G.demo) In.ptr.clear(); if (Snd.ac) document.hidden ? Snd.ac.suspend() : Snd.ac.resume(); });
  const keys = {}; on('keydown', e => { if (e.repeat || G.demo) return; keys[e.key] = 1; audioOn(); if (e.key === 'Escape' || e.key === 'p') { G.paused ? G.btns[0].fn() : pause(); return; } if (e.key === 'm') return mute(); if (e.key === 'Enter' && G.btns.length) return G.btns[0].fn(); const m = { ArrowLeft: 90, ArrowRight: 300, a: 90, d: 300, ' ': 195, 1: 68, 2: 195, 3: 322 }[e.key]; if (m && G.name !== 'walk' && !G.btns.length) In.down('k' + e.key, m, H - 84); });
  on('keyup', e => { keys[e.key] = 0; In.up('k' + e.key); }); addEventListener('resize', fit);
  function one() { if (G.name === 'walk' && !G.demo) { if (keys.ArrowLeft || keys.a) In.dx -= 5; if (keys.ArrowRight || keys.d) In.dx += 5; } step(); bgmTick(); }
  function paint() { render(c, scale * pxr, showIcons()); }
  function loop(t) {
    requestAnimationFrame(loop); if (!last) last = t; if (!wantDemo) { slow = t - last > 40 ? slow + 1 : Math.max(0, slow - .5); if (slow > 45 && cap > 1.3) { cap = cap > 2 ? 1.8 : 1.3; slow = 0; fit(); } }   // 连着掉帧就把清晰度降一档
    acc += Math.min(.1, (t - last) / 1000); last = t; let n = 0; while (acc >= 1 / 60 - 1e-6 && n++ < 6) { one(); acc -= 1 / 60; } paint();
  }
  const snapshot = () => ({ scene: G.name, level: G.level, tick: G.tick, sec: G.tick / 60, demo: G.demo, done: !!G.scene.fin, clock: clockStr(1), stars: G.stars, food: G.food.slice(), hint: fx.hint && !fx.hint.out ? fx.hint.line : '', cleared: G.cleared.slice(1), paused: !!G.paused });
  /* 录像：网址 ?demo=1&manual=1，页面不自己走。frame(i, fps) 画出第 i 帧，同一个 i 永远是同一张图。*/
  let drawn = -1; function frame(i, fps = 30) { const want = Math.floor(i * 60 / fps + 1e-6); if (!G.demo || want < drawn) { startDemo(); drawn = 0; } if (drawn < 0) drawn = G.tick; while (drawn < want) { one(); drawn++; } paint(); return { frame: i, sec: want / 60, done: !!G.scene.fin, scene: G.name }; }
  const VIEWS = { stare: [1, 10.7], knees: [1, 26.25], boss: [1, 45.2], breakfast: [1, 62.9] };   // 固定机位：四个笑点，都由演示真跑到那一刻
  fit(); go('title'); if (wantDemo) startDemo(); if (VIEW && VIEWS[VIEW]) { frame(Math.round(VIEWS[VIEW][1] * 60), 60); document.documentElement.dataset.view = VIEW; }
  window.__rush = { G, In, Z, frame, pause, startLevel, snapshot, sounds: () => G.sfx.map(([t, n]) => [t / 60, n]), events: () => G.log.map(([t, e, v]) => [t / 60, e, v]), demo: startDemo, get done() { return !!G.scene.fin; }, text() { View.tx = []; paint(); const r = View.tx; View.tx = null; return r; } };
  window.__PLAYTEST__ = { ready: true, snapshot, reset: () => go('title'), setSeed: n => { G.fixSeed = n; }, step: ms => { for (let n = Math.round(ms * 60 / 1000); n--;) one(); paint(); } };
  if (manual || VIEW) paint(); else requestAnimationFrame(loop);
})();
