// Rules, music sync and difficulty checks for 年兽三关. Thresholds come from SPEC.md and are measured on real simulated rounds.
const test = require('node:test'), assert = require('node:assert/strict');
const { rules } = require('../tests/load.cjs');
const { runA, runB, runC, SEEDS, median } = require('./bots.cjs');
const { CoreA, CoreB, CoreC } = rules();
const H = 700;

const cache = {};
const scores = (lv, kind, opt) => { const k = lv + kind + JSON.stringify(opt || {}); return cache[k] || (cache[k] = SEEDS.map(s => ({ A: runA, B: runB, C: runC })[lv](kind, s, opt))); };

test('spec 1: each level lasts 30-45 s', () => {
  for (const [name, Core] of [['A', CoreA], ['B', CoreB], ['C', CoreC]]) {
    const g = Core(1, H);
    assert.ok(g.end >= 30 && g.end <= 45, `level ${name} lasts ${g.end.toFixed(1)} s, outside 30-45 s`);
  }
});

test('spec 2: level 1 notes sit on the drum, not an even beat; heavy notes are the big gong', () => {
  const g = CoreA(1, H), notes = g.notes;
  assert.equal(notes.length, 73); assert.equal(notes.filter(n => n.acc).length, 21);
  const gaps = notes.slice(1).map((n, i) => n.t - notes[i].t);
  assert.ok(Math.min(...gaps) >= 0.2, `two notes only ${Math.min(...gaps).toFixed(3)} s apart: too tight to tap`);
  assert.ok(new Set(gaps.map(x => x.toFixed(3))).size >= 4, 'notes are evenly spaced: the chart is a metronome, not a drum part');
  for (const n of notes) {
    const m = g.music.find(m => Math.abs(m.t - n.t) < 1e-6 && (m.k === 'd' || m.k === 'K'));
    assert.ok(m, `note at ${n.t.toFixed(2)} s has no drum under it`);
    assert.equal(m.k === 'K', n.acc, `note at ${n.t.toFixed(2)} s: heavy note and big gong disagree`);
  }
});

test('spec 3: level 2 nian obeys the music: gong = flinch, small gong = turn, cymbal roll then dash', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const g = CoreB(seed, H), dt = 1 / 120; let flinches = 0, dashes = 0, turns = 0, lastVx = g.nian.vx;
    const at = (k, t) => g.music.some(m => m.k === k && Math.abs(m.t - t) < dt * 1.5);
    while (!g.over) {
      const before = g.speed(); g.step(dt); const t = g.t, n = g.nian;
      if (g.speed() === 0 && before > 0) { flinches++; assert.ok(at('K', t), `seed ${seed}: nian stopped at ${t.toFixed(2)} s with no gong`); }
      if (n.dash > 0 && before > 0 && g.speed() > before * 1.5) {
        dashes++; assert.ok(at('d', t), `seed ${seed}: dash at ${t.toFixed(2)} s with no drum`);
        assert.ok(g.music.some(m => m.k === 'c' && t - m.t > 0.05 && t - m.t < 0.4), `seed ${seed}: dash at ${t.toFixed(2)} s with no cymbal roll before it`);
      }
      if (Math.sign(n.vx) !== Math.sign(lastVx) && n.x > 51 && n.x < 309) { turns++; assert.ok(at('t', t), `seed ${seed}: turned at ${t.toFixed(2)} s with no small gong`); }
      lastVx = n.vx;
    }
    assert.ok(flinches >= 17, `seed ${seed}: only ${flinches} flinches in 18 bars`);
    assert.ok(turns >= 3, `seed ${seed}: only ${turns} turns`);
    if (seed <= 3) assert.ok(dashes + turns >= 6, `seed ${seed}: the nian barely changes its walk`);
  }
});

test('spec 4: level 3 claws and sweeps land on a gong hit, warned by the small gong 1.25-1.5 beats before', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const g = CoreC(seed, H), dt = 1 / 120, seen = new Set(); g.down(180, 500);
    g.lives = 1e9; // a torch that never dies, so the whole attack plan plays out
    let strikes = 0;
    while (!g.over && g.t < g.end) {
      g.step(dt);
      for (const h of g.haz) if (h.k !== 'rock' && !seen.has(h)) {
        seen.add(h); const land = h.t0 + h.warn; strikes++;
        assert.ok(h.warn >= 0.6 && h.warn <= 0.76, `seed ${seed}: warning ${h.warn.toFixed(2)} s is outside 1.25-1.5 beats`);
        assert.ok(g.music.some(m => m.k === 't' && Math.abs(m.t - h.t0) < 1e-6), `seed ${seed}: warning at ${h.t0.toFixed(2)} s with no small gong`);
        assert.ok(g.music.some(m => m.k === (h.k === 'claw' ? 'K' : 'S') && Math.abs(m.t - land) < 1e-6), `seed ${seed}: ${h.k} lands at ${land.toFixed(2)} s with no gong hit`);
        assert.ok(Math.abs(land / 0.25 - Math.round(land / 0.25)) < 1e-6, `seed ${seed}: ${h.k} lands off the eighth-note grid`);
      }
    }
    assert.ok(strikes >= 6, `seed ${seed}: only ${strikes} claws or sweeps seen before the round ended`);
  }
});

test('spec 5: the same seed replays the same round', () => {
  for (const run of [runA, runB, runC]) {
    const a = run('careful', 9), b = run('careful', 9);
    assert.deepEqual([a.score, JSON.stringify(a.stats)], [b.score, JSON.stringify(b.stats)]);
  }
});

test('spec 6: careful play scores at least twice what random mashing does, on every level (20 seeds each)', () => {
  for (const lv of ['A', 'B', 'C']) {
    const r = median(scores(lv, 'random').map(g => g.score)), c = median(scores(lv, 'careful').map(g => g.score));
    assert.ok(c >= 2 * Math.max(r, 1), `level ${lv}: careful median ${c} is not 2x random median ${r}`);
  }
});

test('spec 7: no level is a free win or hopeless: sloppier timing scores less, random still scores on 2 and 3', () => {
  const tight = median(scores('A', 'careful').map(g => g.score)), loose = median(scores('A', 'careful', { sd: 0.06 }).map(g => g.score));
  assert.ok(loose < tight * 0.85, `level 1: 60 ms timing error scores ${loose}, barely below 35 ms ${tight}; timing does not matter`);
  assert.ok(loose > 0, 'level 1: 60 ms timing error scores nothing');
  assert.ok(median(scores('B', 'random').map(g => g.score)) > 0, 'level 2: random flicks never hit: nothing to learn from');
  const survived = scores('C', 'careful').filter(g => g.lives > 0).length;
  assert.ok(survived >= 10 && survived <= 20, `level 3: careful dodger survives ${survived}/20`);
  const randomTime = median(scores('C', 'random').map(g => g.t));
  assert.ok(randomTime < 25, `level 3: random dragging survives a median ${randomTime.toFixed(1)} s: no threat`);
  assert.ok(scores('C', 'random').some(g => g.lives <= 0), 'level 3: random dragging never loses all three lives');
});
