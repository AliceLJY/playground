// 小橘四点要饭 浏览器验收（手动跑，不进 CI）。用本机已装的 Playwright，默认用它自带的 Chromium。
//   cd xiaoju-4am && python3 -m http.server 8981 --bind 127.0.0.1
//   NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <输出目录> [页面地址] [--chrome] [--quick]
// 页面地址默认 http://127.0.0.1:8981/index.html；--chrome 改用本机 Chrome 加 Metal（有真 GPU，帧率才算数）；--quick 自动驾驶每档只跑 3 个种子；--symptoms 只跑第二轮症状检查（A13–A15 与真人触屏）。
// 做的事（对应 SPEC.md 验收）：A2/A3 两个手机视口用真实鼠标从开场玩到结局、按钮可见可点；触屏按住往下拉能倒粮；
// A8 五个固定机位（12-09 加 eat）；A9 倒粮中界面元素不重叠；A4–A7 四档自动驾驶跨种子统计；另拍桌面默认档和开局 30 秒连拍。
// 12-08 试玩反馈后加：A11 猫在屏幕上的宽高比与原图一致（「小橘身体太长」）；A12「真人触屏」档：真实触摸拖动、按人手误差瞄准，
// 统计倒进碗的粒数占比与拇指挡住碗的比例（「有点难倒准盘子」）。A12 要实时玩，软渲染帧率不够时结果不可信，用 --chrome 跑。
// 12-09 第二轮：A13 赢了看得出在吃、A14 脚不被碗里的猫粮盖住、A15 难度两侧（含「真人触屏」档 10 个种子胜率 40%–80%）。
// --symptoms 只跑第二轮这几项（A13、A14、A15 和真人触屏）。
// 绿了只说明能跑、能玩完、数字在阈值里；截图要逐张打开看，手感和声音要人试。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); if (i < 0) return false; args.splice(i, 1); return true; };
const useChrome = flag('--chrome');
const quick = flag('--quick');
const onlySymptoms = flag('--symptoms');   // 只跑 A11、A12（试玩反馈修复前后对比用）
const onlyArg = (() => { const i = args.findIndex((x) => x.startsWith('--only=')); if (i < 0) return ''; const v = args[i].slice(7); args.splice(i, 1); return v; })();   // 只跑列出的几项：--only=human,auto,difficulty,hero,r4,aspect
const onlyR4 = flag('--r4');   // 12-09 第四轮：只跑 A22 起的第四轮检查（开屏脚、走路步态、打架分阶段、预兆）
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
// XJ_SET=名字:值,名字:值 只给调参探索用：每个页面都带上 &set=…（不重新构建就能试数值）
const url = (q) => base.replace(/[?#].*$/, '') + q + (process.env.XJ_SET ? (q.includes('?') ? '&' : '?') + 'set=' + process.env.XJ_SET : '');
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

// 真实鼠标玩一局：按住、往下拉到约六成倾斜、看落点左右修，小橘来蹭、往碗边走要闻碗就松手（像小心的人一样）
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
    const busy = s.cat === 'Approach' || s.cat === 'Rub' || s.cat === 'Eye' || s.cat === 'Sniff';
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
  let pressed = false, cx = press.x, down = 0, lastLook = 0, seen = s.landSamples, noticedAt = -1, heed = true, lastRubs = s.rubs + (s.sniffs || 0) * 1000;
  // 12-09 第三轮：两只碗时往「按刻度算更空」的那只倒；看到小橘扒袋子、有猫去抢 / 正在抢、或有猫眼红而它的碗差得多，0.5 s 后注意到，六成会点它摸一下
  let bowlT = 0, trouble = '', troubleAt = -1, troubleHeed = true, taps = 0;
  const tapBox = async (b) => {
    if (pressed) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); pressed = false; down = 0; }
    const x = (b[0] + b[2]) / 2 * W + gauss(r) * 6, y = (b[1] * 0.6 + b[3] * 0.4) * H + gauss(r) * 6;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await page.waitForTimeout(80);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    taps++;
  };
  let occluded = 0, pourTicks = 0, landedOnce = false, earlyAt = -1, early = null, far = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    s = await snap(page);
    if (!s || s.phase !== 'kitchen') break;
    const t = (Date.now() - t0) / 1000;
    const ev = s.rubs + (s.sniffs || 0) * 1000;
    if (ev !== lastRubs) { lastRubs = ev; noticedAt = -1; heed = r() < 0.6; }
    if (s.sAwake != null) {
      const fx = s.inBowl / s.target, fs = s.sIn / s.targetS;
      let tr = '';
      if (s.cat === 'Paw' || s.cat === 'PawGo' || s.cat === 'Go' || s.cat === 'Steal') tr = 'xj-' + s.cat;
      else if (s.sh === 'Go' || s.sh === 'Steal') tr = 'sh-' + s.sh;
      else if (s.sh === 'Envy' && s.targetS - s.sIn > 6 && fs + 0.12 < fx) tr = 'sh-Envy';
      else if (s.cat === 'Envy' && s.target - s.inBowl > 6 && fx + 0.12 < fs) tr = 'xj-Envy';
      if (tr !== trouble) { trouble = tr; troubleAt = t; troubleHeed = r() < 0.6; }
      if (trouble && troubleHeed && t - troubleAt >= 0.5 && !s.petting) {
        const b = trouble.startsWith('xj') ? s.xjBox : s.shBox;
        if (b && b[2] > b[0]) { await tapBox(b); troubleHeed = false; await page.waitForTimeout(120); continue; }
      }
      if (s.sReady) {
        if (s.inBowl >= s.target) bowlT = 1; else if (s.sIn >= s.targetS) bowlT = 0;
        else if (fs < fx - 0.06) bowlT = 1; else if (fx < fs - 0.06) bowlT = 0;
        if (s.sh === 'Envy' && s.sIn < s.targetS) bowlT = 1;
        if (s.cat === 'Envy' && s.inBowl < s.target) bowlT = 0;
      } else bowlT = 0;
    }
    // 小橘来蹭、盯碗、头伸进碗，或者落点圈压在它头上，都算「它在捣乱」：0.5 s 后注意到，这一回有六成会停手
    const busy = s.cat === 'Approach' || s.cat === 'Rub' || s.cat === 'Eye' || s.cat === 'Sniff' || s.aimHit === 'head';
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
      if (s.aimShown) err = (bowlT === 1 ? s.aimErrS : s.aimErr) + gauss(r) * 0.08;
      else if (s.landSamples > seen) { err = s.landErr + gauss(r) * 0.15; seen = s.landSamples; landedOnce = true; }
      if (err != null) { cx -= Math.max(-1, Math.min(1, err)) * 45; far = Math.abs(err) > 0.6; }
      else if (!landedOnce) cx += ((s.bowlX0 + s.bowlX1) / 2 - s.bagSX) * W * 0.5;   // 还没看到落点：把袋子往碗正上方挪
    }
    if (far) down = 0;   // 换碗时落点差得远：先别倒，挪过去再拉
    const arc = down * down / (2 * 280);
    const tx = cx + arc + gauss(r) * 3, ty = press.y + down;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: tx, y: ty }] });
    if (s.tilt > 30) { pourTicks++; if (covers(tx, ty)) occluded++; }
    // 开头 10 粒：倒出第 10 粒后 0.6 s（落定）时碗里的占比，看「一上手倒不倒得准」
    if (earlyAt < 0 && s.spawned >= 10) earlyAt = t;
    if (earlyAt >= 0 && early == null && t - earlyAt >= 0.6) early = s.inBowl / Math.max(1, s.spawned - (s.headHits || 0));
    await page.waitForTimeout(100);
  }
  if (pressed) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  // 进碗占比按分出输赢那一刻算：12-09 起赢了以后小橘真的吃，碗里计数会往下走
  const atResult = s || {};
  if (s && (s.phase === 'eating' || s.phase === 'toBed')) await waitPhase(page, ['end'], 20000).catch(() => {});
  const f = await snap(page);
  // 12-09 第三轮：分出输赢那一刻的碗里粒数取游戏自己记下的 winX / winS（输了碗会打翻，结局后的计数是 0）
  const inBowlAt = f.winX != null ? f.winX : (atResult.inBowl != null ? atResult.inBowl : f.inBowl), spawnedAt = atResult.spawned != null ? atResult.spawned : f.spawned;
  // 12-09 第三轮：进碗按两只碗合计，再加上被抢着吃掉的（那些也是倒进了碗里的）
  const sInAt = f.winS != null ? f.winS : (atResult.sIn != null ? atResult.sIn : (f.sIn || 0)), stolenAt = atResult.stolen != null ? atResult.stolen : (f.stolen || 0);
  return { seed, phase: f.phase, won: f.resultWon, t: +f.resultTime.toFixed(1), inBowl: inBowlAt, sIn: sInAt, spawned: spawnedAt, spilled: f.resultSpilled,
    why: f.failCause || '-', taps, pets: f.pets || 0, steals: (f.stealsSh || 0) + '/' + (f.stealsXj || 0), paws: f.paws || 0,
    headHits: f.headHits || 0, ratio: +((inBowlAt + sInAt + stolenAt) / Math.max(1, spawnedAt - (f.headHits || 0))).toFixed(3), early: early == null ? null : +early.toFixed(3), occluded: +(occluded / Math.max(1, pourTicks)).toFixed(3), press: pad ? 'pad' : 'bag', fps: s ? +s.fps.toFixed(0) : 0 };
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
  const seeds = quick ? [1, 2] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const rows = [];
  for (const seed of seeds) { const row = await humanTouchRound(page, cdp, vp.viewport, seed); rows.push(row); console.log('  真人触屏', JSON.stringify(row)); }
  const wr = rows.filter((r) => r.won).length / rows.length;
  // 12-09 第三轮：Alice 第二轮「挺简单的」，目标从 40%–80% 收到 40%–60%
  check('A15 真人触屏档胜率 50%–65%（两侧都不偏；12-09 第四轮，第三轮是 40%–60%）', wr >= 0.5 && wr <= 0.65, { rate: wr, won: rows.filter((r) => r.won).length + '/' + rows.length });
  await shot(page, 'human-touch-last');
  const mean = (k) => rows.reduce((a, b) => a + b[k], 0) / rows.length;
  report.runs.humanTouch = rows;
  check('A12 真人触屏档：倒进碗的占比平均 ≥ 70%（两只碗合计加被抢吃掉的；不算砸到小橘头上弹出去的）', mean('ratio') >= 0.7, { ratio: +mean('ratio').toFixed(3), each: rows.map((r) => r.ratio), won: rows.filter((r) => r.won).length + '/' + rows.length });
  const er = rows.filter((r) => r.early != null);
  const earlyMean = er.length ? er.reduce((a, b) => a + b.early, 0) / er.length : 0;
  check('A12 真人触屏档：开头 10 粒进碗的占比平均 ≥ 70%', earlyMean >= 0.7, { early: +earlyMean.toFixed(3), each: rows.map((r) => r.early) });
  check('A12 真人触屏档：倒粮时拇指挡住碗的比例平均 ≤ 10%', mean('occluded') <= 0.1, { occluded: +mean('occluded').toFixed(3), each: rows.map((r) => r.occluded), press: rows[0] && rows[0].press });
  check('A12 跑完无页面报错', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
}

