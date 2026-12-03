'use strict';
// 数据与页面上写的话对得上；手机窄屏的默认机位能把整栋房子装进画面。
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { html, data, app, between } = require('./lib.cjs');

test('4 标题面积 = 各房间面积之和，房间卡片、日照、地面配色三处的房间是同一套', () => {
  const { plan, sun, derived } = data;
  const rooms = plan.rooms.map((r) => r.name_zh);
  assert.equal(new Set(rooms).size, rooms.length, '房间重名');
  for (const r of plan.rooms) assert.ok(r.area_m2 > 0 && r.area_m2 < 200, `${r.name_zh} 面积 ${r.area_m2} 不合理`);
  const total = plan.rooms.reduce((s, r) => s + r.area_m2, 0);
  assert.equal(total.toFixed(1), '263.1', '页面标题面积变了：确认 plan.json 是有意更新的再改这里');
  assert.deepEqual(sun.rooms.map((r) => r.name).sort(), [...rooms].sort(), '日照列表的房间和平面的房间不是同一套');
  const zones = new Set(derived.floor_zones.map((z) => z.room));
  assert.deepEqual([...zones].sort(), [...rooms].sort(), '三维地面分区的房间和平面的房间不是同一套');
  // 地面配色表：每个分区都要有自己的颜色，否则悄悄落到默认色
  const floorCol = vm.runInNewContext('(' + between(app, 'var floorCol = ', ';', '地面配色').replace('var floorCol = ', '') + ')');
  for (const z of zones) assert.ok(z in floorCol, `地面分区「${z}」没有配色`);
});

test('5 日照页那段说明和数据一致：0 h 的两间、过道短于单点最长；时长不超过白天', () => {
  const { sun } = data;
  const by = Object.fromEntries(sun.rooms.map((r) => [r.name, r]));
  assert.match(html, /家庭室、储藏间记 0 h/);
  assert.equal(by['家庭室'].hours_sun, 0, '说明写家庭室 0 h，数据不是');
  assert.equal(by['储藏间'].hours_sun, 0, '说明写储藏间 0 h，数据不是');
  assert.match(html, /过道也短于晒得最久的那一点/);
  assert.ok(by['过道'].hours_sun < by['过道'].max_hours, `说明写过道短于单点最长，数据是 ${by['过道'].hours_sun} vs ${by['过道'].max_hours}`);
  assert.match(html, /房间时长常比其中任一点都长/);
  const longer = sun.rooms.filter((r) => r.hours_sun > r.max_hours).length;
  assert.ok(longer > sun.rooms.length / 2, `说「常比任一点都长」，实际只有 ${longer}/${sun.rooms.length} 间`);
  for (const r of sun.rooms) {
    assert.ok(r.hours_sun >= 0 && r.hours_sun <= sun.day_length_h, `${r.name} 直射 ${r.hours_sun} h 超出白天 ${sun.day_length_h} h`);
    assert.ok(r.max_hours <= sun.max_hours_on_floor + 1e-9, `${r.name} 单点最长 ${r.max_hours} 超过全屋单点最长 ${sun.max_hours_on_floor}`);
  }
  const [h1, m1] = sun.sunrise.split(':').map(Number), [h2, m2] = sun.sunset.split(':').map(Number);
  assert.ok(Math.abs((h2 * 60 + m2 - h1 * 60 - m1) / 60 - sun.day_length_h) < 0.05, '日出日落与白天时长对不上');
});

// 把 setView() 切出来跑，用假相机记下它放的位置；再按 OrbitControls 的远近限制夹一下，自己投影墙角点。
function defaultView(aspect) {
  const src = between(app, 'function setView(', 'function render()', 'setView()');
  const pos = {};
  const camera = { aspect, position: { set(x, y, z) { Object.assign(pos, { x, y, z }); } }, lookAt() {} };
  const target = (() => { const m = /controls\.target\.set\(([^)]+)\)/.exec(app); return m[1].split(',').map(Number); })();
  const controls = { target, update() {} };
  vm.runInNewContext(src + ';setView(AZ);', { camera, controls, Math, AZ: Number(/\n  setView\((-?[\d.]+)\);/.exec(app)[1]) });
  const min = Number(/controls\.minDistance = ([\d.]+)/.exec(app)[1]);
  const max = Number(/controls\.maxDistance = ([\d.]+)/.exec(app)[1]);
  const fov = Number(/new PerspectiveCamera\(([\d.]+)/.exec(app)[1]);
  let off = [pos.x - target[0], pos.y - target[1], pos.z - target[2]];
  const d = Math.hypot(...off), clamped = Math.min(max, Math.max(min, d));
  off = off.map((v) => (v * clamped) / d);
  return { eye: off.map((v, i) => v + target[i]), target, fov, dist: clamped };
}

function worstNdc(aspect) {
  const { plan } = data, M = plan.m_per_px;
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const w of plan.walls) for (const [x, y] of w.outer) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const CX = (minX + maxX) / 2, CY = (minY + maxY) / 2;
  const { eye, target, fov, dist } = defaultView(aspect);
  const norm = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const f = norm(target.map((t, i) => t - eye[i])), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  const t = Math.tan((fov / 2) * Math.PI / 180);
  let worst = 0;
  for (const w of plan.walls) for (const [px, py] of w.outer) for (const h of [0, plan.wall_height_m]) {
    const q = [(px - CX) * M - eye[0], h - eye[1], (py - CY) * M - eye[2]];
    const z = dot(q, f);
    worst = Math.max(worst, Math.abs(dot(q, r) / (z * t * aspect)), Math.abs(dot(q, u) / (z * t)));
  }
  return { worst, dist };
}

test('6 手机竖屏到电脑：默认机位下整栋房子的墙角都在画面里（留 5% 边）', () => {
  // 画布高 330，宽 = 视口宽 − 28，电脑上页面最宽 560 → 画布 532。
  const h = Number(/#c3d \{[^}]*height: (\d+)px/.exec(html)[1]);
  assert.equal(h, 330);
  for (const vw of [320, 360, 375, 390, 412, 430, 560]) {
    const aspect = (vw - 28) / h;
    const { worst, dist } = worstNdc(aspect);
    assert.ok(worst <= 0.95, `视口 ${vw}px（画布宽高比 ${aspect.toFixed(2)}，机位距离 ${dist.toFixed(1)}）墙角跑到画面边缘外：${worst.toFixed(3)} > 0.95`);
  }
});
