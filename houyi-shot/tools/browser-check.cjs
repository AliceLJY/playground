'use strict';
// 浏览器验收：真实点按走一遍三关，逐张截图，检查页面报错、按钮是否完整落在手机可视区内。
// 用法：NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <页面地址> <截图目录>
//   本地：先在仓库根目录 python3 -m http.server 8765，再传 http://127.0.0.1:8765/houyi-shot/
//   线上：https://aliceljy.github.io/playground/houyi-shot/
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const url = process.argv[2] || 'http://127.0.0.1:8765/houyi-shot/';
const out = process.argv[3] || 'qa-shots';
fs.mkdirSync(out, { recursive: true });
const VIEWPORTS = [{ name: 'iphone', width: 390, height: 664 }, { name: 'android', width: 412, height: 700 }, { name: 'desktop', width: 1280, height: 800 }];
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); };

(async () => {
  const browser = await chromium.launch();
  for (const vp of VIEWPORTS) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__PLAYTEST__ && window.__PLAYTEST__.ready, null, { polling: 100 });
    const snap = () => page.evaluate(() => window.__PLAYTEST__.snapshot());
    const step = ms => page.evaluate(m => window.__PLAYTEST__.step(m), ms);
    const shot = n => page.screenshot({ path: path.join(out, `${vp.name}-${n}.png`) });
    // 按钮在屏幕上的矩形（逻辑坐标换屏幕坐标）
    const btnRects = () => page.evaluate(() => {
      const cv = document.getElementById('c'), W = 1080, H = 1920, cw = cv.clientWidth, ch = cv.clientHeight, s = Math.min(cw / W, ch / H), ox = (cw - W * s) / 2, oy = (ch - H * s) / 2;
      return (window.__houyi_buttons || []).map(b => ({ id: b.id, x: ox + b.x * s, y: oy + b.y * s, w: b.w * s, h: b.h * s }));
    });
    const tapButton = async id => {
      const r = (await btnRects()).find(b => b.id === id);
      check(!!r, `${vp.name}: 屏幕上有「${id}」按钮`); if (!r) return;
      check(r.x >= 0 && r.y >= 0 && r.x + r.w <= vp.width && r.y + r.h <= vp.height, `${vp.name}: 「${id}」按钮完整在可视区内`);
      check(r.h >= 36, `${vp.name}: 「${id}」按钮高 ${r.h.toFixed(0)}px，够手指点`);
      // 卡片下沿和按钮上沿至少隔 20 个逻辑像素（第二关知识卡原先贴着「下一关」）
      const gap = await page.evaluate(i => { const b = (window.__houyi_buttons || []).find(b => b.id === i), L = window.__houyi_layout; if (!b || !L) return null;
        let g = Infinity; for (const c of L.cards) if (c.x < b.x + b.w && c.x + c.w > b.x) g = Math.min(g, c.y >= b.y + b.h ? c.y - (b.y + b.h) : b.y - (c.y + c.h)); return g; }, id);
      check(gap == null || gap >= 20, `${vp.name}: 「${id}」按钮和卡片隔开 ${gap === Infinity ? '（没有卡片）' : Math.round(gap) + ' 像素'}`);
      await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2); await step(50);
    };
    const drag = async (dx, dy) => {
      const x = vp.width / 2, y = vp.height * 0.55;
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 10 }); await step(30); await page.mouse.up(); await step(30);
    };
    // 结果卡、金星特写不能盖住「地球带着你往这边跑」那两行标注（2026-12-08 巡检单第 4 条）
    let coverChecks = 0;
    const noCover = async where => {
      const l = await page.evaluate(() => window.__houyi_layout);
      check(!!l && Array.isArray(l.cards), `${vp.name}: ${where} 读得到卡片和标注的外框`); if (!l) return;
      const b = l.earthLabel, hit = b && l.cards.find(c => b.x < c.x + c.w && b.x + b.w > c.x && b.y < c.y + c.h && b.y + b.h > c.y);
      if (l.cards.length) coverChecks++;
      check(!hit, `${vp.name}: ${where} 标注没被卡片盖住${hit ? `（标注 y ${b.y.toFixed(0)}–${(b.y + b.h).toFixed(0)}，卡片从 y ${hit.y.toFixed(0)} 起）` : ''}`);
    };
    await step(100); await shot('00-title');
    await tapButton('start');
    check((await snap()).scene === 'l1', `${vp.name}: 点「开射」进第一关`);
    // 陌生人第一分钟：不看说明，往后拖一下就能射出去
    const k = Math.min(vp.width / 1080, vp.height / 1920);
    await drag(-200 * k * 2.2, 260 * k * 2.2); await shot('01-l1-first-drag');
    let s = await snap(); check(s.phase === 'fly' && s.l1 === 'landed', `${vp.name}: 第一次拖拽就射出了一箭（${s.phase}/${s.l1}）`);
    await step(3000); await shot('02-l1-result');
    await tapButton('upgrade'); await drag(-200 * k * 2.2, 260 * k * 2.2); await step(3000);
    await tapButton('upgrade'); check((await snap()).weapon === 2, `${vp.name}: 两次升级后拿到火箭`);
    // 火箭满力竖直往下拖 → 往上射
    await drag(0, 440 * k * 2.2); await step(3500); await shot('03-l1-rocket');
    s = await snap(); check(s.l1 === 'escaped', `${vp.name}: 火箭满力飞出地球（${s.l1}）`);
    await tapButton('next');
    // 第二关：先对准太阳（往下拖 = 往上射）—— 应该失败
    await drag(0, 400 * k * 2.2); await step(4000); await shot('04-l2-at-sun'); await noCover('第二关没射中的结果卡');
    s = await snap(); check(s.l2 !== 'hitSun', `${vp.name}: 对准太阳射打不中（${s.l2}）`);
    await tapButton('retry');
    // 往右拖 = 往左（地球反方向）射
    await drag(400 * k * 2.2, 0); await step(4000); await shot('05-l2-retro'); await noCover('第二关知识卡');
    s = await snap(); check(s.l2 === 'hitSun', `${vp.name}: 往反方向射撞进太阳（${s.l2}）`);
    await tapButton('next');
    await drag(400 * k * 2.2, 0); await step(3000); await shot('06-l3-flyby'); await noCover('第三关金星特写');
    s = await snap(); check(s.phase === 'flyby', `${vp.name}: 第三关碰到金星（${s.phase}）`);
    // 特写说明与瞄准点（第二轮 2）：说明写「按住拖动小黄点，松手就过」，另有一句从前面过会减速；黄点半径不小于 20、带描边
    const fb = await page.evaluate(() => window.__houyi_layout && window.__houyi_layout.flyby);
    check(!!fb && fb.title.includes('按住拖动小黄点，松手就过'), `${vp.name}: 特写说明写明怎么操作（${fb && fb.title}）`);
    check(!!fb && /前面/.test(fb.tip) && /减速/.test(fb.tip), `${vp.name}: 特写里有一句从金星前面过会减速（${fb && fb.tip}）`);
    check(!!fb && fb.dot.r >= 20 && fb.dot.ring > fb.dot.r, `${vp.name}: 瞄准点够大、带一圈描边（${fb && JSON.stringify(fb.dot)}）`);
    // 面板外按下不算一次（第二轮 1）：点星图上太阳旁边，借力次数不变、仍在特写里
    { const toScr = await page.evaluate(() => { const cv = document.getElementById('c'), sc = Math.min(cv.clientWidth / 1080, cv.clientHeight / 1920); return [(cv.clientWidth - 1080 * sc) / 2, (cv.clientHeight - 1920 * sc) / 2, sc]; });
      const n0 = (await snap()).l3.n; let stayed = true;
      for (const [lx, ly] of [[540, 500], [200, 1000], [20, 1500]]) { await page.mouse.move(toScr[0] + lx * toScr[2], toScr[1] + ly * toScr[2]); await page.mouse.down(); await step(30); await page.mouse.up(); await step(200); const q = await snap(); if (q.phase !== 'flyby' || q.l3.n !== n0) stayed = false; }
      check(stayed, `${vp.name}: 特写时点面板外三处都不算一次`); }
    // 在特写里拖到「金星前面」紧贴的位置松手，七次
    for (let i = 0; i < 7; i++) {
      s = await snap(); if (s.phase !== 'flyby') break;
      const pt = await page.evaluate(() => {
        const g = window.__houyi.inset(), side = window.__houyi.frontSide(), d = side * 82;
        const lx = g.x + g.rightScr[0] * d, ly = g.y + g.rightScr[1] * d;
        const cv = document.getElementById('c'), W = 1080, H = 1920, cw = cv.clientWidth, ch = cv.clientHeight, sc = Math.min(cw / W, ch / H);
        return [(cw - W * sc) / 2 + lx * sc, (ch - H * sc) / 2 + ly * sc];
      });
      await page.mouse.move(pt[0], pt[1]); await page.mouse.down(); await step(30); await page.mouse.up(); await step(3000);
      if (i === 0) await shot('07-l3-after-first');
    }
    await step(3000); await shot('08-l3-result'); await noCover('第三关知识卡');
    check(coverChecks === 4, `${vp.name}: 四处都真有卡片在场（${coverChecks}）`);
    s = await snap(); check(s.phase === 'result' && s.stars >= 2, `${vp.name}: 七次都从前面过拿到两星以上（${s.stars} 星，${s.record} km）`);
    await tapButton('next'); await shot('09-end');
    check((await snap()).scene === 'end', `${vp.name}: 进判决页`);
    await tapButton('again');
    check(errs.length === 0, `${vp.name}: 页面无报错 ${errs.join(' | ')}`);
    await page.close();
  }
  await browser.close();
  console.log(fails.length ? `\n${fails.length} 项没过` : '\n全部通过');
  process.exit(fails.length ? 1 : 0);
})();
