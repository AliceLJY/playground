'use strict';
// 后羿射日：第一关结果卡报的量和解释（2026-12-08 巡检单第 1、2 条的回归检查）。
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/physics.js');
const T = require('../src/text.js');

const landed = (weapon, power, angle) => ({ ...P.shootEarth(P.WEAPONS[weapon].max * power, angle), weapon });

test('第一关结果卡：竖直拉满要报出飞了多高（约 510 米），不能只报落点离脚下几米', () => {
  const s = landed(0, 1, Math.PI / 2);
  assert.ok(Math.abs(s.maxAlt - 0.51) < 0.02 && s.range < 0.05, `前提：竖直拉满最高 ${s.maxAlt} km、落点 ${s.range} km`);
  const text = T.l1LandedLines(s, P).join('\n');
  assert.ok(text.includes(T.fmtDist(s.maxAlt)), `结果卡没写最高 ${T.fmtDist(s.maxAlt)}：${text}`);
});

test('第一关结果卡：好弓那句解释不能和上一行报的距离打架', () => {
  // 好弓最远能射多远，从物理里算（没有空气时 45° 最远）
  const far = P.shootEarth(P.WEAPONS[0].max, Math.PI / 4).range;
  let checked = 0;
  for (const power of [0.3, 0.6, 1]) for (const deg of [10, 30, 45, 60, 80, 90, 120, 170]) {
    const s = landed(0, power, deg * Math.PI / 180);
    assert.ok(s.range <= far * 1.001, `前提：${deg}° ${power} 射程 ${s.range} 不该超过 ${far}`);
    const lines = T.l1LandedLines(s, P), text = lines.join('\n');
    assert.ok(!text.includes('几百米'), `${deg}° 力度 ${power}：写死的「几百米」会和实际距离打架：${text}`);
    assert.ok(text.includes(T.fmtDist(far)), `${deg}° 力度 ${power}：好弓的上限应写成算出来的 ${T.fmtDist(far)}：${text}`);
    assert.ok(text.includes(T.fmtDist(s.range)), `${deg}° 力度 ${power}：应报落点距离 ${T.fmtDist(s.range)}：${text}`);
    checked++;
  }
  assert.equal(checked, 24);
});

test('第一关结果卡：大炮和火箭也报最高点；贴地射出去时不写「最高 0 米」', () => {
  for (const [w, deg] of [[1, 90], [1, 45], [2, 60]]) {
    const s = landed(w, w === 2 ? 0.5 : 1, deg * Math.PI / 180);
    assert.equal(s.outcome, 'landed');
    assert.ok(T.l1LandedLines(s, P).join('\n').includes(T.fmtDist(s.maxAlt)), `武器 ${w} ${deg}° 没写最高点`);
  }
  const flat = landed(0, 1, 0.02);
  assert.ok(!/最高 0 米/.test(T.l1LandedLines(flat, P).join('\n')), '贴地那一箭不该写「最高 0 米」');
});
