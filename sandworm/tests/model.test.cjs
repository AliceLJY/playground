'use strict';
// 地面、虫身中线、驱动相位三个纯函数：X 光的「地下」判断和地形网格用的是同一个地面；虫子始终一半在地下一半在地上；
// 参考姿态是一条直线、整条在地面以上；24 组驱动任何时刻都同时处在四个相位。
const test = require('node:test');
const assert = require('node:assert/strict');
const { ground, wormAt, phase, shaderGround, RINGS } = require('./lib.cjs');

const TIMES = Array.from({ length: 400 }, (_, i) => 15 + i * 0.73); // 页面从 time = 15 起播，采样约 5 分钟

test('1 X 光着色器的地面与 JS 地面是同一个函数（地形网格、注释遮挡都用 JS 这份）', () => {
  let worst = 0;
  for (let x = -190; x <= 190; x += 7.3) for (let z = -190; z <= 190; z += 6.1) worst = Math.max(worst, Math.abs(shaderGround(x, z) - ground(x, z)));
  assert.ok(worst < 1e-9, `两份地面公式差了 ${worst}：X 光会在错误的高度切开虫身`);
  // 地面起伏有界，否则地形网格和雾都要重调
  let hi = -1e9, lo = 1e9;
  for (let x = -190; x <= 190; x += 3) for (let z = -190; z <= 190; z += 3) { const g = ground(x, z); hi = Math.max(hi, g); lo = Math.min(lo, g); }
  assert.ok(hi <= 2.5 && lo >= -2.5, `地面起伏 ${lo.toFixed(2)}..${hi.toFixed(2)} 超出 ±2.5`);
});

test('2 正常游动：任何时刻都有节在地下（X 光有东西看）也有节在地上（不整条埋掉）', () => {
  let fewest = RINGS, most = 0;
  for (const t of TIMES) {
    let under = 0;
    for (let n = 0; n < RINGS; n++) { const r = wormAt(n / (RINGS - 1), t, 0); if (r.y < ground(r.x, r.z)) under++; }
    fewest = Math.min(fewest, under); most = Math.max(most, under);
  }
  assert.ok(fewest >= 5, `有时刻只剩 ${fewest} 节在地下，X 光几乎看不到东西`);
  assert.ok(most <= RINGS - 5, `有时刻 ${most}/${RINGS} 节在地下，整条几乎埋没`);
  assert.ok(most - fewest >= 5, '埋深不随时间变，虫子像是没在动');
});

test('3 参考姿态：一条直线、等距、整条（连半径）在地面以上；尾细身粗', () => {
  const pts = Array.from({ length: RINGS }, (_, n) => wormAt(n / (RINGS - 1), 37.2, 1));
  for (const [n, r] of pts.entries()) {
    assert.ok(Math.abs(r.z) < 1e-12, `第 ${n} 节偏出直线`);
    assert.ok(Math.abs(r.y - pts[0].y) < 1e-12, `第 ${n} 节高度不一`);
    assert.ok(r.y - r.radius > ground(r.x, r.z), `参考姿态第 ${n} 节埋进地里`);
    if (n) assert.ok(Math.abs(r.x - pts[n - 1].x - 60 / (RINGS - 1)) < 1e-9, `第 ${n} 节间距不均`);
    if (n) assert.ok(r.radius >= pts[n - 1].radius - 1e-12, `参考姿态第 ${n} 节比前一节细`);
  }
  assert.ok(pts[RINGS - 1].radius / pts[0].radius > 2.5, '尾部没有收细');
  // 正常游动时半径的起伏很小（±2.4%），不会把装甲撑裂
  for (const t of TIMES.slice(0, 50)) for (let n = 0; n < RINGS; n++) {
    const a = wormAt(n / (RINGS - 1), t, 0).radius, b = wormAt(n / (RINGS - 1), t, 1).radius;
    assert.ok(Math.abs(a / b - 1) <= 0.0241, `第 ${n} 节半径起伏 ${(a / b - 1) * 100}% 过大`);
  }
});

test('4 驱动相位：值在 [0,4) 对应四句说明；24 组任何时刻四个相位都有（行波）；暂停即不变', () => {
  for (const t of TIMES) {
    const seen = new Set();
    for (let r = 0; r < 24; r++) {
      const p = phase(t, r);
      assert.ok(p >= 0 && p < 4, `t=${t} 第 ${r} 组相位 ${p} 超出 [0,4)，说明文字会取到 undefined`);
      seen.add(Math.floor(p));
    }
    assert.equal(seen.size, 4, `t=${t} 只有 ${seen.size} 个相位，看不出行波`);
    assert.equal(phase(t), phase(t, 23), '默认参数应是最后一组');
  }
  assert.equal(phase(20), phase(20), '同一时间相位不同：暂停时图会抖');
});
