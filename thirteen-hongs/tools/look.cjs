// 画面质感对照：固定八个机位、固定时刻，各拍一张竖屏图，改前改后用同一份机位并排看（手动跑，不进 CI）。
//   node tools/serve.cjs . 8947
//   NODE_PATH="$(npm root -g)" node tools/look.cjs <输出目录> [--base http://127.0.0.1:8947/dist/index.html] [--only 名字,…] [--size 540x960] [--phone]
// 产物：<输出目录>/<名字>.png 与 report.json（帧率、绘制次数、页面报错）。并排图用 tools/look-sheet.sh。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const out = args[0]; if (!out || out.startsWith('--')) { console.error('usage: look.cjs <输出目录>'); process.exit(2); }
const base = flag('base', 'http://127.0.0.1:8947/dist/index.html'), only = flag('only', ''), [W, H] = flag('size', '540x960').split('x').map(Number);
// 机位：p 相机位置、l 注视点、fov 视场；tod 天色；t 先把模拟推进到的秒数
const CAMS = [
  { name: 'aerial', t: 60, p: [64, 40, 150], l: [24, 6, -26], fov: 44 },
  { name: 'plaza', t: 60, p: [27.5, 1.62, -20], l: [38, 5.2, -62], fov: 62 },
  { name: 'facade', t: 60, p: [70, 1.62, -30], l: [58, 7.5, -62], fov: 58 },
  { name: 'quay', t: 150, p: [34.9, 2.0, 8.2], l: [41.5, 0.95, 15.4], fov: 40 },
  { name: 'lane', t: 60, lane: true, fov: 64 },
  { name: 'dusk', t: 60, tod: 'dusk', p: [-38, 3.6, 24], l: [-22, 6, -55], fov: 47 },
  { name: 'night', t: 60, tod: 'night', p: [-62, 9, 52], l: [-30, 7, -50], fov: 47 },
  { name: 'nightlane', t: 60, tod: 'night', lane: true, fov: 64 },
].filter(c => !only || only.split(',').includes(c.name));
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU'] });
  const phone = args.includes('--phone');   // 手机档：触屏、人少、没有倒影和接触暗角
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone });
  const report = [];
  for (const c of CAMS) {
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`${base}?capture&mute&t=${c.t}${c.tod ? '&tod=' + c.tod : ''}`);
    await page.waitForFunction(() => window.__hong && window.__hong.ready, null, { polling: 100, timeout: 30000 });
    await page.evaluate(c => { const H = window.__hong, x = H.C.LANES[0].cx; H.free(c.lane ? { p: [x, 1.62, -78], l: [x + 1.4, 1.9, -87], fov: c.fov } : { p: c.p, l: c.l, fov: c.fov }); }, c);
    await page.waitForTimeout(2200);
    const snap = await page.evaluate(() => window.__PLAYTEST__.snapshot());
    await page.screenshot({ path: path.join(out, c.name + '.png') });
    report.push({ name: c.name, fps: snap.fps, calls: snap.calls, tris: snap.tris, tod: snap.tod, errors });
    console.log(c.name, snap.tod, snap.fps + 'fps', snap.calls + ' calls', errors.length ? 'ERR ' + errors[0] : '');
    await page.close();
  }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
  await browser.close();
})();
