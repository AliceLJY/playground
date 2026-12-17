// 正常速度真按一整局：知道答案的玩家，会赶三花、会等颠完；没通关或有报错就退出码 1。用法：NODE_PATH="$(npm root -g)" node tools/realplay.cjs <页面地址>
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, hasTouch: true }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(process.argv[2] + '?seed=21'); await p.waitForFunction(() => window.__PLAYTEST__ && window.__PLAYTEST__.ready, null, { polling: 100 }); await p.click('#card button');
  await p.evaluate(() => { window.__f = []; let l = performance.now(); requestAnimationFrame(function k(t) { __f.push(t - l); l = t; requestAnimationFrame(k); }); });
  const look = () => p.evaluate(() => { const s = __PLAYTEST__.snapshot(), g = __PLAYTEST__.game(), c = __PLAYTEST__.cat; return { ...s, need: g.need, bump: g.bump(), thief: g.thief && { x: c.x, y: c.y, t: g.thief.t }, card: document.querySelector('#card').classList.contains('on') && document.querySelector('#card h1').textContent + '｜' + document.querySelector('#card p').textContent, shoo: g.shooCount, stolen: g.stolenCount }; });
  const t0 = Date.now(), seen = {}; let s, conts = 0, pokes = 0;
  while (Date.now() - t0 < 200000) {
    s = await look(); seen[s.level] = 1; if (s.card) { if (s.phase === 'won' || conts > 3) break; conts++; await p.click('#card button'); continue; }
    if (s.busy || s.phase !== 'play') { await p.waitForTimeout(80); continue; }
    if (s.thief && s.thief.t > 0.45) { await p.mouse.click(s.thief.x, Math.max(70, s.thief.y - 40)); await p.waitForTimeout(60); continue; }
    if (s.bump.warn > 0 || s.bump.on > 0.3) { await p.waitForTimeout(60); continue; }
    const i = s.buns.findIndex((x) => !x.gone && !x.popped && s.need[x.kind] > 0); if (i < 0) { await p.waitForTimeout(80); continue; }
    const o = s.buns[i]; await p.mouse.move(o.x, o.y); await p.mouse.down(); await p.waitForTimeout(260); await p.mouse.up(); pokes++; await p.waitForTimeout(150); if (await p.isEnabled('#pick')) await p.click('#pick', { timeout: 1000 }).catch(() => {}); await p.waitForTimeout(120);
  }
  const fr = await p.evaluate(() => { const a = __f.slice(30).sort((x, y) => x - y); return { 中位毫秒: +a[a.length >> 1].toFixed(1), p95: +a[a.length * 0.95 | 0].toFixed(1), p99: +a[a.length * 0.99 | 0].toFixed(1) }; });
  console.log(JSON.stringify({ phase: s.phase, 走过的笼: Object.keys(seen).join(' '), hearts: s.hearts, 续关: conts, pokes, 拍三花: s.shoo, 被偷: s.stolen, card: s.card, 秒: (Date.now() - t0) / 1000 | 0, 帧: fr, errs }, null, 1)); await b.close(); if (s.phase !== 'won' || errs.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
