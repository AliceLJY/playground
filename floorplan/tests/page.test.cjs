'use strict';
// 页面与脚本对得上：本地引用的文件都在；脚本要找的每个元素页面里都有；四个标签切换时只亮一个。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { DIR, html, app, between } = require('./lib.cjs');

test('1 页面引用的本地文件和目录都存在（图、脚本、布置版入口、首页）', () => {
  const refs = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((m) => m[1])
    .filter((r) => !/^(https?:|#|data:|mailto:)/.test(r));
  assert.ok(refs.length >= 8, `只找到 ${refs.length} 个本地引用，正则可能没对上页面`);
  for (const r of new Set(refs)) {
    const p = path.join(DIR, decodeURI(r.split(/[?#]/)[0]));
    assert.ok(fs.existsSync(p), `index.html 引用的 ${r} 不存在（${p}）`);
    if (r.endsWith('/')) assert.ok(fs.existsSync(path.join(p, 'index.html')) || fs.existsSync(path.join(p, 'package.json')), `${r} 是目录但里面没有页面`);
  }
  // 发布用的四张图都要在页面里出现，否则 CI 拷了也没人引用
  for (const img of fs.readdirSync(path.join(DIR, 'assets'))) assert.match(html, new RegExp(`assets/${img.replace('.', '\\.')}`), `assets/${img} 没被页面引用`);
});

test('2 页面脚本按 id 找的元素，index.html 里都有；标签和面板一一对应', () => {
  const ids = new Set([...app.matchAll(/\$\("([\w-]+)"\)/g)].map((m) => m[1]));
  const tabs = JSON.parse(between(app, 'var TABS = ', ';', '标签列表').replace('var TABS = ', ''));
  assert.deepEqual(tabs, ['three', 'plan', 'render', 'sun']);
  for (const t of tabs) { ids.add('tab-' + t); ids.add('pane-' + t); }
  assert.ok(ids.size >= 14, `只收集到 ${ids.size} 个 id`);
  for (const id of ids) assert.match(html, new RegExp(`id="${id}"`), `脚本要找 #${id}，页面里没有（脚本会在 null 上报错，整页空白）`);
  for (const t of tabs) {
    assert.match(html, new RegExp(`id="tab-${t}"[^>]*aria-controls="pane-${t}"`), `标签 ${t} 的 aria-controls 没指向 pane-${t}`);
    assert.match(html, new RegExp(`id="pane-${t}"[^>]*aria-labelledby="tab-${t}"`), `面板 ${t} 没标回 tab-${t}`);
  }
});

// 极简元素：只够 show() 用
function fakeEl(id) {
  const cls = new Set(), attrs = {};
  return { id, attrs, classList: { toggle(c, on) { on ? cls.add(c) : cls.delete(c); }, contains: (c) => cls.has(c) }, setAttribute(k, v) { attrs[k] = v; } };
}

test('3 点哪个标签就只亮哪个标签和面板，aria-selected 同步；切回三维才重画', () => {
  const src = between(app, 'var TABS = ', 'for (const t of TABS) $("tab-" + t).addEventListener', 'show()');
  const els = {};
  const $ = (id) => (els[id] ||= fakeEl(id));
  const calls = { size: 0, render: 0 };
  const ctx = vm.createContext({ $, sizeTo: () => calls.size++, render: () => calls.render++ });
  vm.runInContext(src + ';this.show = show; this.TABS = TABS;', ctx);
  for (const tab of ctx.TABS) {
    const before = calls.render;
    ctx.show(tab);
    for (const t of ctx.TABS) {
      const on = t === tab;
      assert.equal(els['tab-' + t].classList.contains('on'), on, `点 ${tab} 后标签 ${t} 的高亮不对`);
      assert.equal(els['pane-' + t].classList.contains('on'), on, `点 ${tab} 后面板 ${t} 的显示不对`);
      assert.equal(els['tab-' + t].attrs['aria-selected'], String(on), `点 ${tab} 后标签 ${t} 的 aria-selected 不对`);
    }
    assert.equal(calls.render - before, tab === 'three' ? 1 : 0, `切到 ${tab} 时重画次数不对`);
  }
});
