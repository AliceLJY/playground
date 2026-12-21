// 浏览器检查：NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <页面地址> <输出目录>
// 手机 390×664 与电脑 1440×900 各跑：开始页 → 每关开局横幅 → 点错 → 提示 → 点齐每关全部不同 → 结算；量两张图是否完整在可视区。
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const [url, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const fails = []; const ok = (c, m) => { if (!c) fails.push(m); };
(async () => {
  const b = await chromium.launch();
  for (const [name, vp] of [['phone', { width: 390, height: 664 }], ['desktop', { width: 1440, height: 900 }]]) {
    const p = await b.newPage({ viewport: vp, deviceScaleFactor: 1 });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto(url); await p.waitForFunction(() => window.__PLAYTEST__ && window.__PLAYTEST__.ready, null, { polling: 100 });
    await p.screenshot({ path: path.join(out, `${name}-title.png`) });
    const btn = await p.$('#panel-buttons button.main'); ok(btn && await btn.isVisible(), `${name} 开始按钮看不见`);
    const bb = await btn.boundingBox(); ok(bb && bb.y + bb.height <= vp.height, `${name} 开始按钮掉出屏幕`);
    await p.click('#panel-buttons button.main');   // 放歌开始：顺带验歌词跟着播放走
    await p.waitForFunction(() => document.querySelector('#song').readyState >= 1, null, { polling: 100, timeout: 15000 });
    // 2026-12-21：站点搬到 Cloudflare 后，静态文件不支持分段取（Range 请求回整份 200），歌跳不了进度；本地 http.server 也一样。
    // 所以不再「跳到 40 秒看歌词」，改成两件：歌真的在往前放；歌词表在 40 秒处给的是那一句。
    const t0s = await p.evaluate(() => document.querySelector('#song').currentTime); await p.waitForTimeout(1500);
    const t1s = await p.evaluate(() => { const a = document.querySelector('#song'); return a.paused ? -1 : a.currentTime; });
    ok(t1s > t0s, `${name} 点了放歌开始，歌没在放：${t0s} → ${t1s}`);
    const ly = await p.evaluate(() => window.__PLAYTEST__.lyricAt(40)); ok(ly === '臨別細細相送', `${name} 40 秒处歌词不对：${ly}`);
    await p.screenshot({ path: path.join(out, `${name}-lyric.png`) });
    await p.evaluate(() => document.querySelector('#song').pause());
    const NL = await p.evaluate(() => window.SPOT_LEVELS.length);
    for (let li = 0; li < NL; li++) {
      await p.evaluate((i) => window.__PLAYTEST__.start(i), li);
      await p.waitForFunction(() => [...document.querySelectorAll('.pic img')].every((i) => i.complete && i.naturalWidth > 0), null, { polling: 100 });
      const banner = await p.textContent('#banner'); ok(new RegExp(`第 ${li + 1} 关：`).test(banner), `${name} 第 ${li + 1} 关开局横幅没有：${banner}`);
      const rects = await p.$$eval('.pic', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
      for (const r of rects) ok(r[0] >= -1 && r[2] <= vp.width + 1 && r[1] >= -1 && r[3] <= vp.height + 1, `${name} 第 ${li + 1} 关有张图出了可视区：${r.map(Math.round)}`);
      if (li === 1) {
        await p.screenshot({ path: path.join(out, `${name}-L2-open.png`) });
        const miss = await p.evaluate(() => { global = window; let m = null; const L = window.SPOT_LEVELS[1]; for (let y = 40; y < 1080 && !m; y += 60) for (let x = 40; x < 1920; x += 60) if (window.SpotCore.hitTest(L, x, y, []) < 0) { m = [x, y]; break; } return window.__PLAYTEST__.tapImage(m[0], m[1], 1).misses; });
        ok(miss === 1, `${name} 点空白没记错`);
        await p.click('#hint-btn'); await p.waitForTimeout(150);
        ok(await p.$$eval('circle.hint', (e) => e.length) === 2, `${name} 提示圈没在两张图上同时出现`);
        await p.screenshot({ path: path.join(out, `${name}-L2-hint.png`) });
      }
      if (li === 12) await p.screenshot({ path: path.join(out, `${name}-L13-open.png`) });
      const snap = await p.evaluate((i) => { const L = window.SPOT_LEVELS[i]; let s; L.diffs.forEach((d, k) => { const c = window.SpotCore.circleOf(d); s = window.__PLAYTEST__.tapImage(c.cx, c.cy, k % 2); }); return s; }, li);
      const nd = await p.evaluate((i) => window.SPOT_LEVELS[i].diffs.length, li);
      ok(snap.done && snap.found.length === nd, `${name} 第 ${li + 1} 关点齐 ${nd} 处没过关`);
      ok(await p.$$eval('circle.found', (e) => e.length) === nd * 2, `${name} 第 ${li + 1} 关圈数不是 ${nd}×2`);
      if (li === 1) await p.screenshot({ path: path.join(out, `${name}-L2-found.png`) });
      await p.waitForSelector('#panel:not([hidden])', { timeout: 3000 });
      if (li === NL - 1) await p.screenshot({ path: path.join(out, `${name}-last-done.png`) });
      await p.click('#panel-buttons button:last-child');
    }
    // 2026-12-21 陌生人试玩后补的几条
    await p.evaluate(() => { localStorage.clear(); }); await p.goto(url + '?view=done&level=3'); await p.waitForSelector('#panel:not([hidden])', { timeout: 4000 });
    ok(await p.evaluate(() => localStorage.getItem('spot-diff-done-v1')) === null, `${name} 固定机位 ?view=done 往浏览器里记了通关`);
    await p.goto(url); await p.waitForFunction(() => window.__PLAYTEST__ && window.__PLAYTEST__.ready, null, { polling: 100 });
    ok(/三星：不用提示、点错不超过 2 次/.test(await p.textContent('#panel-text')), `${name} 开始页没写三星条件`);
    await p.click('#panel-buttons button:last-child');   // 静音开始
    ok(!(await p.evaluate(() => document.querySelector('#lyric').classList.contains('on'))), `${name} 静音开始还冒歌词`);
    await p.evaluate(() => window.__PLAYTEST__.start(12));   // 高手第一关
    ok(/连错 3 次停 3 秒/.test(await p.textContent('#banner')), `${name} 高手档开局没说连错会停`);
    await p.evaluate(() => { const L = window.SPOT_LEVELS[12]; for (const k of [0, 1]) { const c = window.SpotCore.circleOf(L.diffs[k]); window.__PLAYTEST__.tapImage(c.cx, c.cy, 1); } });
    const t0 = await p.textContent('#time'); await p.click('#menu-btn'); await p.waitForTimeout(2300);
    ok(/重开这关/.test(await p.textContent('#panel-buttons')), `${name} 选关面板没有「重开这关」`);
    await p.click('#level-row button.cur');   // 在选关面板里点当前这关：应当接着玩，不清进度
    const s2 = await p.evaluate(() => window.__PLAYTEST__.snapshot()); ok(s2.level === 12 && s2.found.length === 2, `${name} 选关面板点当前关把进度清了：${JSON.stringify(s2)}`);
    await p.waitForTimeout(300); const t1 = await p.textContent('#time');
    const sec = (t) => { const m = /(\d+):(\d+)/.exec(t); return +m[1] * 60 + +m[2]; };
    ok(Math.abs(sec(t0) - sec(t1)) <= 1, `${name} 开着选关面板时计时还在走：${t0} → ${t1}`);
    await p.click('#hint-btn'); await p.waitForTimeout(100);
    const hr = await p.$eval('circle.hint', (e) => +e.getAttribute('r')); ok(hr <= 170, `${name} 提示圈半径 ${hr} 太大`);
    await p.evaluate(() => window.__PLAYTEST__.start(1)); await p.click('#hint-btn'); await p.waitForTimeout(100);
    const hr2 = await p.$$eval('circle.hint', (es) => Math.max(...es.map((e) => +e.getAttribute('r')))); ok(hr2 <= 170, `${name} 第 2 关提示圈半径 ${hr2} 太大`);
    await p.screenshot({ path: path.join(out, `${name}-L2-hint-capped.png`) });
    await p.waitForTimeout(6300); ok(await p.$eval('#banner', (e) => e.hidden), `${name} 开局横幅 6 秒后还盖着`);
    ok(errs.length === 0, `${name} 页面报错：${errs.join(' | ')}`);
    await p.close();
  }
  await b.close();
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ fails }, null, 1));
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
