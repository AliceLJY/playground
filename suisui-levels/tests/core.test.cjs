// Rules and tuning for 碎碎平安 · 闯关版. Run in this folder: node --test tests/*.test.cjs
// Numbers checked here come from SPEC.md 6; failure messages name the rule that moved.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const fs = require('node:fs'), path = require('node:path');
const C = require('../src/core.js'), A = require('../tools/autoplay.cjs');

const SEEDS = 12;
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
function times(n, bot, pw) { const out = []; for (let s = 1; s <= SEEDS; s++) out.push(A.playLevel(n, bot, s, pw)); return out; }

test('12 levels, each with its own one-line hint (AGENTS.md: every level opens with its own line)', () => {
  assert.strictEqual(C.LEVELS.length, 12);
  const hints = C.LEVELS.map((L) => L.hint);
  assert.strictEqual(new Set(hints).size, 12, 'two levels share a hint');
  for (const L of C.LEVELS) {
    assert.ok(L.hint && Array.from(L.hint).length <= 22, `level ${L.id} hint missing or longer than 22 characters`);
    if (L.phases) assert.strictEqual(L.phases[0].hint, L.hint, `level ${L.id}: the opening line must be phase 1's line`);
    assert.ok(L.news, `level ${L.id} names nothing new`);
  }
  assert.strictEqual(new Set(C.LEVELS.map((L) => L.news)).size, 12, 'every level brings one new thing (SPEC 2)');
});

test('the gesture thresholds are the ones suisui uses', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../suisui/src/core.js'), 'utf8');
  const m = src.match(/const G=\{tapMs:(\d+),moveTol:(\d+),holdMs:(\d+),flingWindow:(\d+),flingMin:(\d+),flingMax:(\d+)/);
  assert.ok(m, 'could not read suisui thresholds');
  assert.deepStrictEqual([C.G.tapMs, C.G.moveTol, C.G.holdMs, C.G.flingWindow, C.G.flingMin, C.G.flingMax], m.slice(1).map(Number));
});

test('every break effect is a variant the vendored engine really has', () => {
  const eng = fs.readFileSync(path.join(__dirname, '../vendor/dissolve-atlas.js'), 'utf8');
  const fxs = new Set(Object.values(C.MATS).map((m) => m.fx).concat(['fling', 'snap']));
  for (const f of fxs) assert.ok(new RegExp(`(^|\\n)  ${f}: \\{|VARIANTS\\.${f} =`).test(eng), `engine has no "${f}"`);
  for (const k in C.KINDS) assert.ok(C.MATS[C.KINDS[k].mat], `${k} has no material row`);
});

test('the page loads only files from its own folder', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  for (const r of refs) assert.ok(!/^(https?:)?\/\//.test(r) && !r.startsWith('../'), `outside file: ${r}`);
  for (const f of ['game.js', 'draw.js', 'sound.js']) {
    const s = fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
    for (const m of s.matchAll(/from '([^']+)'/g)) assert.ok(m[1].startsWith('./') || m[1] === '../vendor/dissolve-atlas.js', `${f} imports ${m[1]}`);
  }
});

test('a tap hits the thing drawn on top, not the one under it', () => {
  const st = C.newLevel(10, { seed: 1 });
  st.items.length = 0;
  const under = { id: 900, kind: 'wok', x: 200, y: 300, r: 52, hp: 4, max: 4, born: 0, hitAt: -9 };
  const top = { id: 901, kind: 'greasy', x: 205, y: 292, r: 40, hp: 1, max: 1, born: 0, hitAt: -9 };
  st.items.push(under, top);
  assert.strictEqual(C.hitTest(st, 205, 292), top);
});

test('an iron wok shrugs off taps and swipes, and a full hold breaks it', () => {
  const st = C.newLevel(10, { seed: 2 }); st.items.length = 0;
  const w = { id: 950, kind: 'wok', x: 180, y: 300, r: 52, hp: 4, max: 4, born: 0, hitAt: -9 };
  st.items.push(w); C.drain(st);
  for (let i = 0; i < 3; i++) C.tap(st, 180, 300);
  C.swipe(st, [[100, 300], [260, 300]], { x: 1000, y: 0 });
  const ev = C.drain(st);
  assert.strictEqual(w.hp, 4, 'a tap or swipe hurt the wok');
  assert.ok(ev.some((e) => e.type === 'nudge'), 'three wrong tries do not bring the hint back');
  C.hold(st, 180, 300, 1); C.hold(st, 180, 300, 1);
  assert.ok(!st.items.includes(w), 'two full holds did not break a 4 hp wok');
});

