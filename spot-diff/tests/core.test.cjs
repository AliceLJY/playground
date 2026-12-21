// 找不同规则：关卡数据、判定区、点中/点错/重复点、提示、结算。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const C = require('../src/core.js');
global.window = {}; require('../src/levels.js'); const LEVELS = global.window.SPOT_LEVELS;

const N_OF = { '入门': 5, '进阶': 7, '高手': 9 };
test('01 十八关、三档各六关，每关 5/7/9 处；答案框都在图里、不是零面积', () => {
  assert.equal(LEVELS.length, 18);
  for (const t of Object.keys(N_OF)) assert.equal(LEVELS.filter((L) => L.tier === t).length, 6, `${t} 不是六关`);
  for (const L of LEVELS) {
    assert.equal(L.diffs.length, N_OF[L.tier], `${L.id}（${L.tier}）不是 ${N_OF[L.tier]} 处`);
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
    const st = C.newState(li, LEVELS), L = LEVELS[li];
    const c0 = C.circleOf(L.diffs[0]);
    assert.equal(C.tap(LEVELS, st, c0.cx, c0.cy).hit, 0);
    const again = C.tap(LEVELS, st, c0.cx, c0.cy);
    assert.ok(again.already !== undefined || again.hit !== undefined, '重复点同一处应当算「已经找到」');
    assert.equal(st.found.filter((x) => x === 0).length, 1);
    L.diffs.forEach((d, i) => { if (!st.found.includes(i)) { const c = C.circleOf(d); C.tap(LEVELS, st, c.cx, c.cy); } });
    assert.equal(st.found.length, L.diffs.length); assert.ok(st.done);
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

test('05 提示按档给（入门 3、进阶 2、高手 1）、不重复提示；星级两头都会出现', () => {
  for (const [t, n] of [['入门', 3], ['进阶', 2], ['高手', 1]]) {
    const li = LEVELS.findIndex((L) => L.tier === t); const st = C.newState(li, LEVELS); const got = [];
    for (let k = 0; k < n; k++) got.push(C.hint(LEVELS, st));
    assert.equal(new Set(got).size, n, `${t} 提示重复`); assert.equal(C.hint(LEVELS, st), -1, `${t} 提示多给了`);
  }
  const s3 = C.newState(0, LEVELS); assert.equal(C.stars(s3), 3);
  const s1 = C.newState(0, LEVELS); s1.hints = 0; s1.misses = 10; assert.equal(C.stars(s1), 1);
});

test('06 一档比一档难：答案框面积中位数 入门 > 进阶 > 高手，且相邻两档至少差三成', () => {
  const med = (t) => { const a = LEVELS.filter((L) => L.tier === t).flatMap((L) => L.diffs.map((d) => (d.bbox[2] - d.bbox[0]) * (d.bbox[3] - d.bbox[1]))).sort((x, y) => x - y); return a[a.length >> 1]; };
  const a = med('入门'), b = med('进阶'), c = med('高手');
  assert.ok(b < a * 0.7, `进阶（${b}）没比入门（${a}）小三成`); assert.ok(c < b * 0.7, `高手（${c}）没比进阶（${b}）小三成`);
});

test('07 高手档：连错三次停 3 秒、停的时候点不算；超时拿不到三星', () => {
  const li = LEVELS.findIndex((L) => L.tier === '高手'); const st = C.newState(li, LEVELS); const L = LEVELS[li];
  let miss = null; for (let y = 40; y < 1080 && !miss; y += 60) for (let x = 40; x < 1920; x += 60) if (C.hitTest(L, x, y, []) < 0) { miss = [x, y]; break; }
  C.tap(LEVELS, st, ...miss, 1000); C.tap(LEVELS, st, ...miss, 1100); const r = C.tap(LEVELS, st, ...miss, 1200);
  assert.equal(r.lock, C.LOCK_MS); const c = C.circleOf(L.diffs[0]);
  assert.ok(C.tap(LEVELS, st, c.cx, c.cy, 2000).locked, '停的时候点中也不该算'); assert.equal(st.found.length, 0);
  assert.equal(C.tap(LEVELS, st, c.cx, c.cy, 4300).hit, 0, '停完应当能接着点');
  const s = C.newState(li, LEVELS); s.elapsed = s.limit + 1; assert.ok(C.stars(s) < 3, '超时还给三星');
  const e = C.newState(0, LEVELS); for (let k = 0; k < 5; k++) C.tap(LEVELS, e, ...miss.map((v) => v), 100 * k); assert.equal(e.lockUntil, 0, '入门档不该停');
});

test('08 同一关任意两处的判定区不大面积重叠（重叠处不超过较小那块的一半），免得一处改动点两下算两处', () => {
  // 下面两对看过裁图：是一大块改动里套着另一件看得见的东西（布帘后面的灯笼、裙子上的玉佩），不是同一处改动算两回
  const SEEN = new Set(['L2|窗口飘进一块白布帘|窗外灯笼不见了', 'L4|裙子换了颜色|玉佩不见了']);
  for (const L of LEVELS) for (let i = 0; i < L.diffs.length; i++) for (let j = i + 1; j < L.diffs.length; j++) {
    const a = C.zone(L.diffs[i]), b = C.zone(L.diffs[j]);
    const w = Math.min(a.cx + a.hw, b.cx + b.hw) - Math.max(a.cx - a.hw, b.cx - b.hw), h = Math.min(a.cy + a.hh, b.cy + b.hh) - Math.max(a.cy - a.hh, b.cy - b.hh);
    if (w <= 0 || h <= 0) continue;
    if (SEEN.has(`${L.id}|${L.diffs[i].what}|${L.diffs[j].what}`)) continue;
    const small = Math.min(a.hw * a.hh, b.hw * b.hh) * 4;
    assert.ok(w * h <= small * 0.5, `${L.id}「${L.diffs[i].what}」和「${L.diffs[j].what}」判定区重叠 ${(w * h / small * 100).toFixed(0)}%`);
  }
});

test('09 提示不照表头顺序给：高手六关第一次提示圈的不全是同一种东西', () => {
  const first = LEVELS.map((L, li) => (L.tier === '高手' ? L.diffs[C.hint(LEVELS, C.newState(li, LEVELS))].what : null)).filter(Boolean);
  assert.ok(new Set(first).size >= 4, `高手六关第一次提示：${first.join('、')}`);
});

test('10 三星差在哪说得出来：用了提示、点错超过 2 次、超时各有一句', () => {
  const li = LEVELS.findIndex((L) => L.tier === '高手');
  const a = C.newState(li, LEVELS); assert.deepEqual(C.starsWhy(a), []);
  a.hints -= 1; a.misses = 3; a.elapsed = a.limit + 1;
  const why = C.starsWhy(a).join('｜'); assert.match(why, /提示/); assert.match(why, /点错/); assert.match(why, /秒/);
});
