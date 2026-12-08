// 小橘四点要饭 浏览器验收（手动跑，不进 CI）。用本机已装的 Playwright，默认用它自带的 Chromium。
//   cd xiaoju-4am && python3 -m http.server 8981 --bind 127.0.0.1
//   NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <输出目录> [页面地址] [--chrome] [--quick]
// 页面地址默认 http://127.0.0.1:8981/index.html；--chrome 改用本机 Chrome 加 Metal（有真 GPU，帧率才算数）；--quick 自动驾驶每档只跑 3 个种子；--symptoms 只跑 A11、A12。
// 做的事（对应 SPEC.md 验收）：A2/A3 两个手机视口用真实鼠标从开场玩到结局、按钮可见可点；触屏按住往下拉能倒粮；
// A8 四个固定机位；A9 倒粮中界面元素不重叠；A4–A7 四档自动驾驶跨种子统计；另拍桌面默认档和开局 30 秒连拍。
// 12-08 试玩反馈后加：A11 猫在屏幕上的宽高比与原图一致（「小橘身体太长」）；A12「真人触屏」档：真实触摸拖动、按人手误差瞄准，
// 统计倒进碗的粒数占比与拇指挡住碗的比例（「有点难倒准盘子」）。A12 要实时玩，软渲染帧率不够时结果不可信，用 --chrome 跑。
// 绿了只说明能跑、能玩完、数字在阈值里；截图要逐张打开看，手感和声音要人试。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); if (i < 0) return false; args.splice(i, 1); return true; };
const useChrome = flag('--chrome');
const quick = flag('--quick');
const onlySymptoms = flag('--symptoms');   // 只跑 A11、A12（试玩反馈修复前后对比用）
const out = args[0] || 'check-out';
const base = args[1] || 'http://127.0.0.1:8981/index.html';
fs.mkdirSync(out, { recursive: true });

