'use strict';
// src/model.mjs 是页面上每个数字的来源：举折、整体尺寸、按分值换算；打好的 index.html 里预算的读数要和它一致。
const test = require('node:test');
const assert = require('node:assert/strict');
const { html, D, model } = require('./lib.cjs');

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}：${a} vs ${b}`);

test('1 举折：平槫比直线低 10 分（下折），牛脊槫按平槫与橑檐槫连线取，上段比下段陡；1:5.34', async () => {
  const M = await model();
  const J = M.juZhe();
  const P = M.PURLIN_Y;
  near(J.straightAtPing, (130 * (P.liaoyan - P.ping)) / P.liaoyan, 1e-9, '平槫处的直线高');
  near(J.ping, J.straightAtPing - 10, 1e-9, '平槫下折 10 分');
  near(J.niuji / J.ping, (P.liaoyan - P.niuji) / (P.liaoyan - P.ping), 1e-9, '牛脊槫在平槫—橑檐槫直线上');
  assert.equal(J.ji, 130); assert.equal(J.liaoyan, 0);
  assert.ok(J.ji > J.ping && J.ping > J.niuji && J.niuji > J.liaoyan, '槫高要从脊到檐依次降低');
  assert.ok(J.slopeUpper > J.slopeLower, `下折后上段（${J.slopeUpper.toFixed(1)}°）应比下段（${J.slopeLower.toFixed(1)}°）陡`);
  assert.equal(J.ratio.toFixed(2), '5.34', '页面写 1:5.34（694 ÷ 130）');
  // 下折越大，平槫越低、上段越陡
  const deeper = M.juZhe({ zhe: 20 });
  assert.ok(deeper.ping < J.ping && deeper.slopeUpper > J.slopeUpper, '下折加大后屋面没有跟着变');
});

test('2 整体尺寸：面阔 700 分 = 11.55 m、进深 600 分 = 9.90 m（16.5 mm/分）；读数随分值线性缩放', async () => {
  const M = await model();
  const o = M.overall();
  assert.equal(o.widthFen, 700); assert.equal(o.depthFen, 600);
  assert.equal(o.width.toFixed(2), '11.55'); assert.equal(o.depth.toFixed(2), '9.90');
  assert.equal(M.cm(M.BASE_H).toFixed(0), '110', '台基高 110 cm（R 发掘）');
  assert.equal(M.cm(M.CHIWEI_H).toFixed(0), '140', '鸱尾高 140 cm（R 复原）');
  assert.equal(M.m(M.EAVE_OUT).toFixed(2), '2.34', '出檐 2.34 m（R 修缮推算）');
  for (const mm of [12, 14.5, 20]) {
    const k = mm / M.FEN_MM, s = M.overall(mm);
    for (const key of ['width', 'depth', 'column', 'bracket', 'ju', 'eave', 'ridge']) near(s[key], o[key] * k, 1e-9, `${mm} mm 时 ${key} 没按比例变`);
    assert.equal(s.ratio, o.ratio, '坡度比例和分值无关');
  }
  // 柱网：四根柱缝对称，明间 300、次间 200
  assert.deepEqual(M.COLS_X, [-350, -150, 150, 350]);
  assert.equal(M.COLS_X[2] - M.COLS_X[1], M.BAY.ming); assert.equal(M.COLS_X[3] - M.COLS_X[2], M.BAY.ci);
});

test('3 打好的页面和模型一致：11 步的顺序与名字、读数小条的数', async () => {
  const M = await model();
  assert.deepEqual(D.steps.map((s) => [s.id, s.name, s.part]), M.STEPS.map((s) => [s.id, s.name, s.part]), 'index.html 里的步骤和 model.mjs 对不上：改了模型要重建页面');
  for (const s of M.STEPS) assert.match(html, new RegExp(`>${s.name}<`), `页面按钮里没有「${s.name}」`);
  assert.equal(D.fen, M.FEN_MM);
  near(D.chips.column, M.COLUMN_H, 1e-9, '柱高小条'); near(D.chips.eave, M.EAVE_OUT, 1e-9, '出檐小条');
  assert.equal(D.chips.ju, M.JU_H); assert.equal(D.chips.ratio, M.juZhe().ratio);
  assert.deepEqual({ ...D.chips.cai }, { ...M.CAI });
  assert.deepEqual(D.load.map((l) => l.id ?? l), M.LOAD_PATH.map((l) => l.id), '剖视窗传力顺序和模型对不上');
});

test('4 尺子的每一档（12–20 mm，步长 0.5）都预算了 11 步的读数，且等于模型现算的', async () => {
  const M = await model();
  const input = /<input type="range" min="([\d.]+)" max="([\d.]+)" step="([\d.]+)" value="([\d.]+)" data-fen/.exec(html);
  assert.ok(input, '页面里找不到分值滑杆');
  const [min, max, step, value] = input.slice(1).map(Number);
  assert.equal(value, M.FEN_MM, '滑杆默认值不是 16.5');
  const stops = [];
  for (let v = min; v <= max + 1e-9; v += step) stops.push(Math.round(v * 2) / 2);
  assert.ok(stops.includes(value), '默认值不在滑杆档位上');
  for (const s of M.STEPS) {
    const list = D.say[s.id];
    assert.ok(Array.isArray(list), `第「${s.name}」步没有预算读数`);
    for (const mm of stops) {
      const hit = list.find(([k]) => String(k) === String(mm));
      assert.ok(hit, `「${s.name}」缺 ${mm} mm 档：页面会退回 ${list[0][0]} mm 的读数（11-25 巡检第 8 节第 1 条那类问题）`);
      assert.equal(hit[1], s.say(mm), `「${s.name}」在 ${mm} mm 的读数和模型现算的不一样`);
    }
  }
});
