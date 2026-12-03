'use strict';
// 户型图发布副本只有打好的 share.js（内含 three r186、四份数据和页面脚本），源码在出片工程里。
// 这里照仓里 ai-office 测试的办法，按注释标记把数据段和页面脚本段切出来，在 node:vm 里跑，不起浏览器。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const DIR = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8');
const bundle = read('share.js');
const html = read('index.html');

function between(src, start, end, what) {
  const a = src.indexOf(start);
  if (a < 0) throw new Error(`share.js 里找不到「${start}」：打包结构变了，${what}要跟着改`);
  const b = end === null ? src.length : src.indexOf(end, a + start.length);
  if (b < 0) throw new Error(`share.js 里找不到「${end}」：打包结构变了，${what}要跟着改`);
  return src.slice(a, b);
}

// 四份数据：plan.json / furniture.json / derived-v2.json / sun.json
const dataSrc = between(bundle, '// ../data/plan.json', '// ../share/src/share.js', '数据段');
const data = JSON.parse(vm.runInNewContext(`${dataSrc};JSON.stringify({plan: plan_default, furniture: furniture_default, derived: derived_v2_default, sun: sun_default})`));

// 页面脚本（share/src/share.js 打进来的那段）
const app = between(bundle, '// ../share/src/share.js', null, '页面脚本段');

module.exports = { DIR, read, bundle, html, data, app, between };
