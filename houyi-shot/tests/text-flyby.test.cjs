'use strict';
// 后羿射日：金星特写里的说明（2026-12-08 第二轮第 2 条）。措辞要和 knowledge.json 的 K3 对得上。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../src/text.js');
const K3 = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'knowledge.json'), 'utf8')).rules.find(r => r.id === 'K3');

test('特写说明：写明按住拖动小黄点、松手就过，并带上第几次', () => {
  for (const n of [1, 4, 7]) { const t = T.flybyTitle(n); assert.ok(t.includes(`第 ${n} 次`) && t.includes('按住拖动小黄点，松手就过'), t); }
});
test('特写提示：从金星前面过会被往后拽、减速，和 K3 的说法一致', () => {
  assert.ok(/前面掠过/.test(K3.statement) && /往后拽/.test(K3.statement) && /减速/.test(K3.statement), `前提：K3 说的是前面过、往后拽、减速：${K3.statement}`);
  const tip = T.FLYBY_TIP;
  assert.ok(/金星前面/.test(tip) && /往后拽/.test(tip) && /减速/.test(tip), `提示应说从金星前面过被往后拽、减速：${tip}`);
  assert.ok(!/加速|往前推/.test(tip) && !/后面过/.test(tip), `提示里不该出现相反的说法：${tip}`);
});
