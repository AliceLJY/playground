// 找不同 · 欲言又止：纯规则（浏览器与 Node 共用，无 DOM）。坐标一律是 1920×1080 的图片坐标。
(function (root) {
  'use strict';
  const IMG_W = 1920, IMG_H = 1080;
  const MIN_HALF = 55;   // 判定区最小半宽（图片像素）：小处不同也给手指留够余量
  const PAD = 24;        // 判定区在答案框外再放宽多少
  const HINTS = 3;
  // 三档：入门 5 处 3 次提示；进阶 7 处 2 次提示；高手 9 处 1 次提示、限时拿三星、连错 3 次停 3 秒
  const TIER = { '入门': { hints: 3, limit: 0 }, '进阶': { hints: 2, limit: 0 }, '高手': { hints: 1, limit: 150 } };
  const LOCK_AFTER = 3, LOCK_MS = 3000;

  function zone(d) {
    const [x0, y0, x1, y1] = d.bbox;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    // 小处往外放宽给手指留余量；本身就很大的（布帘、整棵梅树）不再放宽，免得整张图都算对
    const pad = Math.max(x1 - x0, y1 - y0) > 300 ? 0 : PAD;
    return { cx, cy, hw: Math.max((x1 - x0) / 2 + pad, MIN_HALF), hh: Math.max((y1 - y0) / 2 + pad, MIN_HALF) };
  }
  // 圈的位置和大小（视频与网页同一套）
  function circleOf(d) {
    const z = zone(d);
    return { cx: z.cx, cy: z.cy, r: Math.max(z.hw, z.hh) * 1.05 };
  }
  // 点在哪一处没找到的不同上；都不在返回 -1。离中心最近的优先。
  function hitTest(level, x, y, found) {
    let best = -1, bd = Infinity;
    level.diffs.forEach((d, i) => {
      if (found.includes(i)) return;
      const z = zone(d);
      if (Math.abs(x - z.cx) <= z.hw && Math.abs(y - z.cy) <= z.hh) {
        const dd = Math.hypot((x - z.cx) / z.hw, (y - z.cy) / z.hh);
        if (dd < bd) { bd = dd; best = i; }
      }
    });
    return best;
  }
  function tierOf(levels, i) { return TIER[levels[i].tier] || TIER['入门']; }
  function newState(levelIndex, levels) {
    const t = levels ? tierOf(levels, levelIndex) : TIER['入门'];
    return { level: levelIndex, found: [], misses: 0, hints: t.hints, hints0: t.hints, limit: t.limit, hinted: [], elapsed: 0, done: false, streak: 0, lockUntil: 0 };
  }
  // 点一下：返回 {hit:i} / {miss:true} / {already:i}
  function tap(levels, st, x, y, now = 0) {
    if (st.done) return { ignored: true };
    if (now && now < st.lockUntil) return { locked: true };
    const L = levels[st.level];
    const i = hitTest(L, x, y, st.found);
    if (i >= 0) {
      st.found.push(i); st.streak = 0;
      if (st.found.length === L.diffs.length) st.done = true;
      return { hit: i, done: st.done };
    }
    const j = hitTest(L, x, y, []);
    if (j >= 0) return { already: j };
    st.misses += 1; st.streak += 1;
    const lv = TIER[L.tier] === TIER['高手'];
    if (lv && st.streak >= LOCK_AFTER) { st.streak = 0; st.lockUntil = now + LOCK_MS; return { miss: true, lock: LOCK_MS }; }
    return { miss: true };
  }
  // 提示：挑一个还没找到、也还没提示过的。不照表头顺序（表头常是同一种东西，比如灯笼穗子），每关从不同的位置起跳着挑
  function hintOrder(n, level) { return Array.from({ length: n }, (_, k) => k).sort((a, b) => ((a * 5 + level * 2 + 1) % n) - ((b * 5 + level * 2 + 1) % n) || a - b); }
  function hint(levels, st) {
    if (st.hints <= 0 || st.done) return -1;
    const L = levels[st.level], order = hintOrder(L.diffs.length, st.level);
    const i = order.find((k) => !st.found.includes(k) && !st.hinted.includes(k));
    const pick = i !== undefined ? i : order.find((k) => !st.found.includes(k));
    if (pick === undefined) return -1;
    st.hints -= 1; st.hinted.push(pick);
    return pick;
  }
  // 结算星级：不用提示、点错不超过 2 次三星；用了提示或错多两星；其余一星
  function stars(st) {
    const used = (st.hints0 ?? HINTS) - st.hints;
    const inTime = !st.limit || st.elapsed <= st.limit;
    if (used === 0 && st.misses <= 2 && inTime) return 3;
    if (used <= 1 && st.misses <= 6) return 2;
    return 1;
  }
  // 没拿到三星差在哪（给结算页说人话用）；三星时是空的
  function starsWhy(st) {
    const why = [], used = (st.hints0 ?? HINTS) - st.hints;
    if (used > 0) why.push(`用了 ${used} 次提示`);
    if (st.misses > 2) why.push(`点错 ${st.misses} 次（三星最多 2 次）`);
    if (st.limit && st.elapsed > st.limit) why.push(`超过 ${st.limit} 秒`);
    return why;
  }
  const api = { IMG_W, IMG_H, HINTS, TIER, LOCK_AFTER, LOCK_MS, tierOf, zone, circleOf, hitTest, newState, tap, hint, stars, starsWhy };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SpotCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
