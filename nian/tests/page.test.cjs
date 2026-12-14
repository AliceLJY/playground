// Plays the whole page in a stub DOM through its real pointer listeners (pointerType 'touch'): ready screen, three levels,
// the cards between them, the end screen and 「再来」. This proves the script runs and the flow holds; it does not prove the picture is right.
const test = require('node:test'), assert = require('node:assert/strict');
const { page } = require('./load.cjs');

function playAll(P, { dieInC = false } = {}) {
  P.frame(); P.fire('pointerdown', 180, 500); P.fire('pointerup', 180, 500);
  const seen = []; let f = 0, flick = null, cDown = false;
  while (P.G.mode === 'play' && f < 60 * 200) {
    P.frame(); f++; const r = P.G.run; if (r.phase !== 'play') { cDown = false; continue; }
    const lv = r.lv, li = r.li; if (!seen.includes(li)) seen.push(li);
    if (li === 0) { const n = lv.notes.find(n => n.st === 0 && n.t <= lv.t + 0.008); if (n) { P.fire('pointerdown', 100, 620); P.fire('pointerup', 100, 620); } }
    if (li === 1) { // flick toward the nian every 0.6 s: down, 6 moves over 0.1 s, up
      if (!flick && f % 36 === 0) { flick = { k: 0 }; P.fire('pointerdown', 180, 620); }
      else if (flick) { flick.k++; const k = flick.k / 6, x = 180 + (lv.nian.x - 180) * k * 0.25, y = 620 - (620 - lv.nian.y) * k * 0.25; if (flick.k < 6) P.fire('pointermove', x, y); else { P.fire('pointerup', x, y); flick = null; } }
    }
    if (li === 2) {
      if (!cDown) { P.fire('pointerdown', 180, 500); cDown = true; }
      if (!dieInC) { const safe = !lv.haz.some(h => h.k === 'claw' && Math.abs(h.x - lv.p.x) < 50) && !lv.haz.some(h => h.k === 'sweep' && Math.abs(h.y - lv.p.y) < 45); if (!safe) P.fire('pointermove', 180 + (lv.p.x < 180 ? 40 : -40), 500 + (lv.p.y < 400 ? 30 : -30)); }
    }
  }
  return { seen, scores: P.G.run.scores };
}

for (const [label, opt, die] of [['with sound (30 ms output latency)', { audio: true, latency: 0.03 }, false], ['with no Web Audio at all', { audio: false }, true]]) {
  test(`page 1: a full run ${label} goes through all three levels to the end screen, and 「再来」 starts over`, () => {
    const P = page(opt); const r = playAll(P, { dieInC: die });
    assert.deepEqual(P.errors, []);
    assert.deepEqual(r.seen, [0, 1, 2], 'not every level was played');
    assert.equal(P.G.mode, 'over');
    assert.equal(r.scores.length, 3);
    const tot = r.scores.reduce((a, b) => a + b, 0);
    assert.equal(P.els.tot.textContent, String(tot), 'end-screen total is not the sum of the three levels');
    for (const name of ['怕响', '怕红', '怕火']) assert.ok(P.els.rows.innerHTML.includes(name), `end screen has no row for ${name}`);
    assert.ok(r.scores[0] > 0 && r.scores[1] > 0 && r.scores[2] > 0, `a scripted player scored ${JSON.stringify(r.scores)}`);
    if (opt.audio) assert.ok(P.started() > 100 && P.stopped() > 0, 'music was not scheduled, or never stopped');
    P.wait(1000); P.els.again._h.click[0]();
    assert.equal(P.G.run.li, 0); assert.notEqual(P.G.mode, 'over');
    assert.deepEqual(P.errors, []);
  });
}

test('page 2: 「再来」 ignores a tap in the first 0.7 s, so a thumb still tapping at the end does not skip the scores', () => {
  const P = page({ audio: false }); playAll(P, { dieInC: true });
  assert.equal(P.G.mode, 'over');
  P.els.again._h.click[0]();
  assert.equal(P.G.mode, 'over', 'an instant tap on 「再来」 restarted the run');
});

test('page 3: on level 3 the torch follows the finger one-to-one, at a 390x664 portrait phone size', () => {
  const P = page({ audio: true }); P.frame(); P.fire('pointerdown', 180, 500); P.fire('pointerup', 180, 500);
  let f = 0; while (!(P.G.run.phase === 'play' && P.G.run.li === 2) && f < 60 * 200) { P.frame(); f++; const r = P.G.run; if (r.phase === 'play' && r.li < 2) r.lv.t = r.lv.end; }
  assert.equal(P.G.run.li, 2);
  P.fire('pointerdown', 100, 500); const lv = P.G.run.lv, x0 = lv.p.x;
  for (let i = 1; i <= 10; i++) { P.fire('pointermove', 100 + i * 5, 500); P.frame(); }
  assert.ok(Math.abs(lv.p.x - x0 - 50) < 0.5, `torch moved ${(lv.p.x - x0).toFixed(1)} for a 50 px drag`);
  P.fire('pointercancel', 150, 500); P.fire('pointermove', 250, 500);
  assert.ok(Math.abs(lv.p.x - x0 - 50) < 0.5, 'after pointercancel the torch still follows a finger that is no longer down');
  assert.deepEqual(P.errors, []);
});

test('page 4: the closing gong after the last level is left to ring under the result page', () => {
  const P = page({ audio: true }); playAll(P);
  assert.equal(P.G.mode, 'over');
  assert.ok(P.sounding() >= 5, `only ${P.sounding()} sources still sounding as the result page appears: the gong was cut off`);
  P.wait(3000); assert.equal(P.sounding(), 0, 'something is still sounding 3 s after the run ended');
});
