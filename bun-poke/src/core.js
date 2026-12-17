// 戳流沙包 · 规则（纯逻辑，无画面）。按得越深信号越清楚，可流沙包皮最薄。
(function (root, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else root.BunCore = f(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const YELLOW = [1.0, 0.70, 0.16];
  // hz/zeta：松手后馅的晃法；slosh：晃的幅度；leave：留下的坑；burst：按破的深度范围
  const KINDS = {
    mantou:   { name: '馒头',   hz: 7.5, zeta: 0.60,  slosh: 0.00, leave: 0.00, glow: null,               burst: [9, 9],       say: '馒头，实心的。' },
    dousha:   { name: '豆沙包', hz: 1.2, zeta: 1.60,  slosh: 0.00, leave: 0.42, glow: [0.46, 0.20, 0.22], burst: [0.94, 0.98], say: '豆沙，坑还在呢。' },
    charsiu:  { name: '叉烧包', hz: 4.6, zeta: 0.30,  slosh: 0.35, leave: 0.06, glow: [0.86, 0.34, 0.18], burst: [0.88, 0.95], say: '叉烧，一块一块的。' },
    naihuang: { name: '奶黄包', hz: 5.0, zeta: 0.42,  slosh: 0.30, leave: 0.10, glow: YELLOW,             burst: [0.88, 0.95], say: '奶黄，凝住了，不流。' },
    soup:     { name: '灌汤包', hz: 4.2, zeta: 0.055, slosh: 1.45, leave: 0.00, glow: [0.80, 0.66, 0.50], burst: [0.66, 0.80], say: '灌汤包，一口汤。' },
    lava:     { name: '流沙包', hz: 2.3, zeta: 0.075, slosh: 1.70, leave: 0.00, glow: YELLOW,             burst: [0.60, 0.74], say: '流沙！' },
  };
  // want：这桌点了什么；skin：皮透不透；firm：面皮多厚实，越厚实越要戳深才有反应；thin：皮再薄多少；spin：转盘每秒转几弧度；bump：推车几秒颠一次；thief：三花几秒伸一次爪
  const LEVELS = [
    { name: '馒头', want: { lava: 1 }, time: 30, skin: 1.00, thin: 0.00, mix: ['lava', 'mantou', 'mantou', 'mantou'], tip: '按住越久，按得越深' },
    { name: '豆沙', want: { lava: 1 }, time: 22, skin: 1.00, thin: 0.00, mix: ['lava', 'dousha', 'dousha', 'charsiu', 'mantou'], tip: '皮下面透什么颜色？' },
    { name: '奶黄', want: { lava: 1 }, time: 20, skin: 0.95, thin: 0.00, mix: ['lava', 'naihuang', 'naihuang', 'charsiu', 'dousha', 'mantou'], tip: '奶黄也是黄的，可它不晃' },
    { name: '灌汤', want: { lava: 1 }, time: 20, firm: 0.05, skin: 0.62, thin: 0.03, mix: ['lava', 'soup', 'soup', 'naihuang', 'naihuang', 'charsiu'], tip: '灌汤包也晃，可它不黄' },
    { name: '点单', want: { lava: 1, charsiu: 1 }, time: 24, firm: 0.07, skin: 0.56, thin: 0.04, mix: ['lava', 'charsiu', 'soup', 'soup', 'naihuang', 'dousha', 'mantou'], tip: '看单上菜，别拿错' },
    { name: '三花', want: { lava: 1 }, time: 22, firm: 0.08, skin: 0.52, thin: 0.05, thief: 2.6, mix: ['lava', 'lava', 'soup', 'soup', 'naihuang', 'naihuang', 'charsiu'], tip: '三花来偷了，拍它爪子' },
    { name: '转台', want: { lava: 2 }, time: 26, firm: 0.08, skin: 0.50, thin: 0.05, spin: 0.42, mix: ['lava', 'lava', 'soup', 'soup', 'naihuang', 'naihuang', 'charsiu', 'mantou'], tip: '转台转起来了，戳过哪只要记住' },
    { name: '推车', want: { lava: 1, dousha: 1 }, time: 26, firm: 0.10, skin: 0.48, thin: 0.06, bump: 3.0, mix: ['lava', 'dousha', 'soup', 'soup', 'soup', 'naihuang', 'naihuang', 'charsiu'], tip: '推车要颠了，听见响就松手' },
    { name: '厚皮', want: { lava: 1 }, time: 24, firm: 0.10, skin: 0.14, thin: 0.06, mix: ['lava', 'soup', 'soup', 'soup', 'naihuang', 'naihuang', 'naihuang', 'charsiu'], tip: '看不见颜色了，流沙晃得最慢' },
    { name: '全来', want: { lava: 2, charsiu: 1 }, time: 40, firm: 0.11, skin: 0.44, thin: 0.06, spin: -0.34, bump: 5.2, thief: 4.2, mix: ['lava', 'lava', 'lava', 'charsiu', 'charsiu', 'soup', 'soup', 'naihuang'], tip: '最后一笼，全来了' },
  ];
  const HEARTS = 3, PRESS_TAU = 0.75, SLOSH_FROM = 0.28, WEAR = 0.045, JOLT = 0.45, BUMP_WARN = 0.8, BUMP_LEN = 1.0, REACH = 1.8, TREAT = 5;
  function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const depthAt = (held) => 1 - Math.exp(-Math.max(0, held) / PRESS_TAU);
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const glowAt = (bun, d, skin) => (KINDS[bun.kind].glow ? smooth(0.22 + (bun.firm || 0), 0.60 + (bun.firm || 0), d) * skin : 0);
  const sloshAt = (bun, d) => Math.max(0, d - SLOSH_FROM - (bun.firm || 0)) * KINDS[bun.kind].slosh;
  const strainAt = (bun, d) => smooth(bun.burst - 0.13, bun.burst, d);
  // 松手 t 秒后：skin 是谁都有的表皮一弹，fill 是馅自己晃，dent 是坑还剩多深
  function ring(bun, d, t) {
    const K = KINDS[bun.kind], w = 2 * Math.PI * K.hz;
    const skin = 0.5 * d * Math.exp(-13 * t) * Math.cos(2 * Math.PI * 6 * t);
    const fill = K.zeta < 1 ? sloshAt(bun, d) * Math.exp(-K.zeta * w * t) * Math.sin(w * Math.sqrt(1 - K.zeta * K.zeta) * t) : 0;
    const back = K.zeta >= 1 ? Math.exp(-t / 0.9) : Math.exp(-t / 0.07);
    return { skin, fill, dent: d * (K.leave + (1 - K.leave) * back) };
  }
  function create(seed, from) {
    const r = rng(seed == null ? 1 : seed);
    const g = { level: from || 0, hearts: HEARTS, score: 0, phase: 'play', buns: [], need: {}, left: 0, burstCount: 0, wrongCount: 0, coldCount: 0, stolenCount: 0, shooCount: 0, pokeCount: 0, last: -1, press: null, angle: 0, bumpT: 0, thief: null, thiefT: 0 };
    const L = () => LEVELS[g.level], alive = (b) => !b.gone && !b.popped;
    g.deal = function () {
      const mix = L().mix.slice();
      for (let i = mix.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; }
      g.buns = mix.map((kind) => { const b = KINDS[kind].burst; return { kind, burst: b[0] + (b[1] - b[0]) * r() - (kind === 'lava' || kind === 'soup' ? L().thin : 0), firm: L().firm || 0, pokes: 0, gone: false, popped: false, scar: 0 }; });
      g.need = Object.assign({}, L().want); g.left = L().time; g.last = -1; g.press = null; g.phase = 'play'; g.angle = 0; g.bumpT = 0; g.thief = null; g.thiefT = L().thief ? L().thief * 0.75 : 0;
    };
    g.needLeft = () => Object.values(g.need).reduce((a, b) => a + b, 0);
    // 单还上得齐吗：要的那种还剩的只数够不够
    const short = () => Object.keys(g.need).some((k) => g.buns.filter((b) => alive(b) && b.kind === k).length < g.need[k]);
    // 推车：warn 是快颠了，on 是正在颠
    g.bump = function () { const B = L().bump; if (!B) return { warn: 0, on: 0 }; const t = g.bumpT % B; return { warn: t > B - BUMP_WARN ? (t - B + BUMP_WARN) / BUMP_WARN : 0, on: g.bumpT >= B && t < BUMP_LEN ? 1 - t / BUMP_LEN : 0 }; };
    g.down = function (i) { const b = g.buns[i]; if (g.phase !== 'play' || g.press || !b || !alive(b)) return false; g.press = { i, held: 0, depth: 0 }; b.pokes++; g.pokeCount++; g.last = i; return true; };
    g.up = function () {
      const p = g.press; if (!p) return null; g.press = null; const b = g.buns[p.i];
      if (p.depth > 0.35) b.burst -= WEAR; b.scar = Math.max(b.scar, p.depth * KINDS[b.kind].leave);
      return { i: p.i, depth: p.depth, kind: b.kind };
    };
    const hurt = () => { g.hearts--; g.phase = g.hearts <= 0 ? 'over' : short() ? 'redo' : 'play'; };
    g.shoo = function () { if (g.phase !== 'play' || !g.thief) return false; g.thief = null; g.shooCount++; g.thiefT = L().thief * (0.8 + r() * 0.4); return true; };
    g.tick = function (dt) {
      if (g.phase !== 'play') return null;
      const before = g.bump().on; g.bumpT += dt; const jolt = g.bump().on > before; if (L().spin) g.angle += L().spin * dt;
      if (g.press) {
        const p = g.press, b = g.buns[p.i]; p.held += dt + (jolt ? JOLT : 0); p.depth = depthAt(p.held);
        if (p.depth >= b.burst) { b.popped = true; g.press = null; g.burstCount++; const needed = g.need[b.kind] > 0; hurt(); return { type: 'burst', i: p.i, kind: b.kind, needed }; }
      }
      if (L().thief) {
        if (!g.thief) { g.thiefT -= dt; if (g.thiefT <= 0) { const c = g.buns.map((b, i) => i).filter((i) => alive(g.buns[i])); const good = c.filter((i) => g.need[g.buns[i].kind] > 0), from = good.length && r() < 0.6 ? good : c; if (from.length) g.thief = { i: from[Math.floor(r() * from.length)], t: 0 }; } }
        else if (!alive(g.buns[g.thief.i])) g.thief = null;
        else if ((g.thief.t += dt / REACH) >= 1) {
          const i = g.thief.i, b = g.buns[i]; g.thief = null; g.thiefT = L().thief * (0.8 + r() * 0.4); b.gone = true; g.stolenCount++; if (g.press && g.press.i === i) g.press = null; if (g.last === i) g.last = -1;
          const bad = short(); if (bad) hurt(); return { type: 'stolen', i, kind: b.kind, bad };
        }
      }
      g.left -= dt;
      if (g.left <= 0) { g.left = 0; g.press = null; g.coldCount++; g.hearts--; g.phase = g.hearts <= 0 ? 'over' : 'redo'; return { type: 'cold' }; }
      return jolt ? { type: 'jolt' } : null;
    };
    g.pick = function (i) {
      const b = g.buns[i]; if (g.phase !== 'play' || g.press || !b || !alive(b) || !b.pokes) return null;
      b.gone = true; g.last = -1;
      if (!(g.need[b.kind] > 0)) { g.wrongCount++; hurt(); return { type: 'wrong', i, kind: b.kind }; }
      g.need[b.kind]--; const pts = Math.max(20, 60 + Math.round(g.left * 3) + g.level * 10 - Math.max(0, b.pokes - 2) * 10); g.score += pts; let treat = false;
      if (!g.needLeft()) { g.phase = g.level === LEVELS.length - 1 ? 'won' : 'next'; if (g.phase === 'next' && g.level + 1 === TREAT && g.hearts < HEARTS) { g.hearts++; treat = true; } }
      return { type: 'right', i, kind: b.kind, pts, done: g.phase !== 'play', treat };
    };
    g.next = function () { if (g.phase === 'next') { g.level++; g.deal(); } else if (g.phase === 'redo') g.deal(); };
    g.deal(); return g;
  }
  return { KINDS, LEVELS, HEARTS, REACH, create, rng, depthAt, glowAt, sloshAt, strainAt, ring };
});