const PHONES = {
  iphone: { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  android: { viewport: { width: 412, height: 700 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 };
const report = { base, browser: useChrome ? 'chrome+metal' : 'playwright-chromium', when: new Date().toISOString(), checks: [], shots: [], runs: {} };
let failed = 0;
const check = (name, pass, detail) => {
  report.checks.push({ name, pass: !!pass, detail });
  if (!pass) failed++;
  console.log(pass ? 'ok  ' : 'FAIL', name, detail == null ? '' : JSON.stringify(detail));
};
const url = (q) => base.replace(/[?#].*$/, '') + q;
const origin = new URL(base).origin;

async function open(browser, ctxOpts, query) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [], stray = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
  page.on('request', (r) => { const u = r.url(); if (u.startsWith('data:') || u.startsWith('blob:')) return; if (!u.startsWith(origin)) stray.push(u); });
  const t0 = Date.now();
  await page.goto(url(query), { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__PLAYTEST__ && (window.__PLAYTEST__.ready || window.__PLAYTEST__.error), null, { polling: 250, timeout: 180000 });
  const loadMs = Date.now() - t0;
  const err = await page.evaluate(() => window.__PLAYTEST__.error);
  return { ctx, page, errors, stray, loadMs, err };
}
const snap = (page) => page.evaluate(() => window.__PLAYTEST__.snapshot());
async function shot(page, name, meta) {
  const file = name + '.png';
  await page.screenshot({ path: path.join(out, file) });
  const s = await snap(page);
  report.shots.push({ file, phase: s && s.phase, t: s && +s.t.toFixed(2), inBowl: s && s.inBowl, spilled: s && s.spilled, wake: s && Math.round(s.wake), meow: s && Math.round(s.meow), view: s && s.view, viewOk: s && s.viewOk, ...(meta || {}) });
  return file;
}
async function waitPhase(page, phases, timeout) {
  await page.waitForFunction((ph) => { const s = window.__PLAYTEST__.snapshot(); return s && ph.includes(s.phase); }, phases, { polling: 100, timeout });
}
async function waitVisible(page, sel, timeout) {
  await page.waitForFunction((sel) => { const e = document.querySelector(sel); return e && !e.closest('[hidden]'); }, sel, { polling: 100, timeout });
}
const button = (page, sel) => page.evaluate((sel) => {
  const e = document.querySelector(sel);
  if (!e) return { found: false };
  const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, hit = document.elementFromPoint(cx, cy);
  return { found: true, visible: !e.closest('[hidden]'), inside: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth,
    hit: hit === e || e.contains(hit), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], vw: innerWidth, vh: innerHeight };
}, sel);
const rects = (page, sels) => page.evaluate((sels) => sels.map((s) => {
  const e = document.querySelector(s);
  if (!e || e.closest('[hidden]')) return null;
  const r = e.getBoundingClientRect();
  return { sel: s, x: r.left, y: r.top, w: r.width, h: r.height };
}).filter(Boolean), sels);
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// 真实鼠标玩一局：按住、往下拉到约六成倾斜、看落点左右修，小橘来蹭就松手（像人一样）
async function playByHand(page, vp, tag, burst) {
  const W = vp.width, H = vp.height;
  await waitVisible(page, '#c-start', 30000);
  if (burst) await shot(page, `${tag}-00-opening`);
  const b1 = await button(page, '#btn-wake');
  check(`A3 ${tag} 开场按钮完整在可视区且点得到`, b1.visible && b1.inside && b1.hit, b1);
  await page.click('#btn-wake');
  await waitPhase(page, ['kitchen'], 20000);
  const px = W * 0.5, py = H * 0.5, downPx = 0.62 * 0.24 * H;
  let pressed = false, mx = px, seen = 0, frames = 0;
  const t0 = Date.now(), fpsSamples = [];
  let nextBurst = burst ? 0 : Infinity, burstN = 1, pourShot = false;
  while (Date.now() - t0 < 160000) {
    const s = await snap(page);
    if (!s || s.phase !== 'kitchen') break;
    frames++;
    if (s.fps > 0) fpsSamples.push(s.fps);
    const busy = s.cat === 'Approach' || s.cat === 'Rub';
    if (busy) {
      if (pressed) { await page.mouse.up(); pressed = false; }
    } else {
      if (!pressed) { mx = px; await page.mouse.move(px, py); await page.mouse.down(); pressed = true; seen = s.landSamples; }
      if (s.landSamples > seen) { mx -= Math.max(-1, Math.min(1, s.landErr)) * 18; seen = s.landSamples; }
      await page.mouse.move(mx, py + downPx, { steps: 2 });
    }
    const el = (Date.now() - t0) / 1000;
    if (el >= nextBurst && burstN <= 15) { await shot(page, `${tag}-burst-${String(burstN).padStart(2, '0')}`, { real: +el.toFixed(1) }); burstN++; nextBurst += 2; }
    if (!pourShot && s.inBowl >= 15) { await shot(page, `${tag}-pouring`); pourShot = true; }
    await page.waitForTimeout(110);
  }
  if (pressed) await page.mouse.up();
  const s = await snap(page);
  report.runs[`hand-${tag}`] = { phase: s.phase, t: s.resultTime || s.t, spilled: s.spilled, inBowl: s.inBowl, rubs: s.rubs, real: (Date.now() - t0) / 1000,
    fpsMedian: fpsSamples.length ? fpsSamples.sort((a, b) => a - b)[fpsSamples.length >> 1] : 0 };
  return s;
}

// ---- A12「真人触屏」：拇指按住、往下拉、看落点修正，带人手误差 ----
// 人设（不是真人数据）：按在界面让你按的地方——页面有拇指区就按拇指区，没有就按袋子本身；想倒到六成斜（σ 0.1）；
// 拇指往下拉时沿弧线往右偏（半径 280 px）；每 0.3 s 看一次、按看到的偏差修：有落点圈就把圈对准碗（误差 σ 0.08 单位）；
// 没有落点圈、也还没看到猫粮落下时，凭直觉把袋子挪到碗的正上方；看到猫粮落下后按落点修（误差 σ 0.15）。
// 修正 45 px/单位；拇指盖住碗时看不见落点、不修；手抖 σ 3 px；小橘来蹭时 0.5 s 后才注意到，六成会停手。
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(r) { const u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
async function humanTouchRound(page, cdp, vp, seed) {
  const W = vp.width, H = vp.height, r = rng(seed * 97 + 13);
  await page.evaluate((s) => { const P = window.__PLAYTEST__; P.cmd('auto:'); P.setSeed(s); P.cmd('wake'); }, seed);
  await waitPhase(page, ['kitchen'], 20000);
  await page.waitForTimeout(300);
  let s = await snap(page);
  const pad = await page.evaluate(() => { const e = document.getElementById('pad'); if (!e || e.closest('[hidden]')) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height * 0.3 }; });
  const press = pad ? { x: pad.x + gauss(r) * 12, y: pad.y + gauss(r) * 10 } : { x: s.bagSX * W + gauss(r) * 12, y: s.bagSY * H + gauss(r) * 10 };
  // XJ_TILT 只给探索用（默认 0.6）：12-08 试过 0.9（一上手就拉到底），整局进碗率掉到 71%，那是「倒快撒得开」的设计取舍
  const target = Math.max(0.35, Math.min(1, (+process.env.XJ_TILT || 0.6) + gauss(r) * 0.1)) * (s.tiltDrag || 0.24) * H;   // 拉到底的距离：旧版 0.24 屏高，新版页面会报
  let pressed = false, cx = press.x, down = 0, lastLook = 0, seen = s.landSamples, noticedAt = -1, heed = true, lastRubs = s.rubs;
  let occluded = 0, pourTicks = 0, landedOnce = false, earlyAt = -1, early = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    s = await snap(page);
    if (!s || s.phase !== 'kitchen') break;
    const t = (Date.now() - t0) / 1000;
    if (s.rubs !== lastRubs) { lastRubs = s.rubs; noticedAt = -1; heed = r() < 0.6; }
    const busy = s.cat === 'Approach' || s.cat === 'Rub';
    if (busy && noticedAt < 0) noticedAt = t;
    if (busy && heed && t - noticedAt >= 0.5) {
      if (pressed) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); pressed = false; down = 0; }
      await page.waitForTimeout(100); continue;
    }
    if (!pressed) {
      cx = press.x + gauss(r) * 6;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: press.y }] });
      pressed = true; down = 0;
    }
    down = Math.min(target, down + target * 0.25);
    // 拇指遮挡：指尖一个半径 20 px 的圆，加上往右下 150 px 的拇指肚（6 个半径 24 px 的圆近似），和碗在屏幕上的外框相交就算挡住
    const covers = (tx, ty) => {
      const b = { x0: s.bowlX0 * W, y0: s.bowlY0 * H, x1: s.bowlX1 * W, y1: s.bowlY1 * H };
      for (let i = 0; i <= 5; i++) {
        const px = tx + 50 * i / 5, py = ty + 150 * i / 5, rad = i === 0 ? 20 : 24;
        const qx = Math.max(b.x0, Math.min(px, b.x1)), qy = Math.max(b.y0, Math.min(py, b.y1));
        if ((px - qx) ** 2 + (py - qy) ** 2 < rad * rad) return true;
      }
      return false;
    };
    const hidden = covers(cx + down * down / 560, press.y + down);
    // 拇指盖住碗时看不见落点，这一下不修（落点圈画在碗上，一样被盖住）
    if (t - lastLook >= 0.3 && !hidden) {
      lastLook = t;
      let err = null;
      if (s.aimShown) err = s.aimErr + gauss(r) * 0.08;
      else if (s.landSamples > seen) { err = s.landErr + gauss(r) * 0.15; seen = s.landSamples; landedOnce = true; }
      if (err != null) cx -= Math.max(-1, Math.min(1, err)) * 45;
      else if (!landedOnce) cx += ((s.bowlX0 + s.bowlX1) / 2 - s.bagSX) * W * 0.5;   // 还没看到落点：把袋子往碗正上方挪
    }
    const arc = down * down / (2 * 280);
    const tx = cx + arc + gauss(r) * 3, ty = press.y + down;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: tx, y: ty }] });
    if (s.tilt > 30) { pourTicks++; if (covers(tx, ty)) occluded++; }
    // 开头 10 粒：倒出第 10 粒后 0.6 s（落定）时碗里的占比，看「一上手倒不倒得准」
    if (earlyAt < 0 && s.spawned >= 10) earlyAt = t;
    if (earlyAt >= 0 && early == null && t - earlyAt >= 0.6) early = s.inBowl / Math.max(1, s.spawned);
    await page.waitForTimeout(100);
  }
  if (pressed) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  if (s && (s.phase === 'eating' || s.phase === 'toBed')) await waitPhase(page, ['end'], 20000).catch(() => {});
  const f = await snap(page);
  return { seed, phase: f.phase, won: f.resultWon, t: +f.resultTime.toFixed(1), inBowl: f.inBowl, spawned: f.spawned, spilled: f.resultSpilled,
    ratio: +(f.inBowl / Math.max(1, f.spawned)).toFixed(3), early: early == null ? null : +early.toFixed(3), occluded: +(occluded / Math.max(1, pourTicks)).toFixed(3), press: pad ? 'pad' : 'bag', fps: s ? +s.fps.toFixed(0) : 0 };
}

