'use strict';
// 后羿射日：物理数字与「知识要承重」消融检验。
// 消融做法照 HKUDS/Game-Anything：同一个自动玩家写两份，一份懂规则，一份按 knowledge.json 登记的误解行事，
// 同种子对打，差距必须出来；另跑一组只换种子的对照，差距必须接近零。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../src/physics.js');

const dir = path.join(__dirname, '..');
const N = 300;
function rate(know, seed0 = 1, n = N) {
  const c = { l1: 0, l2: 0, l3: 0, flybys: 0 };
  for (let i = 0; i < n; i++) {
    const a = P.makeAgent(know, seed0 + i);
    const e = P.episode(a);
    c.l1 += e.l1; c.l2 += e.l2; c.l3 += e.l3;
    c.flybys += P.runLevel3(a.level3().launch, a.level3().chooser).flybys;
  }
  for (const k in c) c[k] /= n;
  return c;
}

test('K1 数字：逃逸速度约 11.19 km/s，好弓竖直只飞约 510 米高', () => {
  assert.ok(Math.abs(P.ESCAPE_V - 11.19) < 0.01, `逃逸速度 ${P.ESCAPE_V}`);
  const bow = P.shootEarth(0.1, Math.PI / 2);
  assert.equal(bow.outcome, 'landed');
  assert.ok(Math.abs(bow.maxAlt - 0.51) < 0.02, `好弓最高 ${bow.maxAlt} km，应约 0.51`);
  assert.equal(P.shootEarth(11.1, Math.PI / 2).outcome, 'landed', '11.1 km/s 应落回');
  assert.equal(P.shootEarth(11.3, Math.PI / 2).outcome, 'escaped', '11.3 km/s 应飞出');
  assert.equal(P.shootEarth(11.3, 0.3).outcome, 'escaped', '逃逸只看速度，不看方向（没有空气）');
  const bow45 = P.shootEarth(0.1, Math.PI / 4);
  assert.ok(bow45.range > 0.9 && bow45.range < 1.1, `好弓 45° 射程 ${bow45.range} km，应约 1 公里`);
});

test('K2 数字：反着地球跑的方向射撞进太阳，对准太阳射会飞出太阳系', () => {
  assert.equal(P.shootSun(P.L2_MAX, Math.PI).outcome, 'hitSun');
  const atSun = P.shootSun(P.L2_MAX, Math.PI / 2);
  assert.equal(atSun.outcome, 'escapedSystem', `对准太阳：${atSun.outcome}`);
  assert.ok(atSun.closestKm > 5e7, `对准太阳最近 ${atSun.closestKm} km，应在几千万公里外`);
  // 顺着地球跑的方向射：更快，离太阳更远
  assert.notEqual(P.shootSun(P.L2_MAX, 0).outcome, 'hitSun');
});

test('K3 数字：从金星前面过每次都更近、后面过每次都更远；全对能追平帕克', () => {
  let o = P.launchHelio(P.L3_MAX, Math.PI), nu = o.nu0;
  for (let i = 0; i < 5; i++) {
    const nx = P.nextInboundCrossing(o, nu + (i ? 1e-3 : 0)); assert.ok(nx != null, `第 ${i + 1} 次应能碰到金星轨道`);
    const pos = o.point(nx), v = o.velocity(nx);
    const fs = P.frontSide(pos, v);
    const front = P.conic(pos, P.flyby(pos, v, fs, P.MIN_ALT).v, P.MU_SUN);
    const back = P.conic(pos, P.flyby(pos, v, -fs, P.MIN_ALT).v, P.MU_SUN);
    assert.ok(front.rp < o.rp, `第 ${i + 1} 次前面过应更近`);
    assert.ok(back.rp > o.rp, `第 ${i + 1} 次后面过应更远`);
    o = front; nu = o.nu0;
  }
  const best = P.runLevel3({ speed: P.L3_MAX, angle: Math.PI }, (i, st) => ({ side: P.frontSide(st.pos, st.v), alt: P.MIN_ALT }));
  assert.equal(best.flybys, P.FLYBYS);
  assert.ok(best.bestKm <= P.PARKER_KM && best.bestKm > 5.5e6, `满分打法最近 ${best.bestKm} km，应在 550–610 万之间`);
});

test('消融：每条知识只卡死自己那一关，懂的玩家稳过', () => {
  const full = rate({});
  assert.ok(full.l1 >= 0.95 && full.l2 >= 0.95 && full.l3 >= 0.9, `懂行玩家通过率 ${JSON.stringify(full)}`);
  assert.ok(full.flybys >= 6.5, `样本里真掠过了金星：平均 ${full.flybys} 次`);
  const no1 = rate({ K1: false }), no2 = rate({ K2: false }), no3 = rate({ K3: false });
  assert.equal(no1.l1, 0, `K1 误解第一关应全军覆没：${no1.l1}`);
  assert.equal(no2.l2, 0, `K2 误解第二关应全军覆没：${no2.l2}`);
  assert.ok(no3.l3 < 0.2, `K3 误解第三关通过率应低于 0.2：${no3.l3}`);
  assert.ok(no3.flybys >= 6.5, `K3 误解玩家也真掠过了金星：平均 ${no3.flybys} 次`);
  // 只拿掉一条，别的关不受影响 —— 证明三条是分开承重的
  assert.ok(no1.l2 >= 0.95 && no1.l3 >= 0.9, `拿掉 K1 不该影响二三关：${JSON.stringify(no1)}`);
  assert.ok(no3.l1 >= 0.95 && no3.l2 >= 0.95, `拿掉 K3 不该影响一二关：${JSON.stringify(no3)}`);
  // K2 同时承重第三关：对准太阳射，金星借力也救不回来
  assert.ok(no2.l3 < 0.05, `拿掉 K2 第三关也应失败：${no2.l3}`);
});

test('对照：只换种子、不换知识，差距接近零', () => {
  const a = rate({}, 1), b = rate({}, 10001);
  for (const k of ['l1', 'l2', 'l3']) assert.ok(Math.abs(a[k] - b[k]) <= 0.05, `${k} 对照差距 ${a[k]} vs ${b[k]}`);
  const c = rate({ K3: false }, 1), d = rate({ K3: false }, 10001);
  assert.ok(Math.abs(c.l3 - d.l3) <= 0.08, `K3 误解对照差距 ${c.l3} vs ${d.l3}`);
});

test('knowledge.json：每条规则字段齐全、有出处、对得上关卡', () => {
  const k = JSON.parse(fs.readFileSync(path.join(dir, 'knowledge.json'), 'utf8'));
  assert.equal(k.rules.length, 3);
  k.rules.forEach((r, i) => {
    assert.equal(r.id, `K${i + 1}`); assert.equal(r.level, i + 1);
    for (const f of ['statement', 'boundary', 'boundaryNote', 'misconception', 'misconceptionSource', 'source', 'mechanic', 'verification'])
      assert.ok(typeof r[f] === 'string' && r[f].length > 4, `${r.id} 缺 ${f}`);
  });
});

test('页面接线：脚本、素材、试玩钩子都在', () => {
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.match(html, /src="src\/physics\.js"/);
  assert.match(html, /window\.__PLAYTEST__\s*=/);
  for (const m of html.matchAll(/assets\/\$\{n\}\.svg/g)) assert.ok(m);
  for (const n of ['S007-side-focused', 'S003-side-happy', 'S001-host-puzzled']) assert.ok(fs.existsSync(path.join(dir, 'assets', `${n}.svg`)), `缺素材 ${n}`);
  assert.doesNotMatch(html, /https?:\/\/(?!github\.com)/, '页面不该从外面加载东西');
});
