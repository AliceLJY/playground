// 自动玩家：五种人从头玩到尾。 node tools/autoplay.cjs [每种局数=200]
// 每一局都重新载入规则，种子固定，所以结果可复现。
const fs = require('node:fs'), path = require('node:path');
const SRC = fs.readFileSync(path.join(__dirname, '../src/rules.js'), 'utf8');
const load = () => { const m = { exports: {} }; new Function('module', SRC)(m); return m.exports; };
let R = 1; const r = () => { R = (R * 16807) % 2147483647; return R / 2147483647; }; const reseed = n => { R = n; };
// re 反应时间(秒)，hz 每秒点几下，err 失手率
const PLAYERS = { 熟手: { re: .35, hz: 6.5, err: .03 }, 普通: { re: .55, hz: 5, err: .15 }, 手残: { re: .8, hz: 3.8, err: .4 }, 乱点: { chaos: 1 }, 不动: { idle: 1 } };
function play(g, p) {
  const { G, In } = g; let next = 0, tgt = 0, seen = null, dec = 0, n = 0; const H = g.getH(); In.reset();
  while (!G.scene.fin && G.name !== 'fail' && n < 60 * 400) {
    const S = G.scene;
    if (p.chaos) { if (r() < .2) { if (In.hold) In.up(1); else In.down(1, r() * 390, r() * H); } if (In.hold) In.move(1, r() * 390, r() * H); }
    else if (!p.idle) {
      if (G.name === 'walk') { if (!In.hold) In.down(1, 195, 700); const b = S.n.find(b => !b.done && b.T - G.t < 1.1); if (b && b !== seen && b.T - G.t < 1.1 - p.re) { seen = b; tgt = r() < p.err ? b.x + b.s * .5 : (b.x ? -Math.sign(b.x) * 1.2 : -b.s * 1.15); } In.dx += Math.max(-16, Math.min(16, (tgt - S.tx) / .0165)); }
      else if (G.name === 'surge') { if (G.k % 24 === 0 && G.t < 2 + p.re * 3) In.down(1, 100, 700); if (In.hold) In.move(1, 100 + (G.k % 24) * 12, 680); if (G.k % 24 === 16 || G.t > 2 + p.re * 3) In.up(1); }
      else if (G.name === 'bikes') { if (S.st === 'pick' && S.q > p.re * 60 + 14) { const c = S.b.filter(b => !b.st && (r() < p.err * 1.4 || !['seat', 'chain', 'flat'].includes(b.k))); if (c.length) { const q = S.pos(c[Math.floor(r() * c.length)].i); In.down(1, q.x, q.y - 20); In.up(1); } } }
      else if (G.name === 'ride') { const b = g.BUMPS[S.bi], gap = b === undefined ? 9 : (b - S.d) / S.v; if (gap < .95) { if (!dec) dec = r() < p.err ? 9 : p.re * .75 + .1; } else dec = 0; if (n >= next && !(gap < .95 - dec)) { const s = r() < p.err * .3 ? S.last : -(S.last || 1); In.down(1, 195 + s * 66, 760); In.up(1); next = n + 60 / p.hz; } }
      else if (G.name === 'lobby' && S.st === 'watch') { if (S.q === Math.round((p.re + 1.1) * 60) || (S.round === 3 && S.q > 60)) { const al = [0, 1, 2].filter(i => !S.dead[i]); const i = r() < p.err * .8 ? al[Math.floor(r() * al.length)] : S.win; In.down(1, g.LX[i], 400); In.up(1); } }
      else if (G.name === 'stairs') { if (n >= next) { In.down(1, 195, 600); In.up(1); next = n + 60 / p.hz; } }
      else if (In.hold) In.up(1);
    }
    g.step(); n++;
  }
  return { end: G.name, kind: G.scene.kind, sec: n / 60, lv: G.level, food: G.food.join(''), stars: G.stars };
}
const fresh = (i, H) => { const g = load(); g.setSize(H || [844, 664, 780][i % 3], 0); g.go('title'); reseed(i * 7919 + 1); g.G.fixSeed = i + 1; g.G.demo = false; g.newRun(1); g.go('intro'); return g; };
function batch(name, N, onRun) {
  const p = PLAYERS[name], out = { win: 0, N, secs: [], total: [], cont: 0, fails: {} };
  for (let i = 0; i < N; i++) {
    const g = fresh(i); let o = play(g, p), all = o.sec; if (o.end === 'end') { out.win++; out.secs.push(o.sec); } else { const k = '第' + o.lv + '关' + (o.kind === 'late' ? '迟到' : '早餐没了'); out.fails[k] = (out.fails[k] || 0) + 1; }
    onRun && onRun(g, o, 0); let tries = 0;
    while (o.end === 'fail' && tries++ < (p.idle ? 2 : 30)) { for (let j = 0; j < 130; j++) g.step(); const b = g.G.btns[0]; g.In.reset(); g.In.down(1, b.x + 30, b.y + 20); g.step(); g.In.up(1); onRun && onRun(g, o, 1); o = play(g, p); all += o.sec; }
    if (o.end === 'end') { out.cont++; out.total.push(all); } onRun && onRun(g, o, 2);
  }
  const med = a => a.length ? a.sort((x, y) => x - y)[a.length >> 1] : null; out.med = med(out.secs); out.medTotal = med(out.total); return out;
}
module.exports = { load, play, batch, fresh, PLAYERS, reseed };
if (require.main === module) for (const k of Object.keys(PLAYERS)) { const o = batch(k, k === '不动' ? 10 : +process.argv[2] || 200), f = v => v === null ? '-' : v.toFixed(0) + ' 秒'; console.log(k, `一次通关 ${o.win}/${o.N}`, `中位 ${f(o.med)}`, `接着来后通关 ${o.cont}/${o.N}`, `总中位 ${f(o.medTotal)}`, JSON.stringify(o.fails)); }
