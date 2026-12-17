// 偷鱼干 · 规则（纯逻辑，无画面）。先摸一下认出机关，再决定慢慢拖、一把抽、晃松了拖，还是别碰。
// 坐标：x、y 都以竹匾宽度为 1；y 往下是自己这边，鱼拖过 EXIT 就到手。
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.FishCore = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TRAPS = {
    none: { name: '没机关', hint: '' },
    bell: { name: '铃铛', hint: '拴着铃铛，慢慢拖' },
    snap: { name: '捕鼠夹', hint: '压着捕鼠夹，一把抽走' },
    fake: { name: '橡皮鱼', hint: '橡皮的，别碰' },
    zap:  { name: '电蚊拍', hint: '灯一灭就动手' },
    glue: { name: '粘鼠板', hint: '粘住了，左右晃松再拖' },
  };
  // wary：每少一条鱼，动静的底子抬高多少（偷得越多阿婆睡得越浅）；dark：电蚊拍灭灯几秒；slow：铃铛受得了多快；fuse：夹子多久弹；warn：阿婆从动到睁眼几秒；need：至少偷几条；time：天黑前几秒；doze：阿婆自己每隔几秒醒一次（没有就只会被吵醒）；cool：动静散得多快
  const LEVELS = [
    { name: '顺手', need: 3, time: 24, cool: 0.10, fish: ['none', 'none', 'none', 'none'], tip: '按住鱼干，往下拖回来' },
    { name: '铃铛', need: 3, time: 22, cool: 0.10, fish: ['bell', 'bell', 'none', 'none', 'bell'], tip: '先摸一下。拴着铃铛的，慢慢拖' },
    { name: '夹子', need: 3, time: 20, cool: 0.10, fish: ['snap', 'none', 'snap', 'none', 'snap'], tip: '压着夹子的，一把抽走' },
    { name: '快慢', need: 4, time: 22, cool: 0.09, wary: 0.06, slow: 0.36, fuse: 0.29, fish: ['bell', 'snap', 'bell', 'snap', 'none', 'snap'], tip: '铃铛要慢，夹子要快，先摸清楚' },
    { name: '假鱼', need: 4, time: 24, cool: 0.08, wary: 0.08, slow: 0.36, fuse: 0.31, fish: ['fake', 'bell', 'fake', 'snap', 'none', 'fake', 'bell', 'snap'], tip: '橡皮的一捏就叫，摸出来就放手' },
    { name: '电拍', need: 4, time: 25, cool: 0.08, wary: 0.08, slow: 0.36, fuse: 0.31, dark: 1.05, fish: ['zap', 'bell', 'zap', 'snap', 'zap', 'none'], tip: '红灯亮着别碰，灭了再动手' },
    { name: '粘板', need: 5, time: 28, cool: 0.07, wary: 0.10, slow: 0.34, fuse: 0.28, fish: ['glue', 'snap', 'glue', 'bell', 'glue', 'fake', 'none', 'snap'], tip: '粘住了，左右晃松了再拖' },
    { name: '浅睡', need: 5, time: 30, cool: 0.06, wary: 0.10, doze: 3.4, warn: 0.45, slow: 0.34, fuse: 0.28, fish: ['bell', 'snap', 'none', 'glue', 'bell', 'snap', 'fake', 'none'], tip: '阿婆睡得浅，呼噜一停就松手' },
    { name: '全来', need: 6, time: 38, cool: 0.05, wary: 0.10, doze: 4.2, warn: 0.48, slow: 0.33, fuse: 0.28, dark: 1.02, fish: ['bell', 'snap', 'zap', 'glue', 'fake', 'bell', 'snap', 'zap'], tip: '最后一匾，全来了' },
  ];
  const HEARTS = 3, EXIT = 1.06, PEEK = 0.28, SLOW = 0.40, FUSE = 0.40, CLEAR = 0.36, WARN = 0.58, STARE = 1.5, SLACK = 0.30, RED = 1.0, DARK = 1.15, TUG = 0.05;
  function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const SPOTS = { 4: [[0.28, 0.27], [0.72, 0.27], [0.28, 0.70], [0.72, 0.70]], 5: [[0.2, 0.27], [0.5, 0.27], [0.8, 0.27], [0.33, 0.70], [0.67, 0.70]], 6: [[0.2, 0.27], [0.5, 0.27], [0.8, 0.27], [0.2, 0.70], [0.5, 0.70], [0.8, 0.70]], 8: [[0.14, 0.27], [0.38, 0.27], [0.62, 0.27], [0.86, 0.27], [0.14, 0.70], [0.38, 0.70], [0.62, 0.70], [0.86, 0.70]] };
  function create(seed, from) {
    const r = rng(seed == null ? 1 : seed);
    const g = { level: from || 0, hearts: HEARTS, score: 0, phase: 'play', fish: [], got: 0, left: 0, noise: 0, granny: 'sleep', gt: 0, dozeT: 0, hold: null, frizz: false, stats: { rang: 0, snapped: 0, zapped: 0, squeak: 0, slipper: 0, dark: 0 } };
    const L = () => LEVELS[g.level];
    g.deal = function () {
      const kinds = L().fish.slice(), spots = SPOTS[kinds.length];
      for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
      g.fish = kinds.map((trap, i) => ({ trap, x0: spots[i][0] + (r() - 0.5) * 0.03, y0: spots[i][1] + (r() - 0.5) * 0.04, dx: 0, dy: 0, peek: 0, known: false, gone: false, swing: 0, stuck: trap === 'glue' ? 1 : 0, sprung: false, fuse: -1, led: r() * (RED + DARK), tired: 0 }));
      g.got = 0; g.left = L().time; g.noise = 0; g.granny = 'sleep'; g.gt = 0; g.dozeT = L().doze ? L().doze * (0.8 + r() * 0.4) : 0; g.hold = null; g.phase = 'play';
    };
    g.real = () => g.fish.filter((f) => !f.gone && f.trap !== 'fake').length;
    g.red = (f) => f.trap === 'zap' && f.led < RED; // 红灯亮着
    g.down = function (i) { const f = g.fish[i]; if (g.phase !== 'play' || g.hold || !f || f.gone) return null; g.hold = { i, t: 0, v: 0 }; if (g.red(f)) return zap(f); return { type: 'touch', i, trap: f.trap }; };
    g.up = function () { const h = g.hold; if (!h) return null; g.hold = null; return { type: 'letgo', i: h.i }; };
    const hurt = (type, i) => { g.hold = null; g.hearts--; if (g.hearts <= 0) g.phase = 'over'; return { type, i }; };
    const zap = (f) => { g.frizz = true; g.stats.zapped++; f.led = RED; return hurt('zap', g.fish.indexOf(f)); };
    const loud = (n) => { g.noise = Math.min(1.2, g.noise + n); };
    // 手指这一帧挪了多少（竹匾宽为 1）
    g.drag = function (mx, my, dt) {
      const h = g.hold; if (!h || g.phase !== 'play') return null; const f = g.fish[h.i], v = Math.max(0, my) / Math.max(dt, 1e-4); h.v += (v - h.v) * Math.min(1, dt * 22);
      if (f.stuck > 0) { f.stuck = Math.max(0, f.stuck - Math.abs(mx) * 1.05); f.dx += (mx * 0.25 - f.dx * Math.min(1, dt * 12)); const pull = Math.max(0, my); f.tired += pull; f.dy = Math.min(0.06, f.dy + pull * 0.15); if (f.tired > 0.30) { f.tired = 0; f.dy = 0; loud(0.30); return { type: 'unstick', i: h.i }; } return f.stuck === 0 ? { type: 'free', i: h.i } : null; }
      f.dx += mx; f.dy = Math.max(-0.05, f.dy + my); const moved = Math.max(0, f.dy);
      if (f.trap === 'snap' && !f.sprung && moved > TUG && f.fuse < 0) f.fuse = L().fuse || FUSE;
      return null;
    };
    g.tick = function (dt) {
      if (g.phase !== 'play') return null; const ev = [];
      for (const f of g.fish) { if (f.trap === 'zap') f.led = (f.led + dt) % (RED + (L().dark || DARK)); f.swing = Math.max(0, f.swing - dt * 0.9); if (!g.hold || g.fish[g.hold.i] !== f) { const k = Math.exp(-dt * 9); if (f.fuse < 0) { f.dx *= k; f.dy *= k; } f.peek = Math.max(0, f.peek - dt * 3); } }
      const h = g.hold;
      if (h) {
        const f = g.fish[h.i]; h.t += dt; f.peek = Math.min(1, f.peek + dt / PEEK); if (f.peek >= 1 && !f.known) { f.known = true; ev.push({ type: 'feel', i: h.i, trap: f.trap }); }
        if (g.red(f)) return zap(f);
        if (f.trap === 'bell') { f.swing = Math.min(1.4, f.swing + Math.max(0, h.v - (L().slow || SLOW)) * dt * 5.2); if (f.swing >= 1) { f.swing = 1.4; g.stats.rang++; loud(0.50); g.hold = null; ev.push({ type: 'ring', i: h.i }); } }
        if (f.trap === 'fake' && Math.hypot(f.dx, f.dy) > TUG) { f.tired += dt; if (f.tired > 0.12) { f.tired = -0.32; g.stats.squeak++; loud(0.34); ev.push({ type: 'squeak', i: h.i }); } }
        loud(Math.max(0, h.v - 1.1) * dt * 0.35); h.v *= Math.exp(-dt * 6);
      }
      for (let i = 0; i < g.fish.length; i++) { const f = g.fish[i]; if (f.fuse >= 0 && !f.gone) { f.fuse -= dt; if (f.fuse < 0) { f.fuse = -1; f.sprung = true; loud(0.16); if (g.hold && g.hold.i === i && f.dy < CLEAR) { g.stats.snapped++; f.dx = f.dy = 0; f.sprung = false; return hurt('clamp', i); } ev.push({ type: 'miss', i }); } } }
      if (g.hold) { const i = g.hold.i, f = g.fish[i]; if (f.y0 + f.dy >= EXIT) { g.hold = null; f.gone = true; f.fuse = -1; if (f.trap === 'fake') { loud(0.5); ev.push({ type: 'rubber', i }); } else { g.got++; const extra = g.got > L().need, pts = (extra ? 80 : 50) + (f.trap === 'none' ? 0 : 20); g.score += pts; ev.push({ type: 'got', i, pts, extra }); if (!g.real()) { g.leave(); ev.push({ type: 'clear' }); } } } }
      // 阿婆：睡 → 快醒 → 瞪 → 睡
      g.gt += dt;
      if (g.granny === 'sleep') {
        g.noise = Math.max(Math.min(0.7, (L().wary || 0.04) * g.got), g.noise - L().cool * dt); if (L().doze) g.dozeT -= dt;
        if (g.noise >= 1 || (L().doze && g.dozeT <= 0)) { g.granny = 'stir'; g.gt = 0; ev.push({ type: 'stir' }); }
      } else if (g.granny === 'stir') { if (g.gt >= (L().warn || WARN)) { g.granny = 'stare'; g.gt = 0; ev.push({ type: 'stare' }); } }
      else if (g.granny === 'stare') {
        if (g.hold && g.gt > 0.12) { g.stats.slipper++; const i = g.hold.i, f = g.fish[i]; f.dx = f.dy = 0; f.fuse = -1; g.granny = 'sleep'; g.gt = 0; g.noise = SLACK; g.dozeT = L().doze ? L().doze * (0.8 + r() * 0.4) : 0; return hurt('slipper', i); }
        if (g.gt >= STARE) { g.granny = 'sleep'; g.gt = 0; g.noise = Math.min(g.noise, SLACK); g.dozeT = L().doze ? L().doze * (0.8 + r() * 0.4) : 0; ev.push({ type: 'nap' }); }
      }
      if (g.phase === 'play') { g.left -= dt; if (g.left <= 0) { g.left = 0; g.hold = null; if (g.got >= L().need) { g.leave(); ev.push({ type: 'dusk' }); } else { g.stats.dark++; g.hearts--; g.phase = g.hearts <= 0 ? 'over' : 'redo'; ev.push({ type: 'dark' }); } } }
      return ev.length ? ev : null;
    };
    // 见好就收：够数了随时能溜
    g.leave = function () { if (g.phase !== 'play' || g.got < L().need) return false; g.hold = null; g.score += Math.round(g.left) * 2; g.phase = g.level === LEVELS.length - 1 ? 'won' : 'next'; return true; };
    g.next = function () { if (g.phase === 'next') { g.level++; g.deal(); } else if (g.phase === 'redo') g.deal(); };
    g.deal(); return g;
  }
  return { TRAPS, LEVELS, HEARTS, EXIT, PEEK, SLOW, FUSE, CLEAR, WARN, STARE, RED, DARK, create, rng };
});