// A12 按下就拖：手指按下后同一帧就往下拉，倾斜仍要按按下点算（12-09 发现 Unity 每帧只读一次鼠标位置，起点会记成拖动后的位置）
async function pressThenDrag(browser) {
  const vp = PHONES.iphone, W = vp.viewport.width, H = vp.viewport.height;
  const { ctx, page } = await open(browser, vp, '?');
  await page.evaluate(() => window.__PLAYTEST__.cmd('wake'));
  await waitPhase(page, ['kitchen'], 20000);
  const rows = [];
  for (const frac of [0.3, 0.5, 0.7]) {
    const s0 = await snap(page);
    const full = (s0.tiltDrag || 0.24) * H, x = W / 2, y = H * 0.55;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + full * frac);
    await page.waitForTimeout(600);
    const s = await snap(page);
    const want = Math.max(0, Math.min(1, frac)) * 125;
    rows.push({ frac, want: Math.round(want), got: Math.round(s.tilt) });
    await page.mouse.up(); await page.waitForTimeout(500);
  }
  report.runs.pressThenDrag = rows;
  check('A12 按下就拖：倾斜按按下点算（每次误差 ≤ 5°）', rows.every((r) => Math.abs(r.got - r.want) <= 5), rows);
  await ctx.close();
}

