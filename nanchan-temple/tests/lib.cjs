'use strict';
// 南禅寺的页面是打好的单文件（index.html），交互脚本 src/live.js 在里面以 `const D = {…}` 开头、
// `setMode(mode);` 结尾。照仓里 ai-office 测试的办法把这段切出来，配一个只够它用的假 DOM 在 node:vm 里跑。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const DIR = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8');
const html = read('index.html');

const START = 'const D = ', END = '\nsetMode(mode);';
const a = html.indexOf(START), b = html.indexOf(END, a);
if (a < 0 || b < 0) throw new Error('index.html 里切不出 live.js 那段（找不到 const D = … setMode(mode);），构建结构变了，测试要跟着改');
const live = html.slice(a, b + END.length);
const D = JSON.parse(live.slice(START.length, live.indexOf(';\n')));

const model = () => import(path.join(DIR, 'src', 'model.mjs'));

function el(extra = {}) {
  const attrs = {}, listeners = {}, style = {};
  const e = {
    dataset: {}, attrs, listeners, style, textContent: '', hidden: false, disabled: false, offsetWidth: 0, children: [],
    setAttribute(k, v) { attrs[k] = String(v); }, removeAttribute(k) { delete attrs[k]; },
    toggleAttribute(k, on) { if (on === undefined) on = !(k in attrs); if (on) attrs[k] = ''; else delete attrs[k]; return on; },
    hasAttribute: (k) => k in attrs, getAttribute: (k) => (k in attrs ? attrs[k] : null),
    addEventListener(t, fn) { (listeners[t] ||= []).push(fn); },
    fire(t, ev = {}) { for (const fn of listeners[t] || []) fn({ preventDefault() {}, ...ev }); },
    querySelector: () => null, querySelectorAll: () => [], appendChild() {},
    getBoundingClientRect: () => ({ width: 1000, height: 940 }),
    ...extra,
  };
  style.setProperty = (k, v) => { style[k] = v; }; style.removeProperty = (k) => { delete style[k]; };
  return e;
}

// 打开页面：storage 是 localStorage 里原有的值；reduced 为真时动画瞬间完成（页面自己支持的「减少动态」路径）
function open({ storage = {}, reduced = true } = {}) {
  const store = { ...storage };
  const timers = [];
  const steps = D.steps.map((s, i) => el({ dataset: { i: String(i) } }));
  const modes = ['manual', 'auto'].map((m) => el({ dataset: { mode: m } }));
  const reviews = ['bracket', 'beam', 'apart', 'again'].map((r) => el({ dataset: { review: r } }));
  const themes = ['light', 'dark'].map((t) => el({ dataset: { themeSet: t } }));
  const chips = {};
  const one = {};
  const get = (sel) => (one[sel] ||= el());
  const house = el();
  const stage = el({ querySelector: (s) => (s === '.nc-house' ? house : get('stage ' + s)) });
  const root = el({
    querySelector(s) {
      if (s === '.nc-stage') return stage;
      const m = /^\[data-chip="(\w+)"\]$/.exec(s);
      if (m) return (chips[m[1]] ||= el());
      return get(s);
    },
    querySelectorAll(s) {
      return { '.nc-step': steps, '[data-mode]': modes, '[data-review]': reviews, '[data-theme-set]': themes }[s] || [];
    },
  });
  const body = el();
  const ctx = {
    console, Math, JSON, Number, String, Object, Array, Map, Set, Boolean,
    document: { querySelector: (s) => (s === '.nc' ? root : null), body, createDocumentFragment: () => el() },
    matchMedia: (q) => ({ matches: /reduce/.test(q) ? reduced : false }),
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].fn = null; },
    IntersectionObserver: class { observe() {} },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(live, ctx);
  const nc = ctx.__nc;
  return {
    nc, store, timers, steps, modes, reviews, themes, chips, stage, body, get,
    readout: () => get('[data-readout]').textContent,
    tip: () => get('[data-tip]').textContent,
    current: () => get('[data-current]').textContent,
    // 一路推进动画直到这一步做完
    settle() { for (let i = 0; i < 200 && nc.advance(0.1); i++); return nc.state(); },
    // 跑完所有到点的定时器（自动模式用）
    flush() { const due = timers.splice(0); for (const t of due) if (t.fn) t.fn(); return due.filter((t) => t.fn).length; },
  };
}

module.exports = { DIR, read, html, live, D, model, open };