// ---- 12-09 第四轮：A22 开屏小橘四只脚看得见、整只入画（Alice：「怎么开屏的猫咪脚脚就被埋在被子里啊」）----
// 量法（Game.MeasureHero）：每只爪子脚底往上 3% 和 8% 图高两点，投到屏幕；从镜头连过去的线段不穿过床、被子、枕头、人头，
// 点也不在被子里面，才算这只脚看得见。另核：脚在开场卡（#c-start）上沿之上；整只猫的外框在屏幕左右边以内
async function heroCheck(browser) {
  for (const [tag, vp] of Object.entries(PHONES)) {
    const { ctx, page, errors } = await open(browser, vp, '?view=hero');
    await waitVisible(page, '#c-start', 20000).catch(() => {});
    await page.waitForTimeout(700);
    const s = await snap(page);
    const card = await page.evaluate(() => { const e = document.getElementById('c-start'); if (!e || e.closest('[hidden]')) return null; const r = e.getBoundingClientRect(); return { top: r.top / innerHeight }; });
    await shot(page, `hero-feet-${tag}`);
    const feet = [];
    for (let i = 0; i < 4; i++) feet.push({ x: +s.heroFeet[i * 3].toFixed(3), y: +s.heroFeet[i * 3 + 1].toFixed(3), state: ['看得见', '被挡住', '陷进被子', '出画'][s.heroFeet[i * 3 + 2]] || s.heroFeet[i * 3 + 2] });
    const aboveCard = card ? feet.every((f) => f.y < card.top - 0.01) : true;
    const box = s.heroBox.map((v) => +v.toFixed(3));
    report.runs['hero-' + tag] = { feet, box, cardTop: card && +card.top.toFixed(3), ok: s.heroFeetOk };
    check(`A22 开屏小橘四只脚都看得见（不被被子、床、人头挡住，不陷进被子）（${tag}）`, s.heroFeetOk === 4, feet);
    check(`A22 开屏小橘的脚在开场卡上沿以上（${tag}）`, aboveCard, { feet: feet.map((f) => f.y), cardTop: card && card.top });
    check(`A22 开屏整只小橘在屏幕左右边以内、头顶不出画（${tag}）`, box[0] >= 0 && box[2] <= 1 && box[1] >= 0, { box });
    check(`A22 开屏页面报错为 0（${tag}）`, errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
}

// ---- 12-09 第四轮：A23 走路有步态、脚不打滑；A24 打架分阶段升级；A25 三花醒来有预兆；A26 碗满会溢出；A27 毛边（手、尾巴） ----
// 走路一段一段地采样（每 50 ms 推一步）：只在两次采样都在「走」时算。位移用游戏里猫的位置（catX/catZ、shX/shZ），
// 帧的推进用动作自己的循环相位（xjWalkPhase × 步幅）。两者之比接近 1 说明一个循环走了一个步幅那么远——脚踩在地上不往前滑也不往后蹭。
// 步幅是 video2dsprite gait_loop measure-stride 从生成视频里量的（小橘 238 px/循环、三花 192 px/循环，换算成世界单位），不是这里自己定的
async function walkCheck(browser) {
  const { ctx, page, errors } = await open(browser, PHONES.iphone, '?');
  const rows = await page.evaluate(() => {
    const P = window.__PLAYTEST__; P.cmd('auto:good'); P.setSeed(3); P.cmd('wake');
    const out = []; let s = P.snapshot(), g = 0;
    while (g++ < 900 && s.phase !== 'end' && s.phase !== 'fail') { P.step(50); s = P.snapshot(); out.push({ t: s.simT, cat: s.cat, sh: s.sh, xa: s.xjAnim, sa: s.shAnim, xf: s.xjFrame, sf: s.shFrame, x: s.catX, z: s.catZ, sx: s.shX, sz: s.shZ, xp: s.xjWalkPhase, sp: s.shWalkPhase, xs: s.xjStride, ss: s.shStride, xn: s.xjWalkN, sn: s.shWalkN }); }
    return out;
  });
  const walkModes = ['Approach', 'Return', 'Home', 'Go', 'PawGo'];
  const shWalkModes = ['Walk', 'Home', 'Go'];
  const meas = (who) => {
    let dist = 0, adv = 0, pairs = 0, frames = new Set(), maxHz = 0, staticWhileWalk = 0, walkSamples = 0;
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i];
      const moving = who === 'xj' ? walkModes.includes(b.cat) : shWalkModes.includes(b.sh);
      if (moving) { walkSamples++; if ((who === 'xj' ? b.xa : b.sa) !== 'walk') staticWhileWalk++; }
      if ((who === 'xj' ? a.xa : a.sa) !== 'walk' || (who === 'xj' ? b.xa : b.sa) !== 'walk') continue;
      const d = who === 'xj' ? Math.hypot(b.x - a.x, b.z - a.z) : Math.hypot(b.sx - a.sx, b.sz - a.sz);
      const ph = who === 'xj' ? b.xp - a.xp : b.sp - a.sp;
      const stride = who === 'xj' ? b.xs : b.ss;
      if (d > 1) continue;   // 跳位（重开一局）不算
      dist += d; adv += ph * stride; pairs++;
      frames.add(who === 'xj' ? b.xf : b.sf);
      maxHz = Math.max(maxHz, ph / Math.max(1e-3, b.t - a.t));
    }
    return { pairs, dist: +dist.toFixed(2), advanced: +adv.toFixed(2), ratio: adv > 0 ? +(dist / adv).toFixed(3) : 0, frames: frames.size, of: who === 'xj' ? rows[0].xn : rows[0].sn, maxHz: +maxHz.toFixed(2), staticWhileWalk, walkSamples };
  };
  const xj = meas('xj'), sh = meas('sh');
  report.runs.walk = { xj, sh, samples: rows.length };
  check('A23 小橘走路时放走路帧（走着的采样里没有一帧是静态卡片平移）', xj.walkSamples >= 10 && xj.staticWhileWalk === 0, xj);
  check('A23 小橘走路换帧（一局里走路帧至少换过 12 格）', xj.frames >= 12, xj);
  check('A23 小橘脚不打滑：走过的路 ÷（循环推进 × 步幅）在 0.9–1.1', xj.pairs >= 20 && xj.ratio >= 0.9 && xj.ratio <= 1.1, xj);
  check('A23 三花走路时放走路帧、换帧、不打滑', sh.walkSamples >= 10 && sh.staticWhileWalk === 0 && sh.frames >= 10 && sh.ratio >= 0.9 && sh.ratio <= 1.1, sh);
  check('A23 步频不离谱（每秒不超过 3.5 个循环，真猫快走约 2–3 步/秒）', xj.maxHz <= 3.5 && sh.maxHz <= 3.5, { xj: xj.maxHz, sh: sh.maxHz });
  // 走路连拍：小橘第一次往碗边走的那段，每 80 ms 一张，拼起来人眼看
  await page.evaluate(() => { const P = window.__PLAYTEST__; P.cmd('auto:good'); P.setSeed(3); P.cmd('wake'); });
  await waitPhase(page, ['kitchen'], 20000);
  const burst = [];
  for (let i = 0; i < 400 && burst.length < 10; i++) {
    const s = await page.evaluate(() => { const P = window.__PLAYTEST__; P.cmd('freeze:1'); P.step(40); return P.snapshot(); });
    if (s.xjAnim === 'walk') { await page.waitForTimeout(120); burst.push(await shot(page, `walk-burst-${String(burst.length).padStart(2, '0')}`, { frame: s.xjFrame, cat: s.cat })); }
  }
  check('A23 走路连拍拍到了 10 张（人眼看 walk-burst-*.png）', burst.length === 10, burst);
  check('A23 走路检查无页面报错', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
}

async function stageChecks(browser) {
  const want = { stage1: [1, '', '在哈气'], stage2: [2, 'arch', '炸毛了'], stage3: [3, 'swat', '动爪了'], tussle: [4, 'tussle', '打起来了'], flee: [4, 'walk', '打起来了'] };
  for (const [v, [stg, anim, lab]] of Object.entries(want)) {
    const { ctx, page, errors } = await open(browser, PHONES.iphone, `?view=${v}`);
    await page.waitForTimeout(700);
    const s = await snap(page);
    const label = await page.evaluate(() => document.getElementById('l-wake').textContent);
    await shot(page, `stage-${v}`);
    const inFrame = (b) => !b || b[0] < -0.5 || (b[0] >= -0.005 && b[1] <= 1.005);
    report.runs['stage-' + v] = { stage: s.stage, xjAnim: s.xjAnim, shAnim: s.shAnim, label, xjVis: s.xjVis, shVis: s.shVis, tusVis: s.tusVis };
    check(`A24 机位 ${v}：火气第 ${stg} 段、小橘放「${anim || '静态'}」、火气条写「${lab}」`, s.viewOk && s.stage === stg && s.xjAnim === anim && label === lab, { viewOk: s.viewOk, stage: s.stage, xjAnim: s.xjAnim, shAnim: s.shAnim, label });
    if (v !== 'flee') check(`A27 机位 ${v}：两只猫身子都在画面左右边以内`, inFrame(s.xjVis) && inFrame(s.shVis) && (v !== 'tussle' || inFrame(s.tusVis)), { xjVis: s.xjVis, shVis: s.shVis, tusVis: s.tusVis });
    if (v === 'flee') check('A24 打完：小橘跑开（走路帧）、三花留着炸毛（弓背帧）', s.xjAnim === 'walk' && s.shAnim === 'arch', { xjAnim: s.xjAnim, shAnim: s.shAnim });
    check(`A24 机位 ${v} 页面报错为 0`, errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
  // 一局真打：只倒小橘碗（xonly），三花来抢，火气一路涨到打起来——阶段要按 1→2→3→4 的顺序出现，动作跟着换
  const { ctx, page, errors } = await open(browser, PHONES.iphone, '?');
  const seq = await page.evaluate(() => {
    const P = window.__PLAYTEST__; P.cmd('auto:xonly'); P.setSeed(5); P.cmd('wake');
    const out = []; let s = P.snapshot(), g = 0, last = -1;
    while (g++ < 1500 && s.phase !== 'end') { P.step(50); s = P.snapshot(); if (s.stage !== last) { out.push({ t: +s.simT.toFixed(2), stage: s.stage, xa: s.xjAnim, sa: s.shAnim, cat: s.cat, sh: s.sh, fight: Math.round(s.fight) }); last = s.stage; } if (s.phase === 'fail' && s.phaseT > 4) break; }
    return { out, phase: s.phase, failCardAt: s.failCardAt };
  });
  const stages = seq.out.map((r) => r.stage);
  const firstIdx = (k) => stages.indexOf(k);
  const ordered = [1, 2, 3, 4].every((k) => firstIdx(k) >= 0) && firstIdx(1) < firstIdx(2) && firstIdx(2) < firstIdx(3) && firstIdx(3) < firstIdx(4);
  report.runs.stageSeq = seq;
  check('A24 一局里火气按 哈气→炸毛→动爪→打起来 的顺序升级（xonly 种子 5）', ordered && seq.phase === 'fail', { stages, phase: seq.phase });
  check('A24 打起来先放完扭打（≥ 2 s）才出失败卡', seq.failCardAt >= 2.0, { failCardAt: seq.failCardAt });
  // 失败卡出现时机：扭打中看不见，failCardAt 之后看得见
  await page.evaluate(() => { const P = window.__PLAYTEST__; P.cmd('auto:xonly'); P.setSeed(5); P.cmd('wake'); let s = P.snapshot(), g = 0; while (s.phase !== 'fail' && g++ < 2000) { P.step(50); s = P.snapshot(); } P.step(800); P.cmd('freeze:1'); });
  await page.waitForTimeout(400);
  const hiddenMid = await page.evaluate(() => !!document.getElementById('c-fail').closest('[hidden]'));
  await page.evaluate(() => { const P = window.__PLAYTEST__; P.step(3000); P.cmd('freeze:1'); });
  await page.waitForTimeout(400);
  const shownAfter = await page.evaluate(() => !document.getElementById('c-fail').closest('[hidden]'));
  check('A24 失败卡：扭打中（0.8 s）还没出来，打完后出来', hiddenMid && shownAfter, { hiddenMid, shownAfter });
  check('A24 跑一局无页面报错', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
}

// A25 三花醒来先在沙发上伸懒腰（预兆）：闻着味醒来时伸懒腰 ≥ 2.4 s、放伸懒腰帧；她的碗在她跳下沙发前就放好（能先倒）；
// 从醒来到走到自己碗边 ≥ 4 s；走到碗边后 1.5 s 内不眼红
async function omenCheck(browser) {
  const { ctx, page, errors } = await open(browser, PHONES.iphone, '?');
  const rows = [];
  for (const seed of [1, 2, 3, 4, 5]) {
    const r = await page.evaluate((seed) => {
      const P = window.__PLAYTEST__; P.cmd('auto:good'); P.setSeed(seed); P.cmd('wake');
      let s = P.snapshot(), g = 0, wakeT = -1, wakeEnd = -1, stretchFrames = new Set(), readyInWake = false, homeT = -1, envyAt = -1, arriveT = -1, why = -1;
      while (g++ < 2400 && s.phase !== 'end' && s.phase !== 'fail') {
        P.step(50); s = P.snapshot();
        if (s.sAwake && arriveT < 0) { arriveT = s.simT; why = s.arriveWhy; }
        if (s.sh === 'Wake') { if (wakeT < 0) wakeT = s.simT; wakeEnd = s.simT; if (s.shAnim === 'stretch') stretchFrames.add(s.shFrame); if (s.sReady) readyInWake = true; }
        if (homeT < 0 && (s.sh === 'Wait' || s.sh === 'Envy') && arriveT >= 0) homeT = s.simT;
        if (homeT >= 0 && envyAt < 0 && (s.sh === 'Envy' || s.sh === 'Go')) envyAt = s.simT;
        if (homeT >= 0 && s.simT - homeT > 3) break;
      }
      return { seed, why, wake: +(wakeEnd - wakeT).toFixed(2), stretchFrames: stretchFrames.size, readyInWake, toHome: homeT >= 0 ? +(homeT - arriveT).toFixed(2) : -1, envyAfter: envyAt >= 0 ? +(envyAt - homeT).toFixed(2) : null };
    }, seed);
    rows.push(r);
  }
  report.runs.omen = rows;
  const smell = rows.filter((r) => r.why === 0);
  check('A25 三花闻着味醒来先伸懒腰 ≥ 2.4 s、放伸懒腰帧（≥ 10 格）', smell.length >= 3 && smell.every((r) => r.wake >= 2.4 && r.stretchFrames >= 10), rows);
  check('A25 她跳下沙发前碗已经放好（伸懒腰这段能先往她碗里倒）', smell.every((r) => r.readyInWake), rows);
  check('A25 从醒来到走到自己碗边 ≥ 4 s', smell.every((r) => r.toHome >= 4), rows);
  check('A25 走到碗边后 1.5 s 内不眼红', smell.every((r) => r.envyAfter == null || r.envyAfter >= 1.45), rows);
  const { ctx: c2, page: p2 } = await open(browser, PHONES.iphone, '?view=stretch');
  await p2.waitForTimeout(600);
  const s2 = await snap(p2);
  await shot(p2, 'view-stretch-iphone');
  check('A25 机位 ?view=stretch 停在伸懒腰中段、火气条写「三花醒了」', s2.viewOk && s2.shAnim === 'stretch' && (await p2.evaluate(() => document.getElementById('l-wake').textContent)) === '三花醒了', { viewOk: s2.viewOk, shAnim: s2.shAnim });
  await c2.close();
  check('A25 跑批无页面报错', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
}

// A26 碗满会溢出：关掉火气（只为看碗），只倒一只碗倒很久，碗里的粒数不超过刻度 + 溢出余量，而且确实溢出过
async function overflowCheck(browser) {
  const { ctx, page, errors } = await open(browser, PHONES.iphone, '?');
  const r = await page.evaluate(() => {
    const P = window.__PLAYTEST__;
    for (const kv of ['FightShove=0', 'FightEnvy=0', 'FightNoise=0', 'FightSwipe=0', 'AngerBase=0', 'EnvyGap=9']) P.cmd('set:' + kv);
    const res = {};
    for (const mode of ['sonly', 'xonly']) {
      P.cmd('auto:' + mode); P.setSeed(4); P.cmd('wake');
      let s = P.snapshot(), g = 0, maxS = 0, maxX = 0;
      while (g++ < 1400 && s.phase === 'kitchen' || g < 60) { P.step(50); s = P.snapshot(); maxS = Math.max(maxS, s.sIn || 0); maxX = Math.max(maxX, s.inBowl); if (s.phase !== 'kitchen' && s.phase !== 'toKitchen') break; }
      res[mode] = { maxS, maxX, overflowS: s.overflowS, overflowX: s.overflowX, targetS: s.targetS, target: s.target, phase: s.phase };
    }
    return res;
  });
  report.runs.overflow = r;
  check('A26 三花的碗：倒满以后不再往里装（最多刻度 + 5 + 1），多出来的滚出去', r.sonly.maxS <= r.sonly.targetS + 6 && r.sonly.overflowS > 0, r.sonly);
  check('A26 小橘的碗：同样会溢出（最多刻度 + 8 + 1）', r.xonly.maxX <= r.xonly.target + 9 && r.xonly.overflowX > 0, r.xonly);
  check('A26 跑批无页面报错', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
}

// A27 摸头的手：在猫身上（猫的屏幕外框里、上半身），不在字泡底下
async function petHandCheck(browser) {
  const { ctx, page } = await open(browser, PHONES.iphone, '?view=pet');
  await page.waitForTimeout(600);
  const s = await snap(page);
  const bubble = await page.evaluate(() => { const e = document.getElementById('b-xj'); if (!e || e.closest('[hidden]')) return null; const r = e.getBoundingClientRect(); return { x0: r.left / innerWidth, y0: r.top / innerHeight, x1: r.right / innerWidth, y1: r.bottom / innerHeight }; });
  await shot(page, 'pet-hand');
  const [hx, hy] = s.petHand || [-1, -1], b = s.xjBox || [0, 0, 0, 0];   // 旧版没有这两个字段：按没摸到算（红）
  const onCat = hx >= b[0] && hx <= b[2] && hy >= b[1] - 0.02 && hy <= (b[1] + b[3]) / 2 + 0.03;
  const underBubble = bubble ? hx >= bubble.x0 && hx <= bubble.x1 && hy >= bubble.y0 && hy <= bubble.y1 : false;
  report.runs.petHand = { hand: s.petHand, box: b, bubble };
  check('A27 摸头的手在猫的上半身上（屏幕上）、不在字泡底下', s.viewOk && hx >= 0 && onCat && !underBubble, { hand: [hx, hy].map((v) => +(+v).toFixed(3)), box: b.map((v) => +(+v).toFixed(3)), bubble });
  await ctx.close();
}

async function r4Checks(browser) {
  await walkCheck(browser);
  await stageChecks(browser);
  await omenCheck(browser);
  await overflowCheck(browser);
  await petHandCheck(browser);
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

// ---- 12-09 第二轮试玩反馈：A13 赢了看得出在吃、A14 脚不被碗里猫粮盖住、A15 难度两侧 ----
const goodToEating = async (page, seed) => page.evaluate((seed) => {
  const P = window.__PLAYTEST__; P.cmd('auto:good'); P.setSeed(seed);
  let s, g = 0; do { P.step(250); s = P.snapshot(); } while (s.phase !== 'eating' && s.phase !== 'end' && s.phase !== 'fail' && g++ < 600);
  return s;
}, seed);

async function eatCheck(browser) {
  const { ctx, page } = await open(browser, PHONES.iphone, '?');
  const s0 = await goodToEating(page, 7);
  const rows = await page.evaluate(() => {
    const P = window.__PLAYTEST__, out = [];
    let s = P.snapshot(), g = 0;
    while (s.phase === 'eating' && g++ < 200) { out.push({ t: +s.phaseT.toFixed(2), inBowl: s.inBowl, eaten: s.eaten, x: s.catX, z: s.catZ, headIn: s.headIn, say: s.xjSay, cat: s.cat, stage: s.eatStage }); P.step(250); s = P.snapshot(); }
    out.push({ t: -1, phase: s.phase });
    return out;
  });
  // 走到碗边之后、吃完之前（12-09 第三轮起吃完会走去蹭你，只算埋头吃的那一段：eatStage 1）
  const eat = rows.filter((r) => r.t >= 1.2 && r.stage === 1);
  const drop = rows.length > 1 ? rows[0].inBowl - Math.min(...rows.filter((r) => r.inBowl != null).map((r) => r.inBowl)) : 0;
  let maxMove = 0;
  for (let i = 1; i < eat.length; i++) if (eat[i].x != null && eat[i - 1].x != null) maxMove = Math.max(maxMove, Math.hypot(eat[i].x - eat[i - 1].x, eat[i].z - eat[i - 1].z));
  const headFrac = eat.length ? eat.filter((r) => r.headIn).length / eat.length : 0;
  const says = [...new Set(rows.map((r) => r.say).filter(Boolean))];
  report.runs.eat = { reached: s0.phase, rows: rows.length, drop, maxMove: +maxMove.toFixed(3), headFrac: +headFrac.toFixed(2), says, endPhase: rows[rows.length - 1].phase };
  check('A13 赢了以后碗里的猫粮真的被吃掉（碗里计数降 ≥ 8 粒）', drop >= 8, { drop, first: rows[0] && rows[0].inBowl });
  check('A13 吃的时候埋头在碗里（走到碗边后 ≥ 60% 的时间头在碗里）', headFrac >= 0.6, { headFrac: +headFrac.toFixed(2), samples: eat.length });
  check('A13 吃的时候不走来走去（走到碗边后每 0.25 s 位移 ≤ 0.02）', eat.length >= 4 && maxMove <= 0.02, { maxMove: +maxMove.toFixed(3), samples: eat.length });
  check('A13 冒「咔嚓」、吃完打呼噜', says.some((x) => x.includes('咔嚓')) && says.some((x) => x.includes('呼噜')), { says });
  await ctx.close();
  {
    const { ctx: c2, page: p2 } = await open(browser, PHONES.iphone, '?view=eat');
    await p2.waitForTimeout(600);
    const s = await snap(p2);
    await shot(p2, 'view-eat-iphone');
    check('A13 机位 ?view=eat 停在埋头吃的中段', s.view === 'eat' && s.viewOk && s.headIn, { view: s.view, viewOk: s.viewOk, headIn: s.headIn, phase: s.phase });
    await c2.close();
  }
}

async function feetCheck(browser) {
  const rows = [];
  {
    // 倒粮中：碗里堆到 35 粒以上、小橘在碗边待着的那一刻
    const { ctx, page } = await open(browser, PHONES.iphone, '?');
    const s = await page.evaluate(() => {
      const P = window.__PLAYTEST__; P.cmd('auto:good'); P.setSeed(3);
      let s, g = 0; do { P.step(100); s = P.snapshot(); } while (!(s.phase === 'kitchen' && s.inBowl >= 35 && (s.cat === 'Idle' || s.cat === 'Wait')) && s.phase !== 'end' && s.phase !== 'fail' && g++ < 1200);
      P.cmd('freeze:1'); return P.snapshot();
    });
    await page.waitForTimeout(500);
    await shot(page, 'feet-idle-iphone');
    rows.push({ where: '倒粮中·碗边待着', phase: s.phase, inBowl: s.inBowl, feetMinR: +s.feetMinR.toFixed(2), feetCover: +s.feetCover.toFixed(3) });
    await ctx.close();
  }
  {
    const { ctx, page } = await open(browser, PHONES.iphone, '?');
    await goodToEating(page, 7);
    const s = await page.evaluate(() => { const P = window.__PLAYTEST__; P.step(2500); P.cmd('freeze:1'); return P.snapshot(); });
    await page.waitForTimeout(500);
    await shot(page, 'feet-eating-iphone');
    rows.push({ where: '赢了吃饭中', phase: s.phase, inBowl: s.inBowl, feetMinR: +s.feetMinR.toFixed(2), feetCover: +s.feetCover.toFixed(3) });
    await ctx.close();
  }
  report.runs.feet = rows;
  for (const r of rows) check(`A14 ${r.where}：脚在碗外、碗里的猫粮盖住脚区域 ≤ 5%`, r.feetMinR >= 0 && r.feetCover <= 0.05, r);
}

// ---- 12-09 第三轮：三花进厨房、两只抢碗、点猫摸头、两碗到线判赢、打起来判输、扒袋子 ----
const runTo = (page, mode, seed, cond, maxMs) => page.evaluate(([mode, seed, cond, maxMs]) => {
  const P = window.__PLAYTEST__; P.cmd('auto:' + mode); P.setSeed(seed);
  const f = new Function('s', 'return ' + cond);
  let s = P.snapshot(), g = 0;
  while (!f(s) && s.phase !== 'end' && g++ < maxMs / 100) { P.step(100); s = P.snapshot(); if (s.phase === 'fail' && !f(s)) break; }
  return s;
}, [mode, seed, cond, maxMs]);
async function duoChecks(browser) {
  const { ctx, page, errors } = await open(browser, PHONES.iphone, '?');
  // A16 三花进厨房：精准档 5 个种子，小橘碗到 ArriveAt 粒（或三花在睡满）时三花醒来，3 s 内走到自己碗边、地上多出她的碗
  const arr = [];
  for (const seed of [1, 2, 3, 4, 7]) {
    const s1 = await runTo(page, 'good', seed, 's.sAwake', 60000);
    const s2 = await page.evaluate(() => { const P = window.__PLAYTEST__; let s = P.snapshot(), g = 0, t0 = s.simT; while (!(s.sReady && (s.sh === 'Wait' || s.sh === 'Envy')) && g++ < 70) { P.step(100); s = P.snapshot(); } return Object.assign(s, { took: +(s.simT - t0).toFixed(1) }); });
    arr.push({ seed, at: +s1.t.toFixed(1), arriveIn: s1.arriveIn, why: s1.arriveWhy, took: s2.took, sh: s2.sh, sReady: s2.sReady });
  }
  report.runs.arrive = arr;
  // 12-09 第四轮改口径：三花醒来先伸懒腰 2.6 s（预兆，A25），走到碗边从 3 s 内放宽到 5.5 s 内
  check('A16 三花闻着味进厨房、5.5 s 内走到自己碗边、她的碗放好（精准档 5 种子；第三轮是 3 s，第四轮加了伸懒腰）', arr.every((r) => r.sReady && (r.sh === 'Wait' || r.sh === 'Envy') && r.took <= 5.5 && (r.why !== 0 || r.arriveIn >= 30)), arr);
  // A17 两只抢碗：「只倒小橘碗」三花去抢、小橘被挤开、小橘碗被吃掉、火气涨；「只倒三花碗」反过来
  const st = await page.evaluate(() => {
    // 机制检查：火气消得快一点（FightDecay 30），免得还没看到抢就先打起来；看完改回来
    const P = window.__PLAYTEST__; P.cmd('set:FightDecay=30'); P.cmd('auto:xonly'); P.setSeed(7);
    let s = P.snapshot(), g = 0; while (s.sh !== 'Steal' && s.phase !== 'fail' && s.phase !== 'end' && g++ < 1200) { P.step(100); s = P.snapshot(); }
    const a = { x: s.inBowl, fight: s.fight, cat: s.cat, stolen: s.stolen };
    P.cmd('auto:'); P.step(2000); const b = P.snapshot(); P.cmd('set:FightDecay=1.5');
    return { sh: s.sh, catAtSteal: a.cat, xBefore: a.x, xAfter: b.inBowl, stolen: b.stolen - a.stolen, fightBefore: Math.round(a.fight), fightAfter: Math.round(b.fight), catAfter: b.cat, shAfter: b.sh };
  });
  const st2 = await page.evaluate(() => {
    const P = window.__PLAYTEST__; P.cmd('set:FightDecay=30'); P.cmd('auto:sonly'); P.setSeed(7);
    let s = P.snapshot(), g = 0; while (s.cat !== 'Steal' && s.phase !== 'fail' && s.phase !== 'end' && g++ < 1200) { P.step(100); s = P.snapshot(); }
    const a = { s: s.sIn, sw: s.swipes, sh: s.sh };
    const st0 = s.stolen; P.cmd('auto:'); P.step(2500); const b = P.snapshot(); P.cmd('set:FightDecay=1.5');
    return { cat: s.cat, shAtSteal: a.sh, sBefore: a.s, sAfter: b.sIn, stolen: b.stolen - st0, swipes: b.swipes - a.sw };
  });
  report.runs.steal = { st, st2 };
  // 碗里少没少按「从这只碗里吃掉几粒」算：自动驾驶停手时还有猫粮在半空，落进碗会把计数顶回去（12-09 第一次写成比计数，被这个骗过）
  check('A17 三花抢小橘的碗：小橘被挤开、从小橘碗里吃掉 ≥ 2 粒、火气涨', st.sh === 'Steal' && st.catAtSteal === 'Shoved' && st.stolen >= 2 && st.fightAfter > st.fightBefore, st);
  check('A17 小橘抢三花的碗：三花被挤开、从三花碗里吃掉 ≥ 2 粒、她冲它拍爪', st2.cat === 'Steal' && st2.shAtSteal === 'Shoved' && st2.stolen >= 2 && st2.swipes >= 1, st2);
  // A18 摸头：三花在抢时点她 → 回自己碗边、火气降、CalmDur 内不再抢；小橘扒袋子时点它 → 坐回去、叫声降；
  //            真实触摸点在猫身上：算摸了一下、袋子不倾斜（这一按不倒粮）；刚摸过三花又摸 → 她哈你
  const pet = await page.evaluate(() => {
    const P = window.__PLAYTEST__; P.cmd('auto:xonly'); P.setSeed(7);
    let s = P.snapshot(), g = 0; while (s.sh !== 'Steal' && s.phase !== 'fail' && g++ < 900) { P.step(100); s = P.snapshot(); }
    P.cmd('auto:'); P.step(300); const before = P.snapshot();
    P.cmd('pet:2'); P.step(1500); const after = P.snapshot();
    /* 摸完 1.5 + 2.5 = 4 s 内（CalmDur 4.5 s） */ let again = false; for (let i = 0; i < 25; i++) { P.step(100); const q = P.snapshot(); if (q.sh === 'Envy' || q.sh === 'Go' || q.sh === 'Steal') { again = q.simT - after.simT; break; } }
    return { shBefore: before.sh, fightBefore: Math.round(before.fight), shAfter: after.sh, fightAfter: Math.round(after.fight), petsSh: after.petsSh, againAfter: again };
  });
  const paw = await page.evaluate(() => {
    const P = window.__PLAYTEST__; P.cmd('auto:slow'); P.setSeed(7);
    let s = P.snapshot(), g = 0; while (s.cat !== 'Paw' && s.phase !== 'fail' && g++ < 900) { P.step(100); s = P.snapshot(); }
    let shake = 0; for (let i = 0; i < 6; i++) { P.step(100); shake = Math.max(shake, Math.abs(P.snapshot().shakeTilt)); }
    const before = P.snapshot(); P.cmd('auto:'); P.cmd('pet:1'); P.step(800); const after = P.snapshot();
    return { catBefore: before.cat, meowBefore: Math.round(before.meow), shake: +shake.toFixed(1), catAfter: after.cat, meowAfter: Math.round(after.meow) };
  });
  report.runs.pet = { pet, paw };
  check('A18 点三花摸头：她从小橘碗边回去、火气降、摸完 4 s 内不再眼红', pet.shBefore === 'Steal' && (pet.shAfter === 'Home' || pet.shAfter === 'Wait') && pet.fightAfter < pet.fightBefore && pet.petsSh >= 1 && pet.againAfter === false, pet);
  check('A21 小橘饿急了站起来扒袋子、袋子抖（倾斜抖动 > 8°），点它摸一下就坐回去、叫声降', paw.catBefore === 'Paw' && paw.shake > 8 && paw.catAfter !== 'Paw' && paw.meowAfter < paw.meowBefore, paw);
  await ctx.close();
  {
    // 真实触摸：手指点在小橘身上（页面按外框判定），算摸了一下，袋子不倾斜
    const { ctx: c2, page: p2 } = await open(browser, PHONES.iphone, '?');
    await p2.evaluate(() => window.__PLAYTEST__.cmd('wake'));
    await waitPhase(p2, ['kitchen'], 20000);
    await p2.waitForTimeout(700);
    const s0 = await snap(p2);
    const cdp = await c2.newCDPSession(p2);
    const W = PHONES.iphone.viewport.width, H = PHONES.iphone.viewport.height, b = s0.xjBox || [0.5, 0.5, 0.5, 0.5];   // 改前的版本没有外框，点画面正中
    const x = (b[0] + b[2]) / 2 * W, y = (b[1] * 0.6 + b[3] * 0.4) * H;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 4; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * 25 }] }); await p2.waitForTimeout(60); }
    await p2.waitForTimeout(300);
    const s1 = await snap(p2);
    await shot(p2, 'pet-touch-iphone');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    // 刚摸过三花又摸：先把三花摸醒（第一次），2 s 内再摸
    await p2.evaluate(() => { const P = window.__PLAYTEST__; P.step(1200); P.cmd('pet:2'); P.step(2000); P.cmd('pet:2'); P.step(300); });   // 先等摸小橘那一下摸完
    const s2 = await snap(p2);
    report.runs.petTouch = { box: b, at: [Math.round(x), Math.round(y)], pets: s1.pets, petWho: s1.petWho, tilt: Math.round(s1.tilt), hisses: s2.hisses, sAwake: s2.sAwake, arriveWhy: s2.arriveWhy };
    check('A18 手指点在小橘身上：算摸了一下、按着往下拉也不倒粮', s1.pets === 1 && s1.petWho === 1 && s1.tilt < 5, report.runs.petTouch);
    check('A18 摸醒睡着的三花（带起床气进厨房）、2 s 内再摸她就哈你', s2.sAwake && s2.arriveWhy === 2 && s2.hisses >= 1, report.runs.petTouch);
    await c2.close();
  }
  {
    // A19 两碗到线判赢；A20 打起来判输
    const { ctx: c3, page: p3, errors: e3 } = await open(browser, PHONES.iphone, '?');
    const rows = [];
    for (const [mode, seed] of [['good', 1], ['good', 2], ['good', 5], ['xonly', 1], ['xonly', 4], ['reckless', 2], ['sonly', 3]]) {
      const s = await runTo(p3, mode, seed, "s.phase === 'end' || s.phase === 'fail'", 120000);
      rows.push({ mode, seed, phase: s.phase, won: s.resultWon, winX: s.winX, winS: s.winS, fight: Math.round(s.fight), why: s.failCause });
    }
    report.runs.result = rows;
    const wins = rows.filter((r) => r.won), fails = rows.filter((r) => r.phase === 'fail');
    check('A19 两只碗都到线才判赢（赢的每一局：小橘 ≥ 60、三花 ≥ 36）', wins.length >= 3 && wins.every((r) => r.winX >= 60 && r.winS >= 36), wins);
    check('A20 火气满了两只打起来、碗打翻，判输（只倒一只碗、莽撞各档）', fails.length >= 3 && fails.every((r) => r.fight >= 100 && r.why) && rows.filter((r) => r.mode !== 'good').every((r) => r.phase === 'fail'), fails);
    check('A16–A20 跑批无页面报错', errors.length === 0 && e3.length === 0, [...errors, ...e3].slice(0, 3));
    await c3.close();
  }
}

// A15 闻碗时往碗心倒：落点圈压在小橘头上要变紫（aimHit=head），倒下去的猫粮真的砸到头弹出碗外、算撒（12-09 起第一粒砸到它就抽头，圈只在第一粒落下前是紫的）
async function sniffAimCheck(browser) {
  const { ctx, page } = await open(browser, PHONES.iphone, '?');
  const r = await page.evaluate(() => {
    const P = window.__PLAYTEST__; P.cmd('auto:good'); P.setSeed(7);
    let s, g = 0;
    do { P.step(50); s = P.snapshot(); } while (!(s.phase === 'kitchen' && s.cat === 'Sniff') && s.phase !== 'end' && s.phase !== 'fail' && g++ < 3000);
    const before = { hits: s.headHits, spilled: s.spilled, cat: s.cat, t: s.t };
    // 换成「不理小橘、瞄得准」的手：对准碗心、78° 倒，不加瞄准和倾斜噪声（莽撞档瞄准噪声大，圈不一定压在头上）
    ['HandIgnore=1', 'HandAimSd=0', 'HandTiltSd=0', 'HandTilt=78', 'HandDelay=0'].forEach((x) => P.cmd('set:' + x));
    P.cmd('auto:hand');
    let sawHead = false;
    for (let i = 0; i < 24; i++) { P.step(50); s = P.snapshot(); if (s.aimHit === 'head') sawHead = true; if (s.cat !== 'Sniff' || s.phase !== 'kitchen') break; }
    P.cmd('auto:'); P.step(1200); const s2 = P.snapshot();
    return { at: before, sawHead, hits: s2.headHits - before.hits, spilledMore: s2.spilled - before.spilled };
  });
  report.runs.sniffAim = r;
  check('A15 头在碗里时往碗心倒：落点圈变紫（aimHit=head）', r.at.cat === 'Sniff' && r.sawHead, r);
  check('A15 头在碗里时往碗心倒：猫粮砸到头、弹出碗外记成撒', r.hits > 0 && r.spilledMore > 0, r);
  await ctx.close();
}

async function difficultyBatch(browser) {
  // A15：四档自动驾驶各 10 个种子，统计胜率与闻碗（预兆提前量、砸到头的粒数）
  const { ctx, page, errors } = await open(browser, { viewport: { width: 390, height: 664 }, deviceScaleFactor: 1 }, '?');
  const seeds = quick ? [1, 2, 3] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const res = {};
  for (const mode of ['good', 'hand', 'reckless', 'slow']) {
    res[mode] = [];
    for (const seed of seeds) {
      const r = await page.evaluate(([mode, seed]) => {
        const P = window.__PLAYTEST__; P.cmd('auto:' + mode); P.setSeed(seed);
        let s, g = 0; do { P.step(2500); s = P.snapshot(); } while (s.phase !== 'end' && s.phase !== 'fail' && g++ < 80);
        return { won: s.resultWon, t: +s.resultTime.toFixed(1), spilled: s.resultSpilled, sniffs: s.sniffs, lead: +s.sniffLeadMin.toFixed(2), headHits: s.headHits, rubs: s.rubs };
      }, [mode, seed]);
      r.seed = seed; res[mode].push(r);
    }
    const w = res[mode].filter((r) => r.won).length;
    console.log(`  ${mode}: ${w}/${seeds.length} 赢，闻碗`, res[mode].map((r) => r.sniffs).join(' '), '砸头', res[mode].map((r) => r.headHits).join(' '), '提前量', res[mode].map((r) => r.lead).join(' '));
  }
  report.runs.difficulty = res;
  const rate = (m) => res[m].filter((r) => r.won).length / res[m].length;
  // 只算头真伸进过碗的局（lead ≥ 0）：莽撞档常常小橘刚起身往碗边走、三花就醒了，那局没有提前量可量
  const leads = Object.values(res).flat().filter((r) => r.sniffs > 0 && r.lead >= 0).map((r) => r.lead);
  check('A15 精准档胜率 ≥ 90%', rate('good') >= 0.9, { rate: rate('good') });
  check('A15 手抖档胜率 30%–90%', rate('hand') >= 0.3 && rate('hand') <= 0.9, { rate: rate('hand') });
  check('A15 莽撞、磨蹭档各输 ≥ 80%', rate('reckless') <= 0.2 && rate('slow') <= 0.2, { reckless: rate('reckless'), slow: rate('slow') });
  check('A15 每局都闻过碗（精准档样本）', res.good.every((r) => r.sniffs >= 1), { sniffs: res.good.map((r) => r.sniffs) });
  check('A15 闻碗预兆提前量每次 ≥ 1.4 s（SPEC：从起身往碗边走到头伸进碗）', leads.length > 0 && leads.every((x) => x >= 1.39), { min: leads.length ? Math.min(...leads) : null, n: leads.length });
  check('A15 样本里真有猫粮砸到头弹出去（手抖或莽撞档）', [...res.hand, ...res.reckless].some((r) => r.headHits > 0), { hand: res.hand.map((r) => r.headHits), reckless: res.reckless.map((r) => r.headHits) });
  check('A15 跑批无页面报错', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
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
  // 12-09 起莽撞档常在 5–6 s 就输（闻碗时砸到小橘头、它大叫一声），来不及撒到 15 粒；这条只是确认样本里真撒了很多，阈值从 15 降到 10
  check('A7 手抖档有撒粮、莽撞档每局撒 ≥ 10 粒（12-09 前是 15）', res.hand.some((r) => r.spilled > 0) && res.reckless.every((r) => r.spilled >= 10), { hand: res.hand.map((r) => r.spilled), reckless: res.reckless.map((r) => r.spilled) });
  check('自动驾驶跑批无页面报错', errors.length === 0, errors.slice(0, 5));
  await ctx.close();
}

(async () => {
  const browser = useChrome
    ? await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal'] })
    : await chromium.launch();
  report.browserVersion = browser.version();
  if (onlyArg) {
    const fns = { human: humanTouchBatch, auto: autopilotBatch, difficulty: difficultyBatch, hero: heroCheck, aspect: aspectChecks, duo: duoChecks, eat: eatCheck, feet: feetCheck, sniff: sniffAimCheck, r4: (b) => (typeof r4Checks === 'function' ? r4Checks(b) : null) };
    for (const k of onlyArg.split(',')) if (fns[k]) await fns[k](browser);
    await browser.close();
    report.failed = failed;
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
    console.log(failed ? `\n${failed} 项没过` : '\n全部通过', `；只跑了 ${onlyArg}，输出在 ${out}`);
    process.exit(failed ? 1 : 0);
  }
  if (onlyR4) {
    await heroCheck(browser);
    await aspectChecks(browser);
    if (typeof r4Checks === 'function') await r4Checks(browser);
    await browser.close();
    report.failed = failed;
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
    console.log(failed ? `\n${failed} 项没过` : '\n全部通过', `；只跑了第四轮检查，输出在 ${out}`);
    process.exit(failed ? 1 : 0);
  }
  if (onlySymptoms) {
    await duoChecks(browser);
    await eatCheck(browser);
    await feetCheck(browser);
    await sniffAimCheck(browser);
    await difficultyBatch(browser);
    await humanTouchBatch(browser);
    await browser.close();
    report.failed = failed;
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
    console.log(failed ? `\n${failed} 项没过` : '\n全部通过', `；只跑了第二轮的症状检查，输出在 ${out}`);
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
  for (const v of ['hero', 'pour', 'eat', 'wake', 'end', 'arrive', 'duo', 'steal', 'steal2', 'paw', 'pet', 'fight']) {
    for (const [tag, vp] of Object.entries(PHONES)) {
      if (tag === 'android' && v !== 'pour' && v !== 'duo') continue;
      const { ctx, page, errors } = await open(browser, vp, `?view=${v}`);
      await page.waitForTimeout(900);
      const s = await snap(page);
      await shot(page, `view-${v}-${tag}`);
      check(`A8 机位 ${v}（${tag}）回报与请求一致`, s.view === v && s.viewOk && s.frozen, { view: s.view, viewOk: s.viewOk, phase: s.phase });
      if (v === 'pour' || v === 'duo') {
        const rs = await rects(page, ['#meters', '#bowl', '#spill', '#hint', '#pad']);
        const bad = [];
        for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) if (overlap(rs[i], rs[j])) bad.push(rs[i].sel + '×' + rs[j].sel);
        const vw = vp.viewport.width, vh = vp.viewport.height;
        const outside = rs.filter((r) => r.x < 0 || r.y < 0 || r.x + r.w > vw || r.y + r.h > vh).map((r) => r.sel);
        check(`A9 倒粮中界面不重叠、不出屏（${tag}）`, bad.length === 0 && outside.length === 0 && rs.length >= 3, { bad, outside, n: rs.length });
      }
      if (v === 'end') {
        // 12-09 第三轮：两个手机视口的真实输入那一局现在常常输（只倒小橘碗，三花来抢），结局卡的按钮改在这个机位上查
        await waitVisible(page, '#c-end', 5000).catch(() => {});
        const b = await button(page, '#btn-again');
        check(`A3 结局卡按钮完整在可视区且点得到（${tag}，?view=end）`, b.visible && b.inside && b.hit, b);
      }
      if (v === 'wake' || v === 'fight') {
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
  await duoChecks(browser);
  await eatCheck(browser);
  await feetCheck(browser);
  await sniffAimCheck(browser);
  await heroCheck(browser);
  if (typeof r4Checks === 'function') await r4Checks(browser);
  await difficultyBatch(browser);
  await humanTouchBatch(browser);

  await browser.close();
  report.failed = failed;
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
  console.log(failed ? `\n${failed} 项没过` : '\n全部通过', `；截图和 report.json 在 ${out}，要逐张打开看`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
