// 找不同规则：关卡数据、判定区、点中/点错/重复点、提示、结算。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const C = require('../src/core.js');
global.window = {}; require('../src/levels.js'); const LEVELS = global.window.SPOT_LEVELS;

test('01 六关、每关五处；答案框都在图里、不是零面积', () => {
  assert.equal(LEVELS.length, 6);
  for (const L of LEVELS) {
    assert.equal(L.diffs.length, 5, `${L.id} 不是五处`);
    assert.ok(L.title && L.theme, `${L.id} 缺关名或主题`);
    for (const d of L.diffs) {
      const [x0, y0, x1, y1] = d.bbox;
      assert.ok(x0 >= 0 && y0 >= 0 && x1 <= C.IMG_W && y1 <= C.IMG_H && x1 > x0 + 8 && y1 > y0 + 8, `${L.id}「${d.what}」答案框不对：${d.bbox}`);
      assert.ok(d.what.length >= 3, `${L.id} 有一处没写名字`);
    }
  }
});

test('02 点每一处的中心都能点中它自己（重叠时按最近的中心判）', () => {
  for (const L of LEVELS) L.diffs.forEach((d, i) => {
    const c = C.circleOf(d);
    assert.equal(C.hitTest(L, c.cx, c.cy, []), i, `${L.id}「${d.what}」中心点不中自己`);
  });
});

test('03 一关点齐五处才算过；重复点同一处不重复计；点空白记一次错', () => {
  for (let li = 0; li < LEVELS.length; li++) {
    const st = C.newState(li), L = LEVELS[li];
    const c0 = C.circleOf(L.diffs[0]);
    assert.equal(C.tap(LEVELS, st, c0.cx, c0.cy).hit, 0);
    const again = C.tap(LEVELS, st, c0.cx, c0.cy);
    assert.ok(again.already !== undefined || again.hit !== undefined, '重复点同一处应当算「已经找到」');
    assert.equal(st.found.filter((x) => x === 0).length, 1);
    L.diffs.forEach((d, i) => { if (!st.found.includes(i)) { const c = C.circleOf(d); C.tap(LEVELS, st, c.cx, c.cy); } });
    assert.equal(st.found.length, 5); assert.ok(st.done);
  }
  // 找一个离所有答案框都远的点：应当记错
  const st = C.newState(0); let miss = null;
  for (let y = 40; y < 1080 && !miss; y += 60) for (let x = 40; x < 1920; x += 60) if (C.hitTest(LEVELS[0], x, y, []) < 0) { miss = [x, y]; break; }
  assert.ok(miss, '第一关整张图都是判定区，太松了');
  assert.ok(C.tap(LEVELS, st, ...miss).miss); assert.equal(st.misses, 1);
});

test('04 判定区不会太松：每关判定区合计不超过画面三成', () => {
  for (const L of LEVELS) {
    let n = 0, tot = 0;
    for (let y = 5; y < 1080; y += 10) for (let x = 5; x < 1920; x += 10) { tot++; if (C.hitTest(L, x, y, []) >= 0) n++; }
    assert.ok(n / tot < 0.3, `${L.id} 判定区占 ${(n / tot * 100).toFixed(1)}%`);
  }
});

test('05 提示每关三次、不提示已找到的；星级两头都会出现', () => {
  const st = C.newState(1);
  const a = C.hint(LEVELS, st), b = C.hint(LEVELS, st), c = C.hint(LEVELS, st);
  assert.deepEqual(new Set([a, b, c]).size, 3); assert.equal(C.hint(LEVELS, st), -1); assert.equal(st.hints, 0);
  const s3 = C.newState(0); assert.equal(C.stars(s3), 3);
  const s1 = C.newState(0); s1.hints = 0; s1.misses = 10; assert.equal(C.stars(s1), 1);
});
