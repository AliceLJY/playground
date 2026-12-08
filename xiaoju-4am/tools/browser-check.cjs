// 小橘四点要饭 浏览器验收（手动跑，不进 CI）。用本机已装的 Playwright，默认用它自带的 Chromium。
//   cd xiaoju-4am && python3 -m http.server 8981 --bind 127.0.0.1
//   NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <输出目录> [页面地址] [--chrome] [--quick]
// 页面地址默认 http://127.0.0.1:8981/index.html；--chrome 改用本机 Chrome 加 Metal（有真 GPU，帧率才算数）；--quick 自动驾驶每档只跑 3 个种子。
// 做的事（对应 SPEC.md 验收）：A2/A3 两个手机视口用真实鼠标从开场玩到结局、按钮可见可点；触屏按住往下拉能倒粮；
// A8 四个固定机位；A9 倒粮中界面元素不重叠；A4–A7 四档自动驾驶跨种子统计；另拍桌面默认档和开局 30 秒连拍。
// 绿了只说明能跑、能玩完、数字在阈值里；截图要逐张打开看，手感和声音要人试。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); if (i < 0) return false; args.splice(i, 1); return true; };
const useChrome = flag('--chrome');
const quick = flag('--quick');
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
        const rs = await rects(page, ['#meters', '#bowl', '#spill', '#hint']);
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

  await browser.close();
  report.failed = failed;
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
  console.log(failed ? `\n${failed} 项没过` : '\n全部通过', `；截图和 report.json 在 ${out}，要逐张打开看`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
