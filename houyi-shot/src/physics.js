// 较真神话 · 后羿射日 —— 物理与规则核心（浏览器和 Node 共用，无依赖）
// 三关各对一条知识（knowledge.json 的 K1/K2/K3）：
//   第一关 地球附近：二维二体，平方反比引力，不算空气阻力。
//   第二、三关 太阳系俯视：日心二维二体，地球、金星按正圆轨道；离开地球那一下按「双曲线剩余速度」叠加，
//   掠过金星按「拼接圆锥曲线」把相对速度转一个角（简化写在 README 的「较真手记」）。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HOUYI = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TAU = Math.PI * 2;

  // ---------- 常数 ----------
  const EARTH = { mu: 398600.4, R: 6371 };                // km^3/s^2, km
  const AU_KM = 1.496e8;
  const V_EARTH = 29.78;                                  // km/s，地球公转速度
  const MU_SUN = V_EARTH * V_EARTH * 1;                   // (km/s)^2·AU：取地球 1 AU 正圆，保证自洽
  const R_SUN_KM = 696000;
  const R_SUN = R_SUN_KM / AU_KM;                         // AU
  const VENUS = { a: 0.7233, mu: 324859, R: 6052 };       // AU, km^3/s^2, km
  VENUS.v = Math.sqrt(MU_SUN / VENUS.a);                  // ≈35.0 km/s
  const ESCAPE_V = Math.sqrt(2 * EARTH.mu / EARTH.R);     // ≈11.19 km/s
  const PARKER_KM = 6.1e6;                                // 帕克 2024-12-24 离太阳表面约 610 万公里
  const PASS_KM = 1.0e7;                                  // 第三关过关线：离表面 1000 万公里以内（二星 700 万，三星追平帕克 610 万）
  const STAR_KM = [1.0e7, 7.0e6, 6.1e6];
  const FLYBYS = 7;                                       // 帕克一共擦过金星七次
  const MIN_ALT = 300, MAX_ALT = 40000;                   // 掠过金星离表面高度范围，km

  const WEAPONS = [
    { id: 'bow', name: '好弓', max: 0.1 },                // 约每秒一百米
    { id: 'cannon', name: '巴黎大炮', max: 1.64 },        // 一战巴黎大炮炮口速度约 1640 m/s
    { id: 'rocket', name: '火箭', max: 15 },
  ];
  const L2_MAX = 32;                                      // 第二关「神弓」：游戏设定值
  const L3_MAX = 12.5;                                      // 第三关：游戏设定值（不是帕克的真实发射速度）

  // ---------- 小工具 ----------
  function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const wrap = a => ((a % TAU) + TAU) % TAU;
  const angDiff = (a, b) => { let d = wrap(a - b); if (d > Math.PI) d -= TAU; return d; };

  // ---------- 二体圆锥曲线（二维）----------
  // r: [x,y]，v: [vx,vy]，mu 与单位一致。返回轨道参数和取点函数。
  function conic(r, v, mu) {
    const rr = Math.hypot(r[0], r[1]);
    const h = r[0] * v[1] - r[1] * v[0];
    const v2 = v[0] * v[0] + v[1] * v[1];
    const rv = r[0] * v[0] + r[1] * v[1];
    const ex = ((v2 - mu / rr) * r[0] - rv * v[0]) / mu;
    const ey = ((v2 - mu / rr) * r[1] - rv * v[1]) / mu;
    const e = Math.hypot(ex, ey);
    const p = h * h / mu;
    const E = v2 / 2 - mu / rr;
    const w = e > 1e-12 ? Math.atan2(ey, ex) : Math.atan2(r[1], r[0]);
    const dir = h >= 0 ? 1 : -1;                       // 逆时针为正
    const rp = p / (1 + e);
    const ra = e < 1 ? p / (1 - e) : Infinity;
    // 当前真近点角
    const nu0 = angDiff(Math.atan2(r[1], r[0]), w) * dir;
    const o = { mu, h, e, p, E, w, dir, rp, ra, nu0, bound: E < 0 };
    o.radius = nu => p / (1 + e * Math.cos(nu));
    o.point = nu => { const rad = o.radius(nu), th = w + dir * nu; return [rad * Math.cos(th), rad * Math.sin(th)]; };
    o.velocity = nu => {
      const k = Math.sqrt(mu / p), th = w + dir * nu;
      const vr = k * e * Math.sin(nu), vt = k * (1 + e * Math.cos(nu));
      return [vr * Math.cos(th) - dir * vt * Math.sin(th), vr * Math.sin(th) + dir * vt * Math.cos(th)];
    };
    o.nuMax = e < 1 ? Infinity : Math.acos(-1 / e) * 0.999; // 双曲线渐近线
    return o;
  }
  // 从 nuA 往前走到 nuB（nuB>nuA），按开普勒第二定律给时间
  function flightTime(o, nuA, nuB, steps = 400) {
    let t = 0; const d = (nuB - nuA) / steps;
    for (let i = 0; i < steps; i++) { const nu = nuA + (i + 0.5) * d; const r = o.radius(nu); t += r * r / Math.abs(o.h) * d; }
    return t;
  }

  // ---------- 第一关：从地面射出去 ----------
  // speed km/s，angle 弧度（0=朝东水平，π/2=竖直向上）。发射点在地球「顶上」[0,R]。
  function shootEarth(speed, angle) {
    // 正竖直发射时角动量为零、圆锥曲线退化成直线；偏 0.1° 让公式不崩，结果差别看不出来
    if (Math.abs(Math.cos(angle)) < 2e-3) angle += (Math.cos(angle) >= 0 ? -1 : 1) * 2e-3;
    const r = [0, EARTH.R];
    const v = [speed * Math.cos(angle), speed * Math.sin(angle)];
    const o = conic(r, v, EARTH.mu);
    const res = { speed, angle, orbit: o, escaped: o.E >= 0 };
    if (res.escaped) {
      res.outcome = 'escaped';
      res.nuEnd = Math.min(o.nuMax, o.nu0 + Math.PI * 0.98);
      res.maxAlt = Infinity;
    } else {
      // 落地：r=R 的另一个交点，关于拱线对称 —— 往前走的那一个
      let nuLand = -o.nu0; while (nuLand <= o.nu0 + 1e-9) nuLand += TAU;
      res.outcome = 'landed';
      res.nuEnd = nuLand;
      res.maxAlt = o.nu0 > 0 ? o.ra - EARTH.R : 0;     // 往外飞（真近点角在 0 到 π）会经过远地点；往下射就是 0
      const land = o.point(nuLand);
      const arc = Math.abs(angDiff(Math.atan2(land[1], land[0]), Math.PI / 2));
      res.range = arc * EARTH.R;                        // 沿地面量的距离 km
      res.time = flightTime(o, o.nu0, nuLand);          // s
    }
    return res;
  }

  // ---------- 太阳系：第二、三关 ----------
  // 画面约定：太阳在原点，地球在正下方 [0,-1] AU，往右（逆时针）跑。
  const EARTH_POS = [0, -1];
  const EARTH_VEL = [V_EARTH, 0];
  function launchHelio(speed, angle) {
    const v = [EARTH_VEL[0] + speed * Math.cos(angle), EARTH_VEL[1] + speed * Math.sin(angle)];
    return conic(EARTH_POS, v, MU_SUN);
  }
  const kmAboveSun = rpAU => rpAU * AU_KM - R_SUN_KM;

  function shootSun(speed, angle) {
    const o = launchHelio(speed, angle);
    let outcome;
    // 只算往前飞的这一段会不会先经过近日点
    // 闭合轨道迟早经过近日点；双曲线只有还没过近日点时才会经过
    const closest = (o.bound || o.nu0 < 0) ? o.rp : 1;
    if (closest <= R_SUN) outcome = 'hitSun';
    else if (!o.bound) outcome = 'escapedSystem';
    else outcome = 'miss';
    return { speed, angle, orbit: o, outcome, closestAU: closest, closestKm: kmAboveSun(closest) };
  }

  // 第三关：发射后在金星轨道（往里穿）的位置一次次掠过金星
  function nextInboundCrossing(o, fromNu) {
    if (o.rp >= VENUS.a || (o.bound && o.ra < VENUS.a - 1e-9)) return null;
    const c = (o.p / VENUS.a - 1) / o.e; if (Math.abs(c) > 1) return null;
    let nu = -Math.acos(c);                             // 往里穿：真近点角为负
    while (nu <= fromNu + 1e-6) { if (!o.bound) return null; nu += TAU; }
    return nu;
  }
  // 在 posAU 处、日心速度 v 的箭掠过金星。offset 为瞄准点在「相对速度右手侧」的符号（+1/-1），alt 为离金星表面 km
  function flyby(pos, v, side, alt) {
    const th = Math.atan2(pos[1], pos[0]);
    const vv = [-Math.sin(th) * VENUS.v, Math.cos(th) * VENUS.v]; // 金星逆时针正圆
    const rel = [v[0] - vv[0], v[1] - vv[1]];
    const vrel = Math.hypot(rel[0], rel[1]);
    const rp = VENUS.R + clamp(alt, MIN_ALT, MAX_ALT);
    const delta = 2 * Math.asin(1 / (1 + rp * vrel * vrel / VENUS.mu));
    // 从相对速度右手侧（b 在右）经过：引力把箭往左拉 —— 逆时针转；左手侧反之
    const s = side >= 0 ? 1 : -1;
    const c = Math.cos(s * delta), sn = Math.sin(s * delta);
    const out = [rel[0] * c - rel[1] * sn, rel[0] * sn + rel[1] * c];
    // 「金星前面」= 瞄准点落在金星运动方向那一侧
    const right = [rel[1] / vrel, -rel[0] / vrel];      // 相对速度的右手法向
    const vvHat = [vv[0] / VENUS.v, vv[1] / VENUS.v];
    const rightIsFront = right[0] * vvHat[0] + right[1] * vvHat[1] > 0;
    const front = (s > 0) === rightIsFront;
    return { v: [out[0] + vv[0], out[1] + vv[1]], delta, vrel, rel, venusVel: vv, front, alt: rp - VENUS.R };
  }
  // 「从金星前面过」对应哪一侧（+1 右手 / -1 左手）
  function frontSide(pos, v) { return flyby(pos, v, 1, MIN_ALT).front ? 1 : -1; }

  // 整局第三关（给自动玩家和测试用）：launch {speed, angle}，chooser(i, state) → {side, alt}
  function runLevel3(launch, chooser) {
    let o = launchHelio(launch.speed, launch.angle);
    let nu = o.nu0, best = o.rp, log = [];
    for (let i = 0; i < FLYBYS; i++) {
      const nuX = nextInboundCrossing(o, nu - 1e-9 + (i === 0 ? 0 : 1e-3));
      if (nuX == null) break;
      const pos = o.point(nuX), v = o.velocity(nuX);
      const pick = chooser(i, { pos, v, orbit: o });
      const fb = flyby(pos, v, pick.side, pick.alt);
      o = conic(pos, fb.v, MU_SUN); nu = o.nu0;
      best = Math.min(best, o.rp);
      log.push({ i, front: fb.front, alt: fb.alt, rpKm: kmAboveSun(o.rp) });
    }
    return { bestKm: kmAboveSun(best), flybys: log.length, log, passed: kmAboveSun(best) <= PASS_KM, orbit: o };
  }

  // ---------- 自动玩家（消融检验用）----------
  // know: {K1,K2,K3}，缺省都懂。jitter: 手抖（角度 ±deg、力度少几成），按种子可复现。
  function makeAgent(know = {}, seed = 1, jitterDeg = 10) {
    const K = Object.assign({ K1: true, K2: true, K3: true }, know);
    const r = rng(seed);
    const jit = () => (r() * 2 - 1) * jitterDeg * Math.PI / 180;
    const pow = () => 0.9 + r() * 0.1;
    return {
      know: K,
      level1() {
        if (K.K1) return { weapon: 'rocket', speed: Math.min(15, ESCAPE_V * 1.08 + r() * 2), angle: Math.PI / 2 + jit() * 4 };
        // 误解：「飞出大气层（约 100 公里）就自由了」，按地面重力算要多快
        const g = EARTH.mu / (EARTH.R * EARTH.R) * 1000;  // m/s^2
        const need = Math.sqrt(2 * g * 100e3) / 1000 * (1 + r() * 0.5);
        return { weapon: 'rocket', speed: need, angle: Math.PI / 2 + jit() };
      },
      level2() {
        const ang = K.K2 ? Math.PI : Math.PI / 2;        // 懂：往地球前进的反方向射；误解：对准太阳（正上方）
        return { speed: L2_MAX * pow(), angle: ang + jit() };
      },
      level3() {
        const ang = K.K2 ? Math.PI : Math.PI / 2;
        return {
          launch: { speed: L3_MAX * pow(), angle: ang + jit() },
          chooser: (i, st) => {
            const fs = frontSide(st.pos, st.v);
            // 误解：「从哪边绕都一样」—— 随手挑一边
            const side = K.K3 ? fs : (r() < 0.5 ? 1 : -1);
            return { side, alt: MIN_ALT + r() * 3000 };
          },
        };
      },
    };
  }
  function episode(agent) {
    const a1 = agent.level1(); const s1 = shootEarth(a1.speed, a1.angle);
    const a2 = agent.level2(); const s2 = shootSun(a2.speed, a2.angle);
    const a3 = agent.level3(); const s3 = runLevel3(a3.launch, a3.chooser);
    return { l1: s1.outcome === 'escaped', l2: s2.outcome === 'hitSun', l3: s3.passed, l3km: s3.bestKm };
  }

  return {
    TAU, EARTH, AU_KM, V_EARTH, MU_SUN, R_SUN, R_SUN_KM, VENUS, ESCAPE_V, PARKER_KM, PASS_KM, STAR_KM, FLYBYS, MIN_ALT, MAX_ALT,
    WEAPONS, L2_MAX, L3_MAX, EARTH_POS, EARTH_VEL,
    rng, clamp, angDiff, conic, flightTime, shootEarth, launchHelio, shootSun, kmAboveSun,
    nextInboundCrossing, flyby, frontSide, runLevel3, makeAgent, episode,
  };
});
