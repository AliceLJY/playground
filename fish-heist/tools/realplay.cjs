// 正常速度真拖一整局：知道机关的玩家，会松手、会看灯。没通关或有报错退出码 1。用法：NODE_PATH="$(npm root -g)" node tools/realplay.cjs <页面地址>
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, hasTouch: true }), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(process.argv[2] + '?seed=21'); await p.waitForFunction(() => window.__PLAYTEST__ && window.__PLAYTEST__.ready, null, { polling: 100 }); await p.click('#card button');
  await p.evaluate(() => { window.__f = []; let l = performance.now(); requestAnimationFrame(function k(t) { __f.push(t - l); l = t; requestAnimationFrame(k); }); });
  const S = () => p.evaluate(() => ({ ...__PLAYTEST__.snapshot(), stats: __PLAYTEST__.game().stats, card: document.querySelector('#card').classList.contains('on') && document.querySelector('#card h1').textContent + '｜' + document.querySelector('#card p').textContent })), t0 = Date.now(), seen = {}; let s, conts = 0;
  while (Date.now() - t0 < 240000) {
    s = await S(); seen[s.level] = 1; if (s.card) { if (s.phase === 'won' || conts > 5) break; conts++; await p.click('#card button'); continue; } if (s.busy || s.phase !== 'play' || s.granny !== 'sleep' || s.noise > 0.75) { await p.waitForTimeout(60); continue; }
    if (await p.isVisible('#leave')) { await p.click('#leave').catch(() => {}); await p.waitForTimeout(100); continue; }
    const f = s.fish.filter((x) => !x.gone && x.trap !== 'fake' && !(x.trap === 'zap' && x.red))[0]; if (!f) { await p.waitForTimeout(40); continue; }
    if (f.trap === 'zap') { for (let k = 0; k < 80; k++) { const q = await S(); if (q.fish.some((x) => x.trap === 'zap' && x.x === f.x && x.red)) break; await p.waitForTimeout(15); } for (let k = 0; k < 90; k++) { const q = await S(); if (!q.fish.some((x) => x.trap === 'zap' && x.x === f.x && x.red)) break; await p.waitForTimeout(15); } if ((await S()).granny !== 'sleep') continue; }
    await p.mouse.move(f.x, f.y); await p.mouse.down(); await p.waitForTimeout(f.trap === 'zap' ? 20 : 120); let y = f.y, t1 = Date.now(), k = 0; const speed = { bell: 0.24, snap: 2.6, zap: 1.6 }[f.trap] || 0.95;
    while (Date.now() - t1 < 6000) { const q = await S(); if (!q.holding || q.granny !== 'sleep') break; const me = q.fish.find((x) => Math.abs(x.x - f.x) < 60 && x.trap === 'glue' && x.stuck > 0 && f.trap === 'glue'); k++; if (me) { await p.mouse.move(f.x + (k % 2 ? 22 : -22), y); await p.waitForTimeout(25); continue; } y = Math.max(y, f.y) + speed * s.perY * 0.02; await p.mouse.move(f.x, f.trap === 'glue' ? y : f.y + speed * s.perY * (Date.now() - t1) / 1000); await p.waitForTimeout(12); } await p.mouse.up(); await p.waitForTimeout(60);
  }
  const fr = await p.evaluate(() => { const a = __f.slice(30).sort((x, y) => x - y); return { 中位毫秒: +a[a.length >> 1].toFixed(1), p95: +a[a.length * 0.95 | 0].toFixed(1), p99: +a[a.length * 0.99 | 0].toFixed(1) }; });
  console.log(JSON.stringify({ phase: s.phase, 走过的匾: Object.keys(seen).join(' '), 续关: conts, stats: s.stats, card: s.card, 秒: (Date.now() - t0) / 1000 | 0, 帧: fr, errs }, null, 1)); await b.close(); if (s.phase !== 'won' || errs.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
