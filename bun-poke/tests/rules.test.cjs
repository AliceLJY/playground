// 难度两侧都断言：仔细的人不该必赢，莽撞和乱猜的不该混过去；每个新花样都得真咬人。
const test = require('node:test'), assert = require('node:assert'), C = require('../src/core.js'), { rate } = require('./bots.cjs');
const R = {}; for (const k of ['careful', 'deeper', 'deepest', 'shaky', 'nowary', 'noshoo', 'timid', 'reckless', 'blind']) R[k] = rate(k, 300);
const pc = (k) => `${k} ${(R[k].win * 100).toFixed(0)}%`;
test('仔细戳：一命通关四成到八成半，不该必赢', () => assert.ok(R.careful.win > 0.4 && R.careful.win < 0.85, pc('careful')));
test('皮厚了肯戳深一点的更好，贪深的更差', () => { assert.ok(R.deeper.win > R.careful.win + 0.08, pc('deeper')); assert.ok(R.deepest.win < R.careful.win - 0.1, pc('deepest')); });
test('手抖的偶尔能过', () => assert.ok(R.shaky.win > 0.02 && R.shaky.win < 0.35, pc('shaky')));
test('不敢戳、狠戳、乱猜都混不过去', () => { for (const k of ['timid', 'reckless', 'blind']) assert.ok(R[k].win < 0.02, pc(k)); });
test('颠的时候不松手会吃亏，不赶三花会吃亏', () => { assert.ok(R.nowary.win < R.careful.win - 0.08, pc('nowary')); assert.ok(R.noshoo.win < R.careful.win - 0.05, pc('noshoo')); });
test('每笼都凑得齐单子，按破的深度都在设计范围里', () => { for (let s = 1; s < 60; s++) for (let l = 0; l < C.LEVELS.length; l++) { const g = C.create(s, l); for (const k in g.need) assert.ok(g.buns.filter((b) => b.kind === k).length >= g.need[k]); for (const b of g.buns) if (b.kind !== 'lava') assert.ok(b.burst > 0.6, b.kind); else assert.ok(b.burst > 0.5 && b.burst < 0.75); } });
test('三花得手：包子没了；偷的是非要不可的那只才扣机会', () => { let bad = 0, ok = 0; for (let s = 1; s < 200; s++) { const g = C.create(s, 9), h = g.hearts; for (let k = 0; k < 2000; k++) { const e = g.tick(0.01); if (e && e.type === 'stolen') { assert.ok(g.buns[e.i].gone); assert.strictEqual(g.hearts, e.bad ? h - 1 : h); e.bad ? bad++ : ok++; break; } } } assert.ok(ok > 20, `没扣 ${ok} 次，扣 ${bad} 次`); });
