'use strict';
// 交互脚本（打在 index.html 里的 live.js）：按顺序搭、回看、从头来、手动/自动与白天/黑夜的存档、分值滑杆、键盘。
const test = require('node:test');
const assert = require('node:assert/strict');
const { D, model, open } = require('./lib.cjs');

test('5 只能按顺序搭：跳着按无效；11 步做完后「下一步」藏起、回看出现；动画中再按无效', () => {
  const p = open();
  p.nc.press(3);
  assert.deepEqual([p.nc.state().done, p.nc.state().busy], [0, false], '没夯台基就能开始装斗栱');
  assert.ok(!p.steps[0].disabled && p.steps[1].disabled, '一开始只有第 1 步能按');
  for (let i = 0; i < D.steps.length; i++) {
    p.nc.press(i);
    assert.equal(p.nc.state().busy, true, `第 ${i + 1} 步没开始`);
    p.nc.press(i + 1);
    assert.equal(p.current(), `正在：${D.steps[i].name}`);
    const s = p.settle();
    assert.equal(s.done, i + 1, `第 ${i + 1} 步动画中又按下一步，进度乱了`);
    assert.equal(s.busy, false, `第 ${i + 1} 步的动画停不下来`);
  }
  const next = p.get('[data-next-step]');
  assert.equal(next.hidden, true, '搭完了「下一步」按钮还在');
  assert.equal(p.get('.nc-reviews').hidden, false, '搭完了回看按钮没出来');
  assert.equal(p.current(), '当前：搭建完成 · 可选部位回看');
  p.nc.press(11);
  assert.equal(p.nc.state().done, 11, '搭完后再按把进度推过头了');
});

test('6 回看：搭完前点无效；搭完后只认斗栱/梁架/拆开/装回，回看会切回手动；从头来清空', () => {
  const p = open({ storage: { 'nanchan-mode': 'auto' } });
  p.reviews[0].fire('click');
  assert.equal(p.nc.state().review, null, '没搭完就能回看');
  for (let i = 0; i < D.steps.length; i++) { p.nc.press(i); p.settle(); }
  p.reviews[1].fire('click');
  const s = p.nc.state();
  assert.equal(s.review, 'beam'); assert.equal(s.mode, 'manual', '回看时自动模式没停');
  assert.equal(p.current(), '回看：梁架');
  assert.equal(p.store['nanchan-mode'], 'manual');
  p.get('[data-reset]').fire('click');
  const r = p.nc.state();
  assert.deepEqual([r.done, r.busy, r.review], [0, false, null]);
  assert.equal(p.readout(), '还是一块空地'); assert.equal(p.current(), '当前：空地');
  assert.equal(p.get('.nc-reviews').hidden, true);
});

test('7 存档：手动/自动、白天/黑夜读回来；存的是乱值就用默认；点步骤按钮会从自动切回手动', () => {
  const a = open({ storage: { 'nanchan-mode': 'auto', 'nanchan-theme': 'dark' } });
  assert.equal(a.nc.state().mode, 'auto');
  assert.equal(a.body.attrs['data-theme'], 'dark');
  assert.equal(a.modes[1].attrs['aria-pressed'], 'true');
  a.steps[0].fire('click');
  assert.equal(a.nc.state().mode, 'manual', '自动模式下点步骤没切手动');
  assert.equal(a.store['nanchan-mode'], 'manual');
  const b = open({ storage: { 'nanchan-mode': 'fast', 'nanchan-theme': 'purple' } });
  assert.equal(b.nc.state().mode, 'manual', '存了乱值还当真');
  assert.equal(b.body.attrs['data-theme'], undefined, '存了乱值主题也跟着变');
  b.themes[0].fire('click');
  assert.equal(b.body.attrs['data-theme'], 'light'); assert.equal(b.store['nanchan-theme'], 'light');
});

test('8 自动模式：定时器到点就搭下一步，搭完一轮再从头来', () => {
  const p = open({ storage: { 'nanchan-mode': 'auto' } });
  for (let i = 0; i < D.steps.length; i++) {
    assert.ok(p.flush() >= 1, `第 ${i + 1} 步没排上定时器`);
    assert.equal(p.nc.state().busy, true, `自动模式没开始第 ${i + 1} 步`);
    p.settle();
  }
  assert.equal(p.nc.state().done, 11);
  p.flush();
  assert.equal(p.nc.state().done, 0, '自动模式一轮搭完没从头来');
});

test('9 键盘：空格/回车/→ 走下一步，Esc/Home 从头来；分值滑杆改读数和小条', async () => {
  const M = await model();
  const p = open();
  for (const key of [' ', 'Enter', 'ArrowRight']) { p.stage.fire('keydown', { key }); p.settle(); }
  assert.equal(p.nc.state().done, 3);
  const fen = p.get('[data-fen]');
  fen.value = '17'; fen.fire('input');
  assert.equal(p.get('[data-fen-out]').textContent, '17.0 mm');
  assert.equal(p.get('[data-fen-note]').textContent, '假想：换一把尺子');
  assert.equal(p.chips.fen.textContent, '1 分 = 17.0 mm');
  assert.equal(p.chips.column.textContent, `236 分 = ${(M.m(M.COLUMN_H, 17)).toFixed(2)} m`);
  assert.equal(p.readout(), M.STEPS[2].say(17), '改分值后读数没跟着换');
  p.stage.fire('keydown', { key: 'Escape' });
  assert.equal(p.nc.state().done, 0);
  fen.value = '16.5'; fen.fire('input');
  assert.equal(p.get('[data-fen-note]').textContent, '推算（张荣 2022）');
});

// 一步正在动的时候拖分值滑杆：读数跟着正在搭的这一步重算（done 要等动画结束才加 1，
// setFen 以前拿 STEPS[done-1]，读数会跳回上一步；2026-12-04 修）。
test('10 动画中拖分值滑杆，读数仍是正在搭的这一步', async () => {
  const M = await model();
  const p = open();
  for (let i = 0; i < 3; i++) { p.nc.press(i); p.settle(); }
  p.nc.press(3); // 第 4 步「斗栱」开始，还没结束
  assert.equal(p.nc.state().busy, true);
  assert.equal(p.readout(), M.STEPS[3].say(16.5), '前提：按下后读数是斗栱的');
  p.nc.setFen(17);
  assert.equal(p.readout(), M.STEPS[3].say(17), '动画中改分值，读数应是斗栱 17 mm 的');
  p.settle();
  assert.equal(p.readout(), M.STEPS[3].say(17), '这一步结束后读数不变');
});

test('10b 第一步还在动时拖分值滑杆，读数是第一步的，不留在空地', async () => {
  const M = await model();
  const p = open();
  p.nc.press(0);
  assert.equal(p.nc.state().busy, true);
  p.nc.setFen(17);
  assert.equal(p.readout(), M.STEPS[0].say(17));
});