async function humanTouchBatch(browser) {
  const vp = PHONES.iphone;
  const { ctx, page, errors } = await open(browser, vp, '?');
  const cdp = await ctx.newCDPSession(page);
  const seeds = quick ? [1, 2] : [1, 2, 3, 4, 5, 6];
  const rows = [];
  for (const seed of seeds) { const row = await humanTouchRound(page, cdp, vp.viewport, seed); rows.push(row); console.log('  真人触屏', JSON.stringify(row)); }
  await shot(page, 'human-touch-last');
  const mean = (k) => rows.reduce((a, b) => a + b[k], 0) / rows.length;
  report.runs.humanTouch = rows;
  check('A12 真人触屏档：倒进碗的占比平均 ≥ 70%', mean('ratio') >= 0.7, { ratio: +mean('ratio').toFixed(3), each: rows.map((r) => r.ratio), won: rows.filter((r) => r.won).length + '/' + rows.length });
  const er = rows.filter((r) => r.early != null);
  const earlyMean = er.length ? er.reduce((a, b) => a + b.early, 0) / er.length : 0;
  check('A12 真人触屏档：开头 10 粒进碗的占比平均 ≥ 70%', earlyMean >= 0.7, { early: +earlyMean.toFixed(3), each: rows.map((r) => r.early) });
  check('A12 真人触屏档：倒粮时拇指挡住碗的比例平均 ≤ 10%', mean('occluded') <= 0.1, { occluded: +mean('occluded').toFixed(3), each: rows.map((r) => r.occluded), press: rows[0] && rows[0].press });
  check('A12 跑完无页面报错', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
}

async function aspectChecks(browser) {
  // A11：两只猫在屏幕上的宽高比 vs 原图（贴图）宽高比，偏差 ≤ 3%。卧室开场、厨房倒粮、吃饭三个场景，另核贴图和 lumao 原图
  const dev = (a, b) => +(Math.abs(a / b - 1) * 100).toFixed(1);
  const rows = [];
  for (const v of ['hero', 'pour']) {
    const { ctx, page } = await open(browser, PHONES.iphone, `?view=${v}`);
    await page.waitForTimeout(500);
    const s = await snap(page);
    rows.push({ where: v === 'hero' ? '卧室·小橘' : '厨房·小橘', asp: +s.xjAsp.toFixed(3), img: +s.xjImg.toFixed(3), dev: dev(s.xjAsp, s.xjImg) });
    if (v === 'pour') {
      rows.push({ where: '厨房·三花', asp: +s.shAsp.toFixed(3), img: +s.shImg.toFixed(3), dev: dev(s.shAsp, s.shImg) });
      rows.push({ where: '贴图 vs lumao 原图 960×819', asp: +(s.xjTexW / s.xjTexH).toFixed(3), img: +(960 / 819).toFixed(3), dev: dev(s.xjTexW / s.xjTexH, 960 / 819) });
    }
    await ctx.close();
  }
  {
    const { ctx, page } = await open(browser, PHONES.iphone, '?');
    const s = await page.evaluate(() => { const P = window.__PLAYTEST__; P.cmd('auto:good'); P.setSeed(7); let s, g = 0; do { P.step(500); s = P.snapshot(); } while (s.phase !== 'eating' && g++ < 200); P.step(1600); P.cmd('freeze:1'); return P.snapshot(); });
    await page.waitForTimeout(500);
    const s2 = await snap(page);
    rows.push({ where: '吃饭·小橘', asp: +s2.xjAsp.toFixed(3), img: +s2.xjImg.toFixed(3), dev: dev(s2.xjAsp, s2.xjImg), phase: s.phase });
    await shot(page, 'eating-iphone');
    await ctx.close();
  }
  report.runs.aspect = rows;
  for (const r of rows) check(`A11 宽高比 ${r.where} 偏差 ≤ 3%`, r.dev <= 3, r);
}

async function autopilotBatch(browser) {
  const { ctx, page, errors } = await open(browser, { viewport: { width: 390, height: 664 }, deviceScaleFactor: 1 }, '?');
  const seeds = quick ? [1, 2, 3] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const res = {};
  for (const mode of ['good', 'hand', 'reckless', 'slow']) {
    res[mode] = [];
    for (const seed of seeds) {
      const t0 = Date.now();
      const r = await page.evaluate(([mode, seed]) => {
        const P = window.__PLAYTEST__;
        P.cmd('auto:' + mode); P.setSeed(seed);
        let s = P.snapshot(), maxWake = 0, maxMeow = 0, guard = 0;
        while (guard++ < 80) {
          P.step(2500); s = P.snapshot();
          if (s.phase === 'kitchen') { maxWake = Math.max(maxWake, s.wake); maxMeow = Math.max(maxMeow, s.meow); }
          if (s.phase === 'end' || s.phase === 'fail') break;
        }
        return { phase: s.phase, won: s.resultWon, t: +s.resultTime.toFixed(1), spilled: s.resultSpilled, inBowl: s.inBowl, rubs: s.rubs, meows: s.meows, spawned: s.spawned, maxWake: Math.round(maxWake), maxMeow: Math.round(maxMeow), simT: +s.simT.toFixed(1) };
      }, [mode, seed]);
      r.seed = seed; r.ms = Date.now() - t0;
      res[mode].push(r);
    }
    const won = res[mode].filter((r) => r.won).length;
    console.log(`  ${mode}: ${won}/${seeds.length} 赢，用时`, res[mode].map((r) => r.t).join(' '), '撒', res[mode].map((r) => r.spilled).join(' '));
  }
  // 输了能重来：莽撞输一局后 reset，再用精准档能赢
  const rec = await page.evaluate(() => {
    const P = window.__PLAYTEST__;
    P.cmd('auto:reckless'); P.setSeed(3);
    let s, g = 0; do { P.step(2500); s = P.snapshot(); } while (s.phase !== 'fail' && s.phase !== 'end' && g++ < 80);
    const first = s.phase;
    P.cmd('auto:good'); P.reset();
    g = 0; do { P.step(2500); s = P.snapshot(); } while (s.phase !== 'fail' && s.phase !== 'end' && g++ < 80);
    return { first, after: s.phase, won: s.resultWon };
  });
  report.runs.autopilot = res; report.runs.recover = rec;
  const rate = (m) => res[m].filter((r) => r.won).length / res[m].length;
  const avg = (m, k, f) => { const xs = res[m].filter(f || (() => true)).map((r) => r[k]); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; };
  check('A4 精准档胜率 ≥ 90%，平均倒粮 20–50 s', rate('good') >= 0.9 && avg('good', 't', (r) => r.won) >= 20 && avg('good', 't', (r) => r.won) <= 50, { rate: rate('good'), avgT: +avg('good', 't', (r) => r.won).toFixed(1) });
  check('A5 手抖档胜率在 30%–90%', rate('hand') >= 0.3 && rate('hand') <= 0.9, { rate: rate('hand') });
  check('A6 莽撞档输 ≥ 80%', rate('reckless') <= 0.2, { rate: rate('reckless') });
  check('A6 磨蹭档输 ≥ 80%', rate('slow') <= 0.2, { rate: rate('slow') });
  check('A6 莽撞输了 reset 后精准档能赢', rec.first === 'fail' && rec.after === 'end' && rec.won, rec);
  check('A7 精准档每局都被蹭过', res.good.every((r) => r.rubs >= 1), { rubs: res.good.map((r) => r.rubs) });
  check('A7 手抖档有撒粮、莽撞档每局撒 ≥ 15 粒', res.hand.some((r) => r.spilled > 0) && res.reckless.every((r) => r.spilled >= 15), { hand: res.hand.map((r) => r.spilled), reckless: res.reckless.map((r) => r.spilled) });
  check('自动驾驶跑批无页面报错', errors.length === 0, errors.slice(0, 5));
  await ctx.close();
}

(async () => {
  const browser = useChrome
    ? await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'] })
    : await chromium.launch();
  report.browserVersion = browser.version();
  if (onlySymptoms) {
    await aspectChecks(browser);
    await pressThenDrag(browser);
    await humanTouchBatch(browser);
    await browser.close();
    report.failed = failed;
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
    console.log(failed ? `\n${failed} 项没过` : '\n全部通过', `；只跑了 A11、A12，输出在 ${out}`);
    process.exit(failed ? 1 : 0);
  }

  // 1. 两个手机视口：真实鼠标从开场玩到结局（iphone 那趟顺便连拍开局 30 秒）
  for (const [tag, vp] of Object.entries(PHONES)) {
    const { ctx, page, errors, stray, loadMs, err } = await open(browser, vp, '?');
    const renderer = await page.evaluate(() => window.__PLAYTEST__.renderer);
    report.renderer = renderer;
    console.log(`[${tag}] 载入 ${loadMs} ms，渲染器 ${renderer}`);
    check(`${tag} 载入成功`, !err, { err, loadMs });
    const s = await playByHand(page, vp.viewport, tag, tag === 'iphone');
    if (s.phase === 'eating' || s.phase === 'toBed') await waitPhase(page, ['end'], 20000);
    const s2 = await snap(page);
    check(`A2 ${tag} 真实输入玩完一局进结局卡`, s2.phase === 'end' || s2.phase === 'fail', { phase: s2.phase, t: s2.resultTime, spilled: s2.resultSpilled, won: s2.resultWon });
    if (s2.phase === 'end') {
      await waitVisible(page, '#c-end', 10000);
      await page.waitForTimeout(400);
      await shot(page, `${tag}-end`);
      const b = await button(page, '#btn-again');
      check(`A3 ${tag} 结局按钮完整在可视区且点得到`, b.visible && b.inside && b.hit, b);
      await page.click('#btn-again');
      await page.waitForTimeout(500);
      const s3 = await snap(page);
      check(`${tag} 再来一局回到厨房`, s3.phase === 'kitchen' && s3.inBowl === 0, { phase: s3.phase, inBowl: s3.inBowl });
    } else if (s2.phase === 'fail') {
      await waitVisible(page, '#c-fail', 10000);
      await shot(page, `${tag}-fail`);
    }
    check(`${tag} 页面报错为 0、没有站外请求`, errors.length === 0 && stray.length === 0, { errors: errors.slice(0, 5), stray: stray.slice(0, 5) });
    await ctx.close();
  }

  // 2. 触屏：按住往下拉能倒粮，松手袋子立回
  {
    const vp = PHONES.android;
    const { ctx, page } = await open(browser, vp, '?');
    await waitVisible(page, '#c-start', 30000);
    await page.tap('#btn-wake');
    await waitPhase(page, ['kitchen'], 20000);
    const cdp = await ctx.newCDPSession(page);
    const x = 206, y0 = 330, y1 = 330 + 0.7 * 0.24 * 700;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
    for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (y1 - y0) * i / 8 }] }); await page.waitForTimeout(40); }
    await page.waitForTimeout(1500);
    const held = await snap(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(800);
    const rel = await snap(page);
    check('触屏按住往下拉：袋子倾斜、出粮；松手立回', held.tilt > 45 && held.spawned > 0 && rel.tilt < 5, { tiltHeld: Math.round(held.tilt), spawned: held.spawned, tiltReleased: Math.round(rel.tilt) });
    await ctx.close();
  }

  // 3. 固定机位（A8）与倒粮中的界面重叠（A9）
  for (const v of ['hero', 'pour', 'wake', 'end']) {
    for (const [tag, vp] of Object.entries(PHONES)) {
      if (tag === 'android' && v !== 'pour') continue;
      const { ctx, page, errors } = await open(browser, vp, `?view=${v}`);
      await page.waitForTimeout(900);
      const s = await snap(page);
      await shot(page, `view-${v}-${tag}`);
      check(`A8 机位 ${v}（${tag}）回报与请求一致`, s.view === v && s.viewOk && s.frozen, { view: s.view, viewOk: s.viewOk, phase: s.phase });
      if (v === 'pour') {
        const rs = await rects(page, ['#meters', '#bowl', '#spill', '#hint', '#pad']);
        const bad = [];
        for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) if (overlap(rs[i], rs[j])) bad.push(rs[i].sel + '×' + rs[j].sel);
        const vw = vp.viewport.width, vh = vp.viewport.height;
        const outside = rs.filter((r) => r.x < 0 || r.y < 0 || r.x + r.w > vw || r.y + r.h > vh).map((r) => r.sel);
        check(`A9 倒粮中界面不重叠、不出屏（${tag}）`, bad.length === 0 && outside.length === 0 && rs.length >= 3, { bad, outside, n: rs.length });
      }
      if (v === 'wake') {
        const b = await button(page, '#btn-retry');
        check(`A3 失败卡按钮完整在可视区且点得到（${tag}）`, b.visible && b.inside && b.hit, b);
      }
      check(`机位 ${v}（${tag}）页面报错为 0`, errors.length === 0, errors.slice(0, 3));
      await ctx.close();
    }
  }

  // 4. 桌面默认档（不锁画质、不锁像素比）
  {
    const { ctx, page, errors } = await open(browser, DESKTOP, '?');
    await page.waitForTimeout(1500);
    await shot(page, 'desktop-opening');
    await page.click('#btn-wake');
    await waitPhase(page, ['kitchen'], 20000);
    await page.mouse.move(640, 400); await page.mouse.down();
    for (let i = 1; i <= 6; i++) { await page.mouse.move(640 - i * 3, 400 + i * 22); await page.waitForTimeout(60); }
    await page.waitForTimeout(2500);
    await shot(page, 'desktop-pouring');
    await page.mouse.up();
    const s = await snap(page);
    check('桌面默认档能倒粮、无报错', s.spawned > 0 && errors.length === 0, { spawned: s.spawned, errors: errors.slice(0, 3), fps: s.fps });
    await ctx.close();
  }

  // 5. 自动驾驶跨种子（A4–A7）
  await autopilotBatch(browser);

  // 6. 试玩反馈的两条症状（A11 宽高比、A12 真人触屏）
  await aspectChecks(browser);
  await pressThenDrag(browser);
  await humanTouchBatch(browser);

  await browser.close();
  report.failed = failed;
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
  console.log(failed ? `\n${failed} 项没过` : '\n全部通过', `；截图和 report.json 在 ${out}，要逐张打开看`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
