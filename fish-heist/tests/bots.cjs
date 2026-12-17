// 模拟玩家：有反应时间、手速抖动、会认错机关。看每一匾丢几次机会、一命能走多远。
const C = require('../src/core.js');
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
function play(S, seed, from, only) {
  const g = C.create(seed, from), r = C.rng(seed * 7919 + 3), dt = 1 / 60, lost = {}; let t = 0, guard = 0;
  const G = (m, s) => Math.max(0.02, m + gauss(r) * s);
  while (g.phase !== 'won' && g.phase !== 'over' && guard++ < 400) {
    if (g.phase !== 'play') { if (only && g.phase === 'next') break; g.next(); t += 1.5; continue; }
    const lv = g.level, h0 = g.hearts, need = C.LEVELS[lv].need, avoid = new Set(); let alarm = -1, inner = 0;
    // 一步：推进一帧；返回 false 表示该松手（被吓到或已经出事）
    const step = (mx = 0, my = 0) => { if (g.hold && (mx || my)) g.drag(mx, my, dt); const hp = g.hearts; g.tick(dt); t += dt; if (g.granny === 'stir' || g.granny === 'stare') { if (alarm < 0) alarm = t + G(S.react, S.reactS); } else alarm = -1; if (g.hearts < hp || g.phase !== 'play' || g.level !== lv) return false; if (g.hold && alarm > 0 && t >= alarm) { g.up(); return false; } return true; };
    const rest = (s) => { for (let k = 0; k < s / dt && g.phase === 'play'; k++) step(); };
    while (g.phase === 'play' && g.level === lv && inner++ < 200) {
      if (g.got >= need && (!S.greedy || g.real() === 0)) { g.leave(); break; }
      if (g.granny !== 'sleep') { rest(0.2); continue; } if (S.calm && g.noise > S.calm) { rest(0.3); continue; }
      const c = g.fish.map((f, i) => i).filter((i) => !g.fish[i].gone && !avoid.has(i)); if (!c.length) { rest(0.5); avoid.clear(); continue; }
      const i = c[Math.floor(r() * c.length)], f = g.fish[i]; rest(G(0.25, 0.08)); if (g.phase !== 'play' || g.granny !== 'sleep') continue;
      let seen = 'none'; if (f.trap === 'zap' && r() < S.see) { seen = 'zap'; let w = 0; while (g.red(f) === false && w++ < 200) step(); while (g.red(f) && w++ < 400) step(); rest(G(S.react * 0.8, S.reactS)); if (g.granny !== 'sleep' || g.phase !== 'play') continue; }
      const d = g.down(i); if (!d || d.type === 'zap') { rest(0.4); continue; }
      let ok = true; if (S.probe && seen !== 'zap') { for (let k = 0; k < S.probe / dt && ok; k++) ok = step(); if (!ok) { g.up(); continue; } if (r() < S.see) seen = f.trap; }
      if (seen === 'fake') { g.up(); avoid.add(i); continue; }
      const kind = seen === 'glue' || f.stuck ? 'none' : seen; let k = 0, dir = 1; const base = S.speed[kind] || S.speed.none; let v = base * (1 + gauss(r) * S.speedS);
      while (g.hold && g.hold.i === i && k++ < 600) { let mx = 0, my = 0; if (f.stuck > 0 && (seen === 'glue' || k > 40)) { if (k % 9 === 0) dir = -dir; mx = dir * 1.1 * dt; } else { if (k % 12 === 0) v = base * (1 + gauss(r) * S.speedS); my = Math.max(0, v) * dt; } if (!step(mx, my)) { g.up(); break; } }
      if (g.hold) g.up(); rest(0.15);
    }
    if (g.hearts < h0) lost[lv + 1] = (lost[lv + 1] || 0) + h0 - g.hearts; if (only) break;
  }
  return { won: g.phase === 'won' || (!!only && g.phase === 'next'), level: g.level + 1, t, g, lost };
}
const sp = { none: 0.95, bell: 0.34, snap: 2.0, zap: 1.35, glue: 0.95 };
const STYLES = {
  careful: { probe: 0.36, see: 0.97, react: 0.44, reactS: 0.11, speed: sp, speedS: 0.27, calm: 0.62 },
  shaky:   { probe: 0.42, see: 0.88, react: 0.58, reactS: 0.18, speed: sp, speedS: 0.42, calm: 0.75 },
  greedy:  { probe: 0.36, see: 0.97, react: 0.44, reactS: 0.11, speed: sp, speedS: 0.27, calm: 0.62, greedy: true },
  noprobe: { probe: 0, see: 0, react: 0.44, reactS: 0.11, speed: sp, speedS: 0.27, calm: 0.62 },
  allfast: { probe: 0, see: 0, react: 0.44, reactS: 0.11, speed: { none: 2.0 }, speedS: 0.16, calm: 0.62 },
  allslow: { probe: 0, see: 0, react: 0.44, reactS: 0.11, speed: { none: 0.34 }, speedS: 0.12, calm: 0.62 },
  deaf:    { probe: 0.36, see: 0.97, react: 5, reactS: 0.01, speed: sp, speedS: 0.16, calm: 0 },
};
function rate(name, n = 300) { const o = { name, win: 0, sec: 0, level: 0, score: 0, lost: {} }; for (let s = 1; s <= n; s++) { const x = play(STYLES[name], s); o.win += x.won / n; o.sec += x.t / n; o.level += x.level / n; o.score += x.g.score / n; for (const k in x.lost) o.lost[k] = (o.lost[k] || 0) + x.lost[k] / n; } return o; }
module.exports = { play, STYLES, rate };
if (require.main === module) for (const k of Object.keys(STYLES)) { const o = rate(k), f = C.LEVELS.map((_, i) => (o.lost[i + 1] || 0).toFixed(2)).join(' '); console.log(k.padEnd(8), '一命通关', (o.win * 100).toFixed(0).padStart(3) + '%', '秒', o.sec.toFixed(0).padStart(4), '到第', o.level.toFixed(1), '匾 分', o.score.toFixed(0).padStart(5), '｜每匾丢', f); }
