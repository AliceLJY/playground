// Two autopilots per level, driving the real rules through down/move/up the way a finger would:
// 'careful' looks and aims (with a human-sized timing error), 'random' mashes without looking.
// Seeded, so every run of the tests sees the same rounds.
const { rules } = require('./load.cjs');
const H = 700;

function rng(s) { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = r => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283 * r()); };

// Level 1 (响): tap on the drum notes. careful misses 5% of notes and taps with a normal timing error of `sd` seconds;
// random taps anywhere at `rate` taps a second.
function runA(kind, seed, { sd = 0.035, rate = 3 } = {}) {
  const g = rules().CoreA(seed, H), r = rng(seed * 7 + 3), taps = [];
  if (kind === 'careful') { for (const n of g.notes) if (r() > 0.05) taps.push(n.t + gauss(r) * sd); }
  else { let t = 0; while (t < g.end) { t += -Math.log(1 - r()) / rate; taps.push(t); } }
  taps.sort((a, b) => a - b); let i = 0; const dt = 1 / 60;
  while (!g.over) { while (i < taps.length && taps[i] <= g.t + dt) { g.down(180, 500, taps[i]); i++; } g.step(dt); }
  return g;
}

// Level 2 (红): flick red paper upward at the nian. A flick is a real down, a run of moves and an up.
function stroke(g, x0, y0, vx, vy, dur, queue, t0) {
  const n = Math.max(2, Math.round(dur * 60)); queue.push({ t: t0, f: () => g.down(x0, y0, t0) });
  for (let i = 1; i <= n; i++) { const tt = t0 + dur * i / n, x = x0 + vx * dur * i / n, y = y0 + vy * dur * i / n; queue.push({ t: tt, f: i === n ? () => g.up(x, y, tt, false) : () => g.move(x, y, tt) }); }
}
function runB(kind, seed) {
  const g = rules().CoreB(seed, H), r = rng(seed * 13 + 5), dt = 1 / 60, q = []; let next = 0.4;
  while (!g.over) {
    if (g.t >= next && !g.touch) {
      const t0 = g.t;
      if (kind === 'careful') { // watches the nian, waits for the lantern to clear, aims ahead of where it will be
        const x0 = 140 + r() * 80, y0 = H - 150 + r() * 30, sp = 1100 + r() * 150, n = g.nian, dur = 0.12, dir = Math.sign(n.vx), nsp = g.speed();
        let tx = n.x, tt = 0;
        for (let k = 0; k < 4; k++) { const relx = tx - x0, rely = n.y - (y0 - sp * dur); tt = dur + Math.hypot(relx, rely) / sp + 0.09; tx = Math.max(50, Math.min(310, n.x + dir * nsp * tt)); }
        const ang = Math.atan2(n.y - (y0 - sp * dur * 0.5), tx - x0) + gauss(r) * 0.035, L = g.lamp; let blocked = false;
        if (L) for (let k = 0; k < 20; k++) { const yy = y0 + (n.y - y0) * k / 20, xx = x0 + (tx - x0) * k / 20, tl = (y0 - yy) / sp; if (Math.abs(xx - (L.x + L.vx * tl)) < L.w / 2 + 20 && Math.abs(yy - L.y) < L.h / 2 + 20) blocked = true; }
        if (blocked) next = g.t + 0.1;
        else { const vx = Math.cos(ang) * sp, vy = Math.sin(ang) * sp; stroke(g, x0 - vx * dur, y0 - vy * dur, vx, vy, dur, q, t0); next = g.t + 0.45 + r() * 0.3; }
      } else { // flings anywhere upward-ish, fast and often, never looks
        const x0 = 30 + r() * 300, y0 = H * 0.5 + r() * (H * 0.45), ang = -Math.PI / 2 + (r() - 0.5) * 2.2, sp = 200 + r() * 1500, dur = 0.05 + r() * 0.15;
        stroke(g, x0, y0, Math.cos(ang) * sp, Math.sin(ang) * sp, dur, q, t0); next = g.t + dur + 0.05 + r() * 0.25;
      }
    }
    q.sort((a, b) => a.t - b.t); while (q.length && q[0].t <= g.t + dt) q.shift().f();
    g.step(dt);
  }
  return g;
}

// Level 3 (火): drag the torch away from claws, sweeps and rocks. careful re-looks every 0.15 s and drags at most `speed` px/s;
// random drags to a new random spot every 0.3-0.9 s.
function danger(g, x, y, look) {
  let d = 0;
  for (const h of g.haz) {
    if (h.k === 'rock') { const ty = (y - h.y) / h.vy; if (ty > -0.05 && ty < look && Math.abs(h.x - x) < h.s / 2 + 11 + 14) d += 100; }
    else { const left = h.warn + h.act - (g.t - h.t0); if (left <= 0) continue; const inside = h.k === 'claw' ? Math.abs(x - h.x) < h.w / 2 + 21 : Math.abs(y - h.y) < h.h / 2 + 21; if (inside) d += 100; }
  }
  return d;
}
function runC(kind, seed, { speed = 650 } = {}) {
  const g = rules().CoreC(seed, H), r = rng(seed * 31 + 7), dt = 1 / 60; let tgt = { x: g.p.x, y: g.p.y }, retarget = 0, seen = 0;
  g.down(200, 500);
  while (!g.over) {
    if (kind === 'careful') {
      if (g.t >= seen) {
        seen = g.t + 0.15; let best = null, bc = 1e9;
        for (let x = 20; x <= 340; x += 20) for (let y = g.top + 20; y <= g.bot - 20; y += 20) {
          const dist = Math.hypot(x - g.p.x, y - g.p.y), reach = dist / speed; let c = danger(g, x, y, 1.2) + dist * 0.15;
          for (let k = 1; k < 4; k++) c += danger(g, g.p.x + (x - g.p.x) * k / 4, g.p.y + (y - g.p.y) * k / 4, 0.6) * 0.5;
          for (const pk of g.picks) if (Math.hypot(pk.x - x, pk.y - y) < 20 && g.t + reach < pk.t0 + pk.life) c -= 40;
          if (Math.abs(x - 180) > 140 || y > g.bot - 40) c += 8;
          if (c < bc) { bc = c; best = { x, y }; }
        }
        tgt = best;
      }
    } else if (g.t >= retarget) { tgt = { x: 20 + r() * 320, y: g.top + 20 + r() * (g.bot - g.top - 40) }; retarget = g.t + 0.3 + r() * 0.6; }
    const dx = tgt.x - g.p.x, dy = tgt.y - g.p.y, d = Math.hypot(dx, dy), m = Math.min(d, speed * dt);
    if (d > 0.5) g.move(g.drag.x + dx / d * m, g.drag.y + dy / d * m);
    g.step(dt);
  }
  return g;
}

const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);
const median = a => { const b = [...a].sort((x, y) => x - y); return b.length % 2 ? b[b.length >> 1] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2; };
module.exports = { runA, runB, runC, SEEDS, median };
