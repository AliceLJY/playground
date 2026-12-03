'use strict';
// 页面与脚本对得上：脚本要找的元素都在；六个机位在按钮、下拉、数字键、页脚说明四处一致；
// 四相位标签与说明一一对应；手机版搬面板的断点与 CSS 一致；整页自给自足、不向站外要东西。
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { html, find } = require('./lib.cjs');

const app = html.slice(html.lastIndexOf('<script'));      // 应用脚本（打包后的整段）
const body = html.slice(html.indexOf('<body'), html.lastIndexOf('<script'));
const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const classes = (c) => [...body.matchAll(/\sclass="([^"]*)"/g)].filter((m) => m[1].split(/\s+/).includes(c)).length;

test('5 脚本按 id 取的元素都在页面里，id 不重复', () => {
  const byId = find(/(\w+)=\w+=>document\.getElementById\(\w+\)/, '按 id 取元素的小函数')[1];
  const wanted = new Set([...app.matchAll(new RegExp(`\\b${byId}\\("([^"]+)"\\)`, 'g'))].map((m) => m[1]));
  for (const m of app.matchAll(/getElementById\("([^"]+)"\)/g)) wanted.add(m[1]);
  assert.ok(wanted.size >= 12, `只认出 ${wanted.size} 个 id，定位可能失效`);
  for (const id of wanted) assert.ok(ids.includes(id), `脚本要找 #${id}，页面里没有：那个控件会在加载时报错`);
  assert.equal(new Set(ids).size, ids.length, `有重复 id：${ids.filter((x, i) => ids.indexOf(x) !== i)}`);
});

test('6 六个机位：按钮、下拉、数字键 1–6、页脚说明四处一致；X/E/R/空格对应的开关按钮都在', () => {
  const views = JSON.parse(find(/\b\w+=(\["front","side","aerial"[^\]]*\])/, '机位列表')[1]);
  assert.equal(views.length, 6);
  assert.deepEqual([...body.matchAll(/data-view="([^"]+)"/g)].map((m) => m[1]), views, '机位按钮顺序与数字键不一致');
  const select = find(/<select id="cameraSelect">([\s\S]*?)<\/select>/, '机位下拉')[1];
  const opts = [...select.matchAll(/<option value="([^"]+)"([^>]*)>(\d\d)?/g)];
  assert.deepEqual(opts.filter((o) => !/disabled/.test(o[2])).map((o) => o[1]), views, '下拉里的机位与按钮不一致');
  opts.filter((o) => !/disabled/.test(o[2])).forEach((o, i) => assert.equal(o[3], String(i + 1).padStart(2, '0'), `下拉第 ${i + 1} 项编号不对，按数字键会对不上`));
  assert.match(app, /\/\^\[1-6\]\$\/\.test\(\w+\.key\)&&\(\w+\(\w+\[Number\(\w+\.key\)-1\]\)/, '数字键不再是 1–6 对应机位列表');
  const keys = vm.runInNewContext(`(${find(/let \w+=(\{x:"xray",[^}]*\})/, '字母键映射')[1]})`);
  assert.deepEqual(JSON.parse(JSON.stringify(keys)), { x: 'xray', e: 'explode', r: 'reference', ' ': 'paused' });
  for (const id of ['xray', 'explode', 'reference', 'pause']) assert.ok(ids.includes(id), `缺 #${id} 按钮`);
  assert.match(body, /1–6 切换机位，X 切换地下透视，E 拆解，空格暂停，R 参考姿态/, '页脚的按键说明变了，核对是否与按键一致');
});

test('7 驱动四相位：标签 4 个，说明 4 句，第 n 句说的就是第 n 个标签', () => {
  const labels = [...find(/<div class="cycle" id="cycle">([\s\S]*?)<\/div>/, '相位标签')[1].matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]);
  const notes = vm.runInNewContext(find(/\("cycleNote"\)\.textContent=(\[[^\]]*\])/, '相位说明')[1]);
  assert.deepEqual(labels, ['收缩', '锚定', '伸展', '释放']);
  assert.equal(notes.length, labels.length, '说明句数与标签数不一致：有相位会显示 undefined');
  notes.forEach((n, i) => assert.ok(n.startsWith(`0${i + 1} ${labels[i]}`), `第 ${i + 1} 句「${n}」对不上标签「${labels[i]}」`));
});

test('8 手机版：脚本搬面板的断点与 CSS 显示「设计档案」的断点是同一个，搬的面板都找得到', () => {
  const [, px] = find(/matchMedia\("\(max-width: (\d+)px\)"\)/, '手机断点');
  assert.match(html, /\.design-archive\{display:none\}/, '桌面版应把设计档案藏起来');
  const blocks = [...html.matchAll(/@media\s*\(max-width:\s*(\d+)px\)\{((?:[^{}]|\{[^{}]*\})*)\}/g)];
  const on = blocks.filter((b) => /\.design-archive\{display:block/.test(b[2])).map((b) => b[1]);
  assert.deepEqual(on, [px], `CSS 在 ${on} px 显示设计档案，脚本在 ${px} px 搬面板：中间宽度会出现空档案或面板丢失`);
  const moved = JSON.parse(find(/(\[\s*"\.secondary-controls"[^\]]*\])\.map/, '要搬的面板')[1]);
  for (const sel of [...moved, '.archive-content']) assert.equal(classes(sel.slice(1)), 1, `${sel} 在页面里不是恰好一个`);
});

test('9 整页自给自足：不加载站外脚本、样式、图片，不发请求', () => {
  const refs = [...html.matchAll(/\s(src|href)="([^"]*)"/g)].map((m) => [m[1], m[2], html.slice(Math.max(0, m.index - 40), m.index)]);
  for (const [attr, url, before] of refs) {
    if (url.startsWith('data:')) continue;
    assert.ok(attr === 'href' && /<a\b[^<]*$/.test(before), `${attr}="${url}" 不是普通超链接：单文件页面不该再依赖外部文件`);
  }
  assert.doesNotMatch(html, /\bfetch\(|XMLHttpRequest|new WebSocket|import\(["']/, '页面在运行时向外请求');
});
