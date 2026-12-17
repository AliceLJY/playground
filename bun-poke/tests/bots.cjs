// 模拟玩家：看到的信号带噪声，按「像不像」认馅。12-17 她第一次玩就通了旧五笼，旧模型里和她最像的是 careful（100%），
// 所以新十笼按 careful 校准：不看任何攻略的一命通关率要明显低于 100%，又不能低到劝退。
const C = require('../src/core.js');
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
const clamp01 = (x) => Math.min(1, Math.max(0, x));
// 每种馅看起来的样子：黄、红褐、暗紫、晃、晃得快
function look(kind, d, skin, firm, r, e) {
  const b = { kind, firm }, gl = C.glowAt(b, d, skin), sl = C.sloshAt(b, d), n = () => (r ? gauss(r) * e : 0);
  const hue = { lava: [1, 0, 0], naihuang: [1, 0, 0], charsiu: [0.25, 1, 0], dousha: [0, 0.35, 1], soup: [0.30, 0.22, 0], mantou: [0, 0, 0] }[kind];
  const ringy = { lava: 1, soup: 1, charsiu: 0.3, naihuang: 0.25, dousha: 0, mantou: 0 }[kind], rate = { lava: 0, soup: 1 }[kind];
  const wob = sl * ringy * 1.6, v = [gl * hue[0] + n(), gl * hue[1] + n(), gl * hue[2] + n(), wob + n(), (rate == null ? 0.5 : rate) * clamp01(wob * 2.2) + (r ? gauss(r) * e * 1.6 : 0), (kind === 'dousha' ? 0.8 * d : 0) + n()];
  return v;
}
const ALL = Object.keys(C.KINDS);
function play(style, seed, from) {
  const g = C.create(seed, from), r = C.rng(seed * 7919 + 13); let t = 0, guard = 0; const lost = {};
  const pass = (s) => { let e = null; const p0 = g.phase; for (let k = 0; k < s / 0.01; k++) {
    if (g.thief && style.shoo && g.thief.t * C.REACH > style.shoo && !g.press) g.shoo();
    if (g.press && style.wary && g.bump().warn > 0.45) return { type: 'bail' };
    const x = g.tick(0.01); t += 0.01; if (x && x.type !== 'jolt') { e = x; if (g.phase !== 'play' || x.type === 'burst') break; } } void p0; return e; };
  while (g.phase !== 'won' && g.phase !== 'over' && guard++ < 90) {
    if (g.phase === 'next' || g.phase === 'redo') { g.next(); t += 2; continue; }
    const lv = g.level, L = C.LEVELS[lv], h0 = g.hearts, kinds = ALL.filter((k) => L.mix.includes(k)), e = style.eye * (L.spin ? 1.35 : 1) * (L.bump ? 1.2 : 1), bel = g.buns.map(() => null), order = g.buns.map((_, i) => i).sort(() => r() - 0.5);
    let i = -1, rounds = 0;
    while (g.phase === 'play' && g.level === lv && rounds++ < 24) {
      const un = order.filter((k) => !bel[k] && !g.buns[k].gone && !g.buns[k].popped), known = order.filter((k) => bel[k] && !g.buns[k].gone && !g.buns[k].popped);
      let best = -1, bs = 0; for (const k of known) for (const w of Object.keys(g.need)) if (g.need[w] > 0 && bel[k][w] > bs) { bs = bel[k][w]; best = k; }
      if (style.blind) { i = un[0] != null ? un[0] : known[0]; if (i == null) break; if (g.down(i)) { pass(0.05); g.up(); pass(0.3); if (g.pick(i) == null) pass(0.2); } continue; }
      if (best >= 0 && (bs > style.sure || !un.length)) { const ok = g.buns[best].pokes || true; pass(0.35); if (g.phase !== 'play') break; if (g.last !== best && g.buns[best]) { if (g.down(best)) { pass(0.06); g.up(); } } if (ok) g.pick(best); pass(0.25); continue; }
      if (!un.length) { pass(0.5); continue; } i = un[0];
      if (style.wary && (g.bump().warn > 0 || g.bump().on > 0.2)) { pass(0.25); rounds--; if (t > 4000) break; continue; }
      if (!g.down(i)) { pass(0.1); continue; }
      const x = pass(Math.max(0.04, -0.75 * Math.log(1 - style.depth - (style.adapt || 0) * (L.firm || 0)) + gauss(r) * style.sigmaT)); if (x && x.type === 'burst') { bel[i] = {}; continue; }
      const u = g.up(); if (!u) continue; pass(style.look); if (g.phase !== 'play' || g.buns[i].gone) continue;
      const v = look(g.buns[i].kind, u.depth, L.skin, L.firm, r, e), sc = kinds.map((k) => { const m = look(k, u.depth, L.skin, L.firm), w = [1, 1, 1, 1, 0.55, 0.8]; return Math.exp(-v.reduce((a, q, j) => a + w[j] * (q - m[j]) ** 2, 0) / (2 * (e * 1.15) ** 2)) * L.mix.filter((z) => z === k).length; }), sum = sc.reduce((a, b) => a + b, 1e-9);
      bel[i] = {}; kinds.forEach((k, j) => { bel[i][k] = sc[j] / sum; });
    }
    if (g.hearts < h0) lost[lv + 1] = (lost[lv + 1] || 0) + h0 - g.hearts;
  }
  return { won: g.phase === 'won', level: g.level + 1, t, g, lost };
}
const STYLES = {
  careful: { depth: 0.47, sigmaT: 0.07, look: 0.8, eye: 0.085, sure: 0.80, shoo: 0.9, wary: true },
  deeper:  { depth: 0.47, adapt: 0.6, sigmaT: 0.07, look: 0.8, eye: 0.085, sure: 0.80, shoo: 0.9, wary: true },
  deepest: { depth: 0.47, adapt: 1.1, sigmaT: 0.07, look: 0.8, eye: 0.085, sure: 0.80, shoo: 0.9, wary: true },
  shaky:   { depth: 0.47, sigmaT: 0.15, look: 0.9, eye: 0.13,  sure: 0.75, shoo: 1.5, wary: true },
  nowary:  { depth: 0.47, sigmaT: 0.07, look: 0.8, eye: 0.085, sure: 0.80, shoo: 0.9, wary: false },
  noshoo:  { depth: 0.47, sigmaT: 0.07, look: 0.8, eye: 0.085, sure: 0.80, shoo: 0, wary: true },
  timid:   { depth: 0.22, sigmaT: 0.05, look: 0.7, eye: 0.10,  sure: 0.80, shoo: 0.9, wary: true },
  reckless:{ depth: 0.74, sigmaT: 0.10, look: 0.5, eye: 0.10,  sure: 0.80, shoo: 0.9, wary: false },
  blind:   { blind: true, shoo: 0.9 },
};
function rate(name, n = 400) {
  const o = { name, win: 0, sec: 0, level: 0, lost: {}, over: {} };
  for (let s = 1; s <= n; s++) { const x = play(STYLES[name], s); o.win += x.won / n; o.sec += x.t / n; o.level += x.level / n; for (const k in x.lost) o.lost[k] = (o.lost[k] || 0) + x.lost[k] / n; if (!x.won) o.over[x.level] = (o.over[x.level] || 0) + 1 / n; }
  return o;
}
module.exports = { play, STYLES, rate };
if (require.main === module) for (const k of Object.keys(STYLES)) { const o = rate(k), f = (m) => Array.from({ length: 10 }, (_, i) => (m[i + 1] || 0).toFixed(2)).join(' '); console.log(k.padEnd(9), '一命通关', (o.win * 100).toFixed(0).padStart(3) + '%', '秒', o.sec.toFixed(0).padStart(4), '平均到第', o.level.toFixed(1), '笼｜每笼丢的机会', f(o.lost)); }