test('a stroke through three or more things counts double from the third on', () => {
  const st = C.newLevel(9, { seed: 3 }); st.items.length = 0;
  for (let i = 0; i < 4; i++) st.items.push({ id: 960 + i, kind: 'sticky', x: 60 + i * 70, y: 300, r: 32, hp: 2, max: 2, born: 0, hitAt: -9 });
  C.drain(st);
  C.swipe(st, [[20, 300], [340, 300]], { x: 1200, y: 0 });
  const left = st.items.map((i) => i.hp);
  assert.deepStrictEqual(left, [1, 1], 'the first two take 1, the third and fourth break');
  assert.ok(C.drain(st).some((e) => e.type === 'combo' && e.n >= 3));
});

test('every level is cleared by both bots, and each bot actually does what the level teaches', () => {
  for (const L of C.LEVELS) {
    const pw = C.presetPowers(L.id).pw;
    for (const bot of ['precise', 'sloppy']) {
      const runs = times(L.id, bot, pw);
      assert.ok(runs.every((r) => r.done && r.t < 120), `level ${L.id} ${bot}: a run did not finish in 120 s`);
      // the fast bot must do the level's move in most runs; the slow one at least in some (SPEC 6: level 3 can still be tapped through)
      if (!L.phases) assert.ok(runs.filter((r) => r.learnedAt != null).length >= SEEDS * (bot === 'precise' ? 0.5 : 0.25), `level ${L.id} ${bot}: the level's move ("${L.learn}") happened too rarely`);
    }
  }
});

test('level length, both sides (SPEC 6: 30–50 s; tolerance 27–55 s on medians)', () => {
  for (const L of C.LEVELS) {
    const pw = C.presetPowers(L.id).pw;
    const p = med(times(L.id, 'precise', pw).map((r) => r.t)), s = med(times(L.id, 'sloppy', pw).map((r) => r.t));
    assert.ok(p >= 27, `level ${L.id}: the fast bot clears it in ${p.toFixed(1)} s, too short`);
    assert.ok(s <= 55, `level ${L.id}: the slow bot needs ${s.toFixed(1)} s, too long`);
    assert.ok(s >= p, `level ${L.id}: slow bot faster than fast bot?`);
  }
});

test('powers make you smash harder: late levels are clearly faster with them, but not trivial', () => {
  for (const n of [8, 10, 12]) {
    const withP = med(times(n, 'precise', C.presetPowers(n).pw).map((r) => r.t));
    const without = med(times(n, 'precise', {}).map((r) => r.t));
    assert.ok(withP <= without * 0.8, `level ${n}: powers save only ${(100 - 100 * withP / without).toFixed(0)}%`);
    assert.ok(withP >= without * 0.35, `level ${n}: powers make it ${(without / withP).toFixed(1)}x faster, too strong`);
  }
});

test('jumping straight to a level gives the powers a run would have had, and offers never repeat a capped power', () => {
  for (let n = 1; n <= 12; n++) { const p = C.presetPowers(n); assert.strictEqual(p.got.length, n - 1); for (const k in p.pw) assert.ok(p.pw[k] <= C.POWERS[k].cap); }
  const r = C.rng(5), pw = { heavy: 3, fuse: 2 };
  for (let i = 0; i < 50; i++) { const o = C.offer(r, pw); assert.strictEqual(new Set(o).size, o.length); assert.ok(!o.includes('heavy') && !o.includes('fuse')); }
});

test('the last level shows the worry the player wrote, and ends with a full hold', () => {
  const st = C.newLevel(12, { worry: '抢票' });
  assert.strictEqual(st.boss.text, '抢票');
  assert.strictEqual(C.LEVELS[11].phases.at(-1).need, 'hold');
  // a weak hold in the last phase does nothing but says so
  st.phase = 2; st.phaseCount = 0; C.drain(st);
  C.hold(st, st.boss.x, st.boss.y, 0.6);
  assert.ok(!st.done && C.drain(st).some((e) => e.weakCharge));
  C.hold(st, st.boss.x, st.boss.y, 1);
  assert.ok(st.done, 'a full hold did not finish it');
});
