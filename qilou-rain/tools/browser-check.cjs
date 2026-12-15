// 真实浏览器检查：正常入口进、键鼠与触屏各走一段、固定机位逐个进、整局自动打通。
// 用法：NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <页面地址> <输出目录>
//   本地打包产物 http://127.0.0.1:8947/dist/index.html ，线上 https://aliceljy.github.io/playground/qilou-rain/
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const results = []; let fail = 0;
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: String(detail) }); if (!ok) fail++; console.log(ok ? 'PASS' : 'FAIL', name, detail); };
(async () => {
  const base = process.argv[2], out = process.argv[3]; fs.mkdirSync(out, { recursive: true });
  const origin = new URL(base).origin, dir = new URL('.', base).pathname;
  const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const ready = p => p.waitForFunction(() => window.__PLAYTEST__ && window.__PLAYTEST__.ready, null, { polling: 100, timeout: 40000 });
  const snap = p => p.evaluate(() => window.__PLAYTEST__.snapshot());
  const open = async (query, vp, touch) => {
    const ctx = await browser.newContext({ viewport: vp, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: touch ? 2 : 1 }), page = await ctx.newPage();
    page.errs = []; page.ext = [];
    page.on('pageerror', e => page.errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') page.errs.push(m.text()); });
    page.on('request', r => { const u = new URL(r.url()); if (u.origin !== origin || !u.pathname.startsWith(dir)) page.ext.push(r.url()); });
    await page.goto(base + query); await ready(page);
    return page;
  };

  // ---- 桌面：标题页 → 开始 → 走、看、喷、拍、暂停 ----
  let page = await open('?seed=7', { width: 1440, height: 810 });
  const info = await page.evaluate(() => window.__qilou.info());
  console.log('GPU', info.gpu, '画质', info.quality.name, 'dpr', info.dpr);
  check('不是软渲染', !/SwiftShader/i.test(info.gpu), info.gpu);
  check('标题页不向页面目录以外发请求', page.ext.length === 0, page.ext.slice(0, 3).join(' '));
  await page.waitForTimeout(1500); await page.screenshot({ path: path.join(out, 'title.png') });
  const t0 = Date.now(); await page.click('[data-act="start"]'); await page.waitForFunction(() => window.__PLAYTEST__.snapshot().mode === 'play', null, { polling: 50, timeout: 5000 });
  const a = await snap(page);
  check('点「开始」进入游戏', a.mode === 'play' && a.sealed === 0 && a.hp === 100, JSON.stringify(a));
  await page.keyboard.down('w');
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(out, `open-${i}.png`) }); }
  await page.keyboard.up('w');
  const b = await snap(page), secs = (b.t - a.t);
  check('按住 W 朝南走，步速 3.6–4.6 米每秒', b.z > a.z + 8 && (b.z - a.z) / secs > 3.6 && (b.z - a.z) / secs < 4.6, `${(b.z - a.z).toFixed(1)} m / ${secs.toFixed(2)} s，x 偏 ${(b.x - a.x).toFixed(2)}`);
  check('直走不跑偏', Math.abs(b.x - a.x) < 0.5, 'x ' + (b.x - a.x).toFixed(2));
  await page.mouse.move(700, 400); await page.mouse.down(); await page.waitForTimeout(150);
  const f0 = await snap(page);
  await page.mouse.move(860, 400, { steps: 8 }); await page.waitForTimeout(600);
  const f1 = await snap(page);
  check('按下左键 150 毫秒内开始喷', f0.firing, 'firing=' + f0.firing);
  check('拖动转头', Math.abs(f1.yaw - f0.yaw) > 0.2, (f1.yaw - f0.yaw).toFixed(2) + ' rad');
  check('喷的时候药量在掉', f1.tank < 100, 'tank ' + f1.tank);
  await page.mouse.up(); await page.waitForTimeout(100);
  check('松开就停', !(await snap(page)).firing);
  const s0 = await page.evaluate(() => window.__qilou.sim.stats.slaps); await page.keyboard.press('k'); await page.waitForTimeout(120);
  check('按 K 拍一下', await page.evaluate(() => window.__qilou.sim.stats.slaps) === s0 + 1);
  await page.keyboard.press('f'); await page.waitForTimeout(120);
  check('F 不再是拍（它紧挨着走路键，容易按错）', await page.evaluate(() => window.__qilou.sim.stats.slaps) === s0 + 1);
  await page.keyboard.down('j'); await page.waitForTimeout(200); const kj = await snap(page); await page.keyboard.up('j'); await page.waitForTimeout(100);
  check('按住 J 喷、松开停', kj.firing && !(await snap(page)).firing);
  const y0 = (await snap(page)).yaw; await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(300); await page.keyboard.up('ArrowLeft');
  check('方向键转头', Math.abs((await snap(page)).yaw - y0) > 0.3);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  check('Esc 暂停，时间不走', (await snap(page)).mode === 'paused');
  const p0 = (await snap(page)).t; await page.waitForTimeout(500); const p1 = (await snap(page)).t;
  check('暂停期间模拟时间不动', p0 === p1, p0 + ' → ' + p1);
  await page.click('[data-act="resume"]'); await page.waitForTimeout(200);
  check('继续回到游戏', (await snap(page)).mode === 'play');
  check('到这里页面零报错', page.errs.length === 0, page.errs.slice(0, 3).join(' | '));
  // 顶墙不穿
  await page.evaluate(() => { const q = window.__qilou; q.sim.player.x = 8; q.sim.player.z = -50; q.look.yaw = -Math.PI / 2; });
  await page.keyboard.down('w'); await page.waitForTimeout(1500); await page.keyboard.up('w');
  check('顶着铺面墙走不进去', (await snap(page)).x < 9, 'x=' + (await snap(page)).x);
  await page.context().close();

  // ---- 准星、雾柱、目标标记（2026-12-15 代试玩修理单；每条都在改之前的线上版本上红过）----
  page = await open('?seed=7&q=high', { width: 1440, height: 810 });
  await page.click('[data-act="start"]'); await page.waitForFunction(() => window.__PLAYTEST__.snapshot().mode === 'play', null, { polling: 50, timeout: 5000 }); await page.waitForTimeout(500);
  const marksOk = p => p.evaluate(() => { const R = e => e.getBoundingClientRect(), o = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top); const ms = [...document.querySelectorAll('.mark')].filter(m => !m.hidden).map(R), c = R(document.querySelector('.cross')); return { n: ms.length, cross: ms.some(m => o(m, c)), pair: ms.some((a, i) => ms.some((b, j) => i < j && o(a, b))) }; });
  let mk = await marksOk(page);
  check('开局三个目标标记不压准星、不互相压', mk.n === 3 && !mk.cross && !mk.pair, JSON.stringify(mk));
  // 清场后在正前方摆一只：type 种类，dist 米，deg 偏离准星的角度。
  // spawnAt 给的位置带 0.6 米随机偏移，所以摆完要把 e.x、e.z 写死，否则虫不在要测的地方（首版测试和 12-15 这轮各踩过一次）。
  const place = (type, dist, deg) => page.evaluate(([type, dist, deg]) => { const q = window.__qilou, s = q.sim, C = q.core; s.spawnT = 1e9; s.waveLeft = 0; for (const e of s.enemies) { e.dead = true; e.deadT = 99; } s.drops.length = 0; Object.assign(s.player, { x: 0, z: -50, hp: 100, tank: 100, cans: 3 }); const a = deg * Math.PI / 180, e = C.spawnAt(s, type, 0, 0); e.x = Math.sin(a) * dist; e.z = -50 + Math.cos(a) * dist; e.state = type === 'charger' ? 'chase' : 'stun'; e.t = -99; if (type === 'charger') e.yaw = Math.atan2(e.x, 50 + e.z); q.look.yaw = Math.PI; q.look.pitch = Math.atan2((type === 'charger' ? 0.7 : 0.35) - C.P.eye, dist); }, [type, dist, deg]);
  const cross = () => page.evaluate(() => { const c = document.querySelector('.cross'), m = getComputedStyle(c, '::after').transform, p = window.__qilou.sim.player, e = window.__qilou.sim.enemies.find(e => !e.dead); return { cls: c.className, tip: c.textContent, scale: m === 'none' ? 1 : +m.slice(7).split(',')[0], aimOn: p.aimOn, aim: window.__qilou.info().sprayAim, bug: e && { x: e.x, z: e.z } }; });
  // 截图里一块区域的亮度：mean 是平均亮度，sd 是起伏（一团白雾糊住时起伏很小，看得见虫的轮廓时起伏大）
  const lum = async box => { const buf = await page.screenshot({ clip: box }); return page.evaluate(async b64 => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let sum = 0, sq = 0; for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; sum += l; sq += l * l; } const N = d.length / 4, m = sum / N; return { mean: m, sd: Math.sqrt(sq / N - m * m) }; }, buf.toString('base64')); };
  await place('runner', 10, 0); await page.waitForTimeout(900);
  let c0 = await cross();
  check('对准了没按喷：准星变黄并且放大', /\bon\b/.test(c0.cls) && c0.scale >= 1.15 && c0.tip === '', JSON.stringify({ cls: c0.cls, scale: c0.scale }));
  // 虫在屏幕正中，按镜头视角 72 度换算它占的框；量之前把读数层藏起来，免得把准星算成雾
  const F = 405 / Math.tan(36 * Math.PI / 180), hw = Math.round(F * 0.7 / 10), hh = Math.round(F * 0.32 / 10), box = { x: 720 - hw, y: 405 - hh, width: hw * 2, height: hh * 2 }, wide = { x: 720 - hw * 3, y: 405 - hh * 3, width: hw * 6, height: hh * 6 };
  await page.evaluate(() => { document.getElementById('hud').style.visibility = 'hidden'; });
  const idleBox = await lum(box), idleWide = await lum(wide);
  await page.keyboard.down('j'); await page.waitForTimeout(700);
  const fireBox = await lum(box), fireWide = await lum(wide);
  await page.screenshot({ path: path.join(out, 'spray-10m.png') });
  await page.keyboard.up('j'); await page.evaluate(() => { document.getElementById('hud').style.visibility = ''; });
  check('样本有效：没喷的时候虫所在的框是暗的、看得出轮廓', idleBox.mean < 130 && idleBox.sd > 18, `亮度 ${idleBox.mean.toFixed(0)} 起伏 ${idleBox.sd.toFixed(1)}`);
  check('10 米正对着喷：雾不把虫糊成一团白（框里亮度起伏 18 以上；12-15 改之前是 4 到 8，改之后 26 到 48）', fireBox.sd >= 18, `亮度 ${fireBox.mean.toFixed(0)} 起伏 ${fireBox.sd.toFixed(1)}`);
  check('喷的时候看得见雾（虫周围一圈平均亮度升 10 以上）', fireWide.mean - idleWide.mean > 10, `${idleWide.mean.toFixed(1)} → ${fireWide.mean.toFixed(1)}`);
  await page.waitForTimeout(700); await place('runner', 10, 5); await page.waitForTimeout(100);
  await page.keyboard.down('j'); await page.waitForTimeout(150); c0 = await cross(); await page.keyboard.up('j');
  check('偏 5 度喷中时雾柱朝那只虫去，不是朝准星正前方', c0.aimOn && c0.aim && c0.bug && Math.hypot(c0.aim.x - c0.bug.x, c0.aim.z - c0.bug.z) < 0.3 && Math.abs(c0.bug.x) > 0.5, JSON.stringify({ aim: c0.aim, bug: c0.bug }));
  await page.waitForTimeout(700); await place('runner', 15.5, 0); await page.waitForTimeout(300); c0 = await cross();
  check('15 米对准了：准星不变黄，下面写「够不着」', /\bfar\b/.test(c0.cls) && !/\bon\b/.test(c0.cls) && c0.tip === '够不着', JSON.stringify({ cls: c0.cls, tip: c0.tip }));
  await page.screenshot({ path: path.join(out, 'cross-far.png'), clip: { x: 520, y: 305, width: 400, height: 200 } });
  await place('charger', 8, 0); await page.waitForTimeout(300); c0 = await cross();
  check('带壳的正对着：准星换成钢蓝色，写「正面喷不动」', /\barmor\b/.test(c0.cls) && !/\bon\b/.test(c0.cls) && c0.tip === '正面喷不动', JSON.stringify({ cls: c0.cls, tip: c0.tip }));
  await page.screenshot({ path: path.join(out, 'cross-armor.png'), clip: { x: 520, y: 305, width: 400, height: 200 } });
  check('这一段零报错', page.errs.length === 0, page.errs.slice(0, 3).join(' | '));
  await page.context().close();

  // ---- 固定机位：请求的状态必须真的进到了 ----
  for (const v of ['signs', 'nest', 'bite', 'flyer', 'charger', 'stun', 'alley', 'pier', 'ferry', 'won']) {
    page = await open('?view=' + v, { width: 1440, height: 810 });
    await page.waitForTimeout(1200);
    const i = await page.evaluate(() => window.__qilou.info());
    check(`机位 ${v} 进到了`, i.view && i.view.entered === v, JSON.stringify(i.view));
    check(`机位 ${v} 零报错、绘制 ${i.calls} 次`, i.errors.length === 0 && page.errs.length === 0 && i.calls < 400, i.errors.concat(page.errs).slice(0, 2).join(' | '));
    const shot = await page.screenshot({ path: path.join(out, `view-${v}.png`) });
    check(`机位 ${v} 画面不是空的`, shot.length > 120000, shot.length + ' 字节');
    if (v === 'nest') console.log('帧率', i.fps, '绘制', i.calls, '三角面', i.tris);
    await page.context().close();
  }

  // ---- 整局：精准档自动驾驶在页面里打通，结算页能再来 ----
  page = await open('?auto=precise&seed=3&q=low', { width: 1280, height: 720 });
  let s = await snap(page), guard = 0;
  while (s.mode === 'play' && guard++ < 200) { await page.evaluate(() => window.__PLAYTEST__.step(3000)); s = await snap(page); }
  check('页面里整局打通', s.state === 'won' && s.sealed === 3, JSON.stringify(s));
  await page.waitForTimeout(900);
  check('结算页出来了', await page.evaluate(() => document.getElementById('menu').dataset.s === 'won' && document.querySelector('[data-f="w-rate"]').textContent.length > 1));
  await page.screenshot({ path: path.join(out, 'won.png') });
  await page.evaluate(() => window.__qilou.setAuto(null));
  await page.click('.s-won [data-act="restart"]'); await page.waitForTimeout(300);
  s = await snap(page);
  check('再玩一次：状态全部归零', s.mode === 'play' && s.sealed === 0 && s.kills === 0 && s.hp === 100 && s.t < 1, JSON.stringify(s));
  check('整局零报错', page.errs.length === 0, page.errs.slice(0, 3).join(' | '));
  await page.context().close();

  // ---- 手机：几种带浏览器栏的视口，标题页按钮点得到；触屏走、看、喷 ----
  for (const [w, h] of [[390, 664], [412, 700], [360, 600], [844, 390], [700, 340], [1200, 616]]) {
    page = await open('', { width: w, height: h }, w < 900);
    const r = await page.evaluate(() => [...document.querySelectorAll('.s-title .btn')].map(b => { const q = b.getBoundingClientRect(), e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return { t: b.textContent, in: q.top >= 0 && q.bottom <= innerHeight && q.left >= 0 && q.right <= innerWidth, hit: b.contains(e), h: q.height }; }));
    check(`${w}×${h} 标题页三个按钮都在屏内、点得到、高度够`, r.length === 3 && r.every(x => x.in && x.hit && x.h >= 44), JSON.stringify(r.filter(x => !(x.in && x.hit))));
    const ov = await page.evaluate(() => { const h1 = document.querySelector('h1').getBoundingClientRect(); return h1.right <= innerWidth + 1 && document.querySelector('.s-title').scrollWidth <= innerWidth + 1; });
    check(`${w}×${h} 标题不出屏`, ov);
    if (w === 390 || w === 844) {
      await page.screenshot({ path: path.join(out, `phone-title-${w}.png`) });
      await page.tap('[data-act="start"]'); await page.waitForTimeout(400);
      const m0 = await snap(page);
      mk = await marksOk(page);
      check(`${w}×${h} 开局目标标记不压准星、不互相压`, mk.n === 3 && !mk.cross && !mk.pair, JSON.stringify(mk));
      const cdp = await page.context().newCDPSession(page), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
      const lx = w * 0.2, ly = h * 0.6;
      await T('touchStart', [{ x: lx, y: ly, id: 1 }]); await T('touchMove', [{ x: lx, y: ly - 60, id: 1 }]); await page.waitForTimeout(1500);
      const m1 = await snap(page);
      check(`${w}×${h} 左半屏往上推是往前走`, m1.z > m0.z + 3, `z ${m0.z} → ${m1.z}`);
      await T('touchMove', [{ x: lx, y: ly - 60, id: 1 }, { x: w * 0.7, y: h * 0.4, id: 2 }]).catch(() => {});
      await T('touchStart', [{ x: lx, y: ly - 60, id: 1 }, { x: w * 0.7, y: h * 0.4, id: 2 }]); await T('touchMove', [{ x: lx, y: ly - 60, id: 1 }, { x: w * 0.7 + 70, y: h * 0.4, id: 2 }]); await page.waitForTimeout(200);
      const m2 = await snap(page);
      check(`${w}×${h} 右半屏拖动是转头`, Math.abs(m2.yaw - m1.yaw) > 0.15, (m2.yaw - m1.yaw).toFixed(2));
      await T('touchEnd', []); await page.waitForTimeout(300);
      const m3 = await snap(page); await page.waitForTimeout(400); const m4 = await snap(page);
      check(`${w}×${h} 松手后停下`, Math.abs(m4.z - m3.z) < 0.6 && Math.abs(m4.x - m3.x) < 0.6, `${(m4.z - m3.z).toFixed(2)}`);
      const fb = await page.evaluate(() => { const q = document.getElementById('b-fire').getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2, in: q.bottom <= innerHeight && q.right <= innerWidth && q.width >= 44 }; });
      check(`${w}×${h}「喷」按钮在屏内`, fb.in);
      await T('touchStart', [{ x: fb.x, y: fb.y, id: 3 }]); await page.waitForTimeout(250);
      check(`${w}×${h} 按住「喷」在喷`, (await snap(page)).firing);
      await page.screenshot({ path: path.join(out, `phone-play-${w}.png`) });
      await T('touchEnd', []); await page.waitForTimeout(150);
      check(`${w}×${h} 松开「喷」就停`, !(await snap(page)).firing);
      const hud = await page.evaluate(() => { const R = s => document.querySelector(s).getBoundingClientRect(), o = (a, b) => !(a.right < b.left || b.right < a.left || a.bottom < b.top || b.bottom < a.top); const btns = ['#b-fire', '#b-slap', '#b-jump', '#b-reload', '#b-pause'].map(R); return { over: [R('.ammo'), R('.hp'), R('.obj')].some(a => btns.some(b => o(a, b))), pair: btns.some((a, i) => btns.some((b, j) => i < j && o(a, b))) }; });
      check(`${w}×${h} 按钮之间、按钮与读数之间不重叠`, !hud.over && !hud.pair, JSON.stringify(hud));
      check(`${w}×${h} 零报错`, page.errs.length === 0, page.errs.slice(0, 2).join(' | '));
    }
    await page.context().close();
  }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ base, at: new Date().toISOString(), info, results }, null, 1));
  console.log(`\n${results.length - fail} / ${results.length} 通过`);
  await browser.close(); process.exit(fail ? 1 : 0);
})();
