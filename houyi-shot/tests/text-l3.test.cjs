'use strict';
// 后羿射日：第三关结果卡里的次数说法（2026-12-08 巡检单第 5 条的回归检查）。
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/physics.js');
const T = require('../src/text.js');


test('第三关结果卡：实际掠过几次就说几次，没满七次不能写「七次里」', () => {
  const log = n => Array.from({ length: n }, (_, i) => ({ front: i === 0 }));
  for (const stars of [0, 2]) {
    assert.ok(T.l3FlybyLine(log(7), stars).startsWith('七次里'), '满七次照旧说「七次里」');
    for (let n = 1; n < P.FLYBYS; n++) {
      const line = T.l3FlybyLine(log(n), stars);
      assert.ok(!line.includes('七次'), `只掠过 ${n} 次却写了「七次」：${line}`);
      assert.ok(line.startsWith('一二三四五六'[n - 1] + '次里'), `掠过 ${n} 次应以「${'一二三四五六'[n - 1]}次里」开头：${line}`);
    }
  }
  assert.ok(T.l3FlybyLine([], 0).includes('没碰到'), '一次都没碰到金星时照旧提示往反方向射');
});
test('第三关：真有不满七次就结束的打法（一路从后面过，被推出去不再往里穿金星轨道）', () => {
  // 巡检时这条只看了代码；这里固定一个算出来的例子，保证上面那条检查不是空验
  const r = P.runLevel3({ speed: 11.080101193510927, angle: 4.217138761449606 }, (i) => ({ side: -1, alt: [1449.19, 8851.06, 1252.97, 12893.03, 2087.14, 34450.82, 300][i] }));
  assert.ok(r.flybys > 0 && r.flybys < P.FLYBYS, `这套打法应该提前结束，实际掠过 ${r.flybys} 次`);
});
