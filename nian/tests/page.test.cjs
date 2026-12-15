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

// into level 1, past the opening card, with the music running
function intoLevel1(P, t = 1) { P.frame(); P.fire('pointerdown', 180, 500); P.fire('pointerup', 180, 500); let f = 0; while (!(P.G.run.phase === 'play' && P.G.run.lv.t >= t) && f++ < 600) P.frame(); return P.G.run.lv; }
const frames = (P, n) => { for (let i = 0; i < n; i++) P.frame(); };

test('page 5: when the sound is interrupted mid-level the level waits for it, and the tap that brings it back is not judged', () => {
  const P = page({ audio: true }), lv = intoLevel1(P), t0 = lv.t;
  P.ac().suspend(); frames(P, 180);
  assert.ok(lv.t - t0 < 0.05, `the level ran on ${(lv.t - t0).toFixed(2)} s in silence while the sound was interrupted`);
  P.fire('pointerdown', 180, 500); P.fire('pointerup', 180, 500);
  assert.equal(P.ac().state, 'running', 'a tap did not bring the sound back');
  assert.equal(lv.stats.extra, 0, 'the tap that woke the sound was judged as a stray tap');
  const t1 = lv.t; frames(P, 60);
  assert.ok(Math.abs(lv.t - t1 - 1) < 0.1, `after the sound came back the level moved ${(lv.t - t1).toFixed(2)} s in 1 s`);
  assert.deepEqual(P.errors, []);
});

test('page 6: when the page is hidden the sound is paused, and both go on together when it is shown again', () => {
  const P = page({ audio: true }), lv = intoLevel1(P);
  P.hide(true); assert.equal(P.ac().state, 'suspended', 'hiding the page left the music playing');
  const t0 = lv.t; frames(P, 120); assert.ok(lv.t - t0 < 0.05, 'the level moved while the page was hidden');
  P.hide(false); assert.equal(P.ac().state, 'running', 'showing the page again did not resume the sound');
  frames(P, 60); assert.ok(Math.abs(lv.t - t0 - 1) < 0.1, `back in front the level moved ${(lv.t - t0).toFixed(2)} s in 1 s`);
});

test('page 7: sound that only arrives after a level has started joins the level where it is, without freezing it', () => {
  const P = page({ audio: true }); P.frame(); P.fire('pointerdown', 180, 500); P.fire('pointerup', 180, 500);
  frames(P, 10); P.ac().suspend();                       // no sound from the card on
  let f = 0; while (!(P.G.run.phase === 'play' && P.G.run.lv.t >= 2) && f++ < 900) P.frame();
  const lv = P.G.run.lv; assert.ok(lv && lv.t >= 2, 'with no sound the level never got going on the frame clock');
  const before = P.started(), t0 = lv.t; P.ac().resume(); frames(P, 60);
  assert.ok(lv.t - t0 > 0.8, `the level moved only ${(lv.t - t0).toFixed(2)} s in the second after the sound arrived: it froze to wait for the music`);
  assert.ok(P.started() > before, 'the rest of the music was not laid out again from where the level is');
  frames(P, 60); assert.ok(P.sounding() > 0 || P.started() > before, 'no music after the sound arrived');
  assert.deepEqual(P.errors, []);
});

test('page 8: when the torch loses its last life, that hit is still heard as the run ends', () => {
  const P = page({ audio: true }); playAll(P, { dieInC: true });
  assert.equal(P.G.mode, 'over'); assert.ok(P.G.run.lv.lives <= 0, 'the torch that never moved did not lose its three lives');
  const src = P.sources(), gong = src.filter(n => n.type === 'triangle' && n.on).map(n => n.from)[0];   // the closing gong: the triangle waves still sounding
  const hurts = src.filter(n => n.type === 'sawtooth').map(n => n.from);                                  // a hit on the torch is a sawtooth
  assert.ok(gong != null, 'no closing gong');
  assert.ok(hurts.some(t => Math.abs(t - gong) < 0.05), `the run ended at ${gong.toFixed(2)} s but the last hit sound was at ${Math.max(...hurts, -1).toFixed(2)} s: the hit that ended the run made no sound`);
  assert.deepEqual(P.errors, []);
});
