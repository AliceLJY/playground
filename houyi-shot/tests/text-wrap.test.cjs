'use strict';
// 后羿射日：画面文字的断行（2026-12-08 巡检单第 3 条的回归检查）。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../src/physics.js');
const T = require('../src/text.js');

const landed = (weapon, power, angle) => ({ ...P.shootEarth(P.WEAPONS[weapon].max * power, angle), weapon });

// 断行：假量宽（汉字和全角标点 1 格，数字字母 0.56 格，空格 0.28 格），宽度从 8 格扫到 26 格，
// 等于把各种手机字体的宽窄都走一遍——巡检时「7142 万公/里」只在比本机字体略宽的浏览器里出现。
const em = s => { let w = 0; for (const ch of s) w += ch === ' ' ? 0.28 : ch.charCodeAt(0) < 0x2000 ? 0.56 : 1; return w; };
const CLOSERS = '，。、；：！？」）》';
const OPENERS = '「（《';
function pageStrings() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const out = new Set();
  for (const m of html.matchAll(/'((?:[^'\\\n]|\\.){12,})'/g)) if (/[一-鿿]/.test(m[1]) && !m[1].includes('${')) out.add(m[1]);
  return [...out];
}
const SAMPLES = [
  '箭飞出太阳系了，离太阳最近也有 7142 万公里',
  '兜了一大圈，离太阳最近 11593 万公里',
  '最近擦到离太阳表面 604 万公里，★★★',
  '最近 2813 万公里，没过 1000 万那条线',
  '这一下之后离太阳最近 2091 万公里（现在 2959 万）',
  ...T.l1LandedLines(landed(0, 1, Math.PI / 4), P),
  ...T.l1LandedLines(landed(2, 0.5, 1), P),
  T.l3FlybyLine([{ front: true }, { front: false }], 0),
  T.l3FlybyLine(Array.from({ length: 7 }, () => ({ front: true })), 3),
];
test('断行：行首不落标点，数字和单位不拆开，一个字也不丢', () => {
  const texts = [...SAMPLES, ...pageStrings()];
  assert.ok(texts.length > 25, `页面里的长句应该扫到不少，只扫到 ${texts.length}`);
  assert.ok(texts.some(t => t.includes('第二、三关')), '判决页那句「第二、三关」应在样本里');
  let wrapped = 0;
  for (const text of texts) for (let w = 8; w <= 26; w += 0.5) {
    const rows = T.wrap(text, w, em);
    if (rows.length > 1) wrapped++;
    assert.equal(rows.join('').replace(/\s/g, ''), text.replace(/\s/g, ''), `断行丢字：${JSON.stringify(rows)}`);
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i], at = `宽 ${w} 格：${JSON.stringify(rows)}`;
      assert.ok(!CLOSERS.includes(b[0]), `行首是标点「${b[0]}」，${at}`);
      assert.ok(!OPENERS.includes(a[a.length - 1]), `行尾是开括号「${a[a.length - 1]}」，${at}`);
      assert.ok(!(/[0-9.]$/.test(a) && /^[0-9.]/.test(b)), `数字被拆开，${at}`);
      assert.ok(!(/[0-9]\s*万?公?$/.test(a) && /^\s*(万公里|公里|里|万|米|秒|分钟|小时|天|次)/.test(b)), `数字和单位被拆开，${at}`);
      assert.ok(!/^\s/.test(b) && !/\s$/.test(a), `断行处留了空格，${at}`);
    }
  }
  assert.ok(wrapped > 200, `样本里真发生过断行的只有 ${wrapped} 次，检查可能是空验`);
});
test('断行：装得下的一行不动；本机字体下原来就不断的句子照旧一行', () => {
  assert.deepEqual(T.wrap('按住往后拖，松手发射', 20, em), ['按住往后拖，松手发射']);
  assert.deepEqual(T.wrap('好弓的箭，差了一百多倍', 11, em), ['好弓的箭，差了一百多倍']);
});

// 专名不拆（第二轮第 5 条）：第三关没过线的卡片曾把「金星」拆成「…会被金 / 星往前推」
test('断行：专名不拆在两行（金星、地球、太阳、后羿、帕克探测器、逃逸速度……）', () => {
  for (const w of ['金星', '地球', '太阳', '太阳系', '后羿', '帕克探测器', '帕克太阳探测器', '逃逸速度', '大气层', '小黑煤球', '巴黎大炮']) assert.ok(T.KEEP.includes(w), `不可拆词表里应有「${w}」`);
  const count = (hay, w) => hay.split(w).length - 1;
  const texts = [...SAMPLES, ...pageStrings(), '帕克探测器借了七次金星的引力', '后羿的箭没到逃逸速度，飞不出地球'];
  let seen = 0, wrapped = 0;
  for (const text of texts) for (let w = 8; w <= 26; w += 0.5) {
    const rows = T.wrap(text, w, em); if (rows.length > 1) wrapped++;
    for (const word of T.KEEP) { const want = count(text, word); if (!want) continue; seen++;
      assert.equal(count(rows.join('\n'), word), want, `「${word}」被拆开了，宽 ${w} 格：${JSON.stringify(rows)}`); }
  }
  assert.ok(seen > 500 && wrapped > 200, `样本里专名出现 ${seen} 次、断行 ${wrapped} 次，太少就是空验`);
  assert.deepEqual(T.wrap('七次里只有 1 次从金星前面过，后面过会被金星往前推、越推越远', 15.3, em).filter(r => /金$/.test(r)), [], '巡检时那一句');
});
