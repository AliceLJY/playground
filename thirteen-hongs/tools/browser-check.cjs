// 真实输入检查：正常入口进、键盘与触屏各走一段、名场面 ×4 实时走完一遍。
// 用法：NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <基准地址> <输出目录>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const results = []; let fail = 0;
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); if (!ok) fail++; console.log(ok ? 'PASS' : 'FAIL', name, detail); };
(async () => {
  const base = process.argv[2], out = process.argv[3]; fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU'] });
  const ready = p => p.waitForFunction(() => window.__hong && window.__hong.ready, null, { polling: 100, timeout: 30000 });
  const snap = p => p.evaluate(() => window.__PLAYTEST__.snapshot());

  // ---- 桌面：正常入口 → 走进去 → 按住 W → 拖动转头 → 开局录 6 帧 ----
  let ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(base + '?mute'); await ready(page);
  console.log('后端', await page.evaluate(() => window.__hong.backend));
  const white = await page.evaluate(() => window.__hong.uncoloured());
  check('人物没有漏上色的部件（都不是默认的纯白）', white.length === 0, white.join(',') || '全部上了色');
  check('桌面 GPU 不是软渲染', !/SwiftShader/i.test(await page.evaluate(() => window.__hong.gpu())), await page.evaluate(() => window.__hong.gpu()));
  // 脸和衣服是画出来的图集：真的画了东西（不是一张白纸），八张脸八种衣型都有人用
  const skins = await page.evaluate(() => { const P = window.__hong.people, ink = cv => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0, tot = 0; for (let i = 0; i < d.length; i += 4 * 37) { tot++; if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) n++; } return n / tot; }; return { ...P.variety(), faceInk: ink(P.atlases.faces.canvas), clothInk: ink(P.atlases.cloth.canvas) }; });
  check('脸图集和衣服图集都画了东西', skins.faceInk > 0.15 && skins.faceInk < 0.9 && skins.clothInk > 0.05 && skins.clothInk < 0.95, `脸 ${(skins.faceInk * 100).toFixed(0)}% 衣 ${(skins.clothInk * 100).toFixed(0)}% 非白 · 图集 ${skins.atlas.join('×')}`);
  check('八张脸、八种衣型都有人用', skins.faces === 8 && skins.cloth === 8, `${skins.faces} 张脸 ${skins.cloth} 种衣型`);
  check('俯瞰时细的那档头一个不画', skins.near === 0, String(skins.near));
  await page.screenshot({ path: path.join(out, 'desk-intro.png') });
  await page.click('#goWalk'); await page.waitForTimeout(400);
  const a = await snap(page);
  check('点「走进去」进入步行', a.mode === 'walk');
  check('电脑步行时不显示触屏摇杆圈', await page.evaluate(() => { const e = document.querySelector('#joyHint'); return !e || getComputedStyle(e).display === 'none'; }));
  const nearWalk = await page.evaluate(() => window.__hong.variety().near);
  check('步行时身边的人换成细的头', nearWalk > 0 && nearWalk < 400, String(nearWalk));
  const tw = Date.now(); await page.keyboard.down('w');
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(out, `desk-open-${i}.png`) }); }
  await page.keyboard.up('w'); const secs = (Date.now() - tw) / 1000;
  const b = await snap(page), moved = Math.hypot(b.walk.x - a.walk.x, b.walk.z - a.walk.z);
  check('按住 W 的步速在 2.0–2.8 米每秒', moved / secs > 2.0 && moved / secs < 2.8, `${moved.toFixed(2)} m / ${secs.toFixed(2)} s`);
  const yaw0 = await page.evaluate(() => window.__hong.S.walk.yaw);
  await page.mouse.move(700, 400); await page.mouse.down(); await page.mouse.move(900, 420, { steps: 8 }); await page.mouse.up();
  const yaw1 = await page.evaluate(() => window.__hong.S.walk.yaw);
  check('拖动鼠标转头', Math.abs(yaw1 - yaw0) > 0.5, (yaw1 - yaw0).toFixed(2) + ' rad');
  // 顶着墙走不穿进商馆
  await page.evaluate(() => { const S = window.__hong.S; S.walk.x = 0; S.walk.z = -58; S.walk.yaw = 0; });
  await page.keyboard.down('w'); await page.waitForTimeout(2500); await page.keyboard.up('w');
  const c = await snap(page);
  check('顶着帝国馆立面走不进墙', c.walk.z > -62, 'z=' + c.walk.z);
  // 冲向江里走不下水
  await page.evaluate(() => { const S = window.__hong.S; S.walk.x = 60; S.walk.z = -6; S.walk.yaw = Math.PI; });
  await page.keyboard.down('w'); await page.waitForTimeout(3500); await page.keyboard.up('w');
  const d = await snap(page);
  check('朝江走停在岸边', d.walk.z <= 0 && d.walk.z > -1.5, 'z=' + d.walk.z);
  for (const k of ['tea', 'porter', 'merchant', 'hawker', 'sedan', 'official', 'monk', 'sampan', 'junk']) { await page.click(`[data-follow=${k}]`); await page.waitForTimeout(300); const s = await snap(page); check('点跟随 ' + k, s.mode === 'follow' && s.follow === k); }
  await page.click('#tod'); await page.waitForTimeout(300); const td1 = (await snap(page)).tod; await page.click('#tod'); const td2 = (await snap(page)).tod; await page.waitForTimeout(2500); await page.screenshot({ path: path.join(out, 'desk-night.png') }); await page.click('#tod');
  check('天色按钮依次切到黄昏、入夜、再回午后', td1 === 'dusk' && td2 === 'night' && (await snap(page)).tod === 'day', td1 + '>' + td2);
  await page.click('[data-mode=top]'); await page.waitForTimeout(1500);
  const top = await snap(page);
  check('桌面俯瞰帧率 ≥ 30', top.fps >= 30, top.fps + ' fps / ' + top.calls + ' 次绘制 / ' + top.tris + ' 三角面');
  check('绘制次数 ≤ 300', top.calls <= 300, String(top.calls));
  const where = await (await page.click('[data-follow=official]'), await page.waitForTimeout(700), page.textContent('#where'));
  check('跟随时顶上显示这个人在做什么', /官员/.test(where) && where.length > 6, where);
  await page.click('[data-mode=top]');

  // ---- 名场面：×4 实时走完一整遍，每个阶段拍一张 ----
  await page.click('#speed'); await page.click('#event');
  const seen = []; const t0 = Date.now();
  while (Date.now() - t0 < 110000) {
    const s = await snap(page);
    if (seen[seen.length - 1] !== s.stage) { seen.push(s.stage); await page.waitForTimeout(s.stage === 'load' ? 9000 : 1500); await page.click('#event'); await page.waitForTimeout(600); await page.screenshot({ path: path.join(out, `event-${seen.length}-${s.stage}.png`) }); }
    if (s.cycles >= 1 && s.stage === 'arrive') break;
    await page.waitForTimeout(250);
  }
  const fin = await snap(page);
  check('名场面六个阶段依次发生', ['arrive', 'inspect', 'load', 'hoist', 'depart', 'wait'].every(x => seen.includes(x)), seen.join('>'));
  check('名场面走完一整遍并开始下一遍', fin.cycles >= 1, 'cycles=' + fin.cycles + '，用时 ' + ((Date.now() - t0) / 1000).toFixed(0) + ' 秒（×4）');

  // ---- 光与后期：后期确实在跑；固定机位读画面的亮度，午后不过曝不发灰，入夜的巷子灯亮着、但灯和地面没有烧成一片白 ----
  // 入夜那条拿 2026-12-11 真出过的一版校准过：灯的点光 26、曝光 1.9、地上光圈 0.55 那一版，入夜巷子里烧成亮黄的像素占 23.6%、平均亮度 105；现在是 0.14%、63
  const backendName = await page.evaluate(() => window.__hong.backend), webgl = backendName === 'WebGL';
  const q0 = await snap(page);
  check('桌面走后期' + (webgl ? '：接触暗角和泛光都开着' : '（WebGPU 版没有接触暗角和泛光）'), q0.post && (webgl ? q0.ao && q0.bloom : !q0.ao && !q0.bloom), JSON.stringify({ post: q0.post, ao: q0.ao, bloom: q0.bloom }));
  const lum = () => page.evaluate(() => { window.__PLAYTEST__.step(16); const src = document.getElementById('scene'), c = document.createElement('canvas'); c.width = 240; c.height = Math.round(240 * src.height / src.width); const g = c.getContext('2d'); g.drawImage(src, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data, n = d.length / 4; let sum = 0, hot = 0, warm = 0, glare = 0; for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; sum += l; if (d[i] > 238 && d[i + 1] > 225 && d[i + 2] > 185) hot++; if (d[i] > 235 && d[i + 1] > 185) glare++; if (d[i] > 150 && d[i] > d[i + 2] * 1.6) warm++; } return { mean: sum / n, hot: hot / n, warm: warm / n, glare: glare / n }; });
  const view = async (query, cam) => { await page.goto(base + '?mute&capture&t=60' + query); await ready(page); if (cam) await page.evaluate(c => { const x = window.__hong.C.LANES[0].cx; window.__hong.free({ p: [x, 1.62, -78], l: [x + 1.4, 1.9, -87], fov: 64 }); }, cam); await page.evaluate(() => window.__PLAYTEST__.step(1500)); return lum(); };
  if (webgl) {
    const day = await view('&view=top'), night = await view('&tod=night', 'lane');
    check('午后俯瞰：画面亮度适中，没有大片过曝', day.mean > 95 && day.mean < 205 && day.hot < 0.04, `平均亮度 ${day.mean.toFixed(0)}，近白 ${(day.hot * 100).toFixed(1)}%`);
    check('入夜巷子：整体是暗的，灯照到的暖色看得见，灯和地面没有烧成一片亮黄', night.mean > 14 && night.mean < 90 && night.warm > 0.03 && night.glare < 0.05, `平均亮度 ${night.mean.toFixed(0)}，暖色 ${(night.warm * 100).toFixed(1)}%，烧成亮黄 ${(night.glare * 100).toFixed(2)}%`);
  }
  check('桌面全程无页面报错', errs.length === 0, errs[0] || '');
  await ctx.close();

  // ---- 手机 390×664：开场按钮在可视区、摇杆走动、拖动转头 ----
  ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); page = await ctx.newPage(); const errs2 = [];
  page.on('pageerror', e => errs2.push(String(e)));
  await page.goto(base + '?mute'); await ready(page);
  await page.screenshot({ path: path.join(out, 'phone-intro.png') });
  for (const id of ['goTop', 'goWalk']) { const r = await page.locator('#' + id).boundingBox(); check(`手机开场按钮 ${id} 完整在可视区且够大`, r && r.x >= 0 && r.y >= 0 && r.x + r.width <= 390 && r.y + r.height <= 664 && r.height >= 44, JSON.stringify(r)); }
  await page.tap('#goWalk'); await page.waitForTimeout(400);
  const m0 = await snap(page); check('手机点「走进去」进入步行', m0.mode === 'walk');
  // 摇杆位置提示：步行时常驻在左下，文字提示条消失后还在；按住时让位给真摇杆，用过以后留一个淡圈
  const ring = () => page.evaluate(() => { const e = document.querySelector('#joyHint'); if (!e) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e), box = q => { const el = document.querySelector(q); if (!el || getComputedStyle(el).display === 'none') return null; const b = el.getBoundingClientRect(); return b.width ? b : null; };
    const hit = b => b && r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom;
    return { shown: cs.display !== 'none' && r.width > 0, opacity: +cs.opacity, textShown: cs.color !== 'rgba(0, 0, 0, 0)', text: e.textContent, cx: (r.left + r.right) / 2 / innerWidth, cy: (r.top + r.bottom) / 2 / innerHeight, left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, clash: ['#bar', '#hint', '#where', '#stats'].filter(q => hit(box(q))) }; });
  const r0 = await ring(); await page.screenshot({ path: path.join(out, 'phone-walk-ring.png') });
  check('手机步行：左下有摇杆位置圈，写着怎么用', r0 && r0.shown && r0.opacity >= 0.8 && r0.textShown && /走/.test(r0.text) && r0.w >= 88, JSON.stringify(r0));
  check('摇杆位置圈落在摇杆起效的区域里（左 45%、上方 35% 以下）', r0 && r0.cx < 0.45 && r0.cy > 0.35 && r0.left >= 0 && r0.bottom <= 664, JSON.stringify(r0));
  check('摇杆位置圈不压底栏、提示条和地名条', r0 && r0.clash.length === 0, r0 ? r0.clash.join(' ') : '');
  await page.waitForTimeout(6000); const r1 = await ring(); await page.screenshot({ path: path.join(out, 'phone-walk-ring-6s.png') });
  check('文字提示条消失后（6 秒）摇杆位置圈还在', r1 && r1.shown && r1.opacity >= 0.8 && await page.evaluate(() => getComputedStyle(document.querySelector('#hint')).opacity === '0'), JSON.stringify(r1));
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  await touch('touchStart', [[90, 480, 1]]); for (let i = 1; i <= 6; i++) await touch('touchMove', [[90, 480 - i * 9, 1]]);
  await page.waitForTimeout(1500); await page.screenshot({ path: path.join(out, 'phone-joystick.png') });
  { const r = await ring(), j = await page.evaluate(() => getComputedStyle(document.querySelector('#joy')).display); check('按住摇杆时位置圈让位给真摇杆', r && j === 'block' && r.opacity <= 0.05, JSON.stringify({ joy: j, opacity: r && r.opacity })); }
  // 摇杆按住的同时另一根手指拖动转头
  const y0 = await page.evaluate(() => window.__hong.S.walk.yaw);
  await touch('touchStart', [[90, 426, 1], [300, 300, 2]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[90, 426, 1], [300 - i * 12, 300, 2]]);
  await page.waitForTimeout(800); await touch('touchEnd', []);
  const m1 = await snap(page), mv = Math.hypot(m1.walk.x - m0.walk.x, m1.walk.z - m0.walk.z), y1 = await page.evaluate(() => window.__hong.S.walk.yaw);
  check('手机摇杆走出 3 米以上', mv > 3, mv.toFixed(2) + ' m');
  check('手机边走边拖动转头', Math.abs(y1 - y0) > 0.3, (y1 - y0).toFixed(2) + ' rad');
  await page.waitForTimeout(500); const m2 = await snap(page), m3 = (await page.waitForTimeout(600), await snap(page));
  { const r = await ring(); check('用过摇杆后留一个淡圈标位置（不再写字）', r && r.shown && r.opacity >= 0.3 && r.opacity <= 0.6 && !r.textShown, JSON.stringify(r && { opacity: r.opacity, textShown: r.textShown })); await page.screenshot({ path: path.join(out, 'phone-walk-ring-used.png') }); }
  check('松手后停下（不粘键）', Math.hypot(m3.walk.x - m2.walk.x, m3.walk.z - m2.walk.z) < 0.05);
  for (const sel of ['[data-mode=top]', '[data-mode=walk]', '#tod', '#event', '#speed', '#mute', '#infoBtn']) { const r = await page.locator(sel).boundingBox(); check('手机按钮在可视区 ' + sel, r && r.y + r.height <= 664 && r.x >= 0 && r.x + r.width <= 390 && r.height >= 38, JSON.stringify(r)); }
  const txt = await page.evaluate(() => { const b = document.querySelector('#event'), s = b.querySelector('span'); s.textContent = '名场面｜挑夫落货 15/15'; return { over: s.getBoundingClientRect().right > b.getBoundingClientRect().right - 4, t: s.textContent }; });
  check('手机名场面条文字不被截断', !txt.over, txt.t);
  await page.tap('[data-mode=top]'); await page.waitForTimeout(1500); await page.screenshot({ path: path.join(out, 'phone-top.png') });
  check('回到俯瞰后摇杆位置圈收起', !(await ring()).shown);
  const pt = await snap(page); check('手机视口俯瞰帧率 ≥ 30', pt.fps >= 30, pt.fps + ' fps');
  check('手机全程无页面报错', errs2.length === 0, errs2[0] || '');
  await ctx.close(); await browser.close();
  fs.writeFileSync(path.join(out, 'check.json'), JSON.stringify(results, null, 1));
  console.log(fail ? `\n${fail} 项未过` : `\n全部 ${results.length} 项通过`); process.exit(fail ? 1 : 0);
})();
