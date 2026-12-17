// 真触点把十笼的花样逐个走一遍并拍图。用法：NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <页面地址> <输出目录>
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), URL0 = process.argv[2], out = process.argv[3]; fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, hasTouch: true }), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(URL0 + '?seed=7&mute'); await p.waitForFunction(() => window.__PLAYTEST__ && window.__PLAYTEST__.ready, null, { polling: 100, timeout: 15000 }); await p.click('#card button'); await p.evaluate(() => __PLAYTEST__.manual(true));
  const S = () => p.evaluate(() => __PLAYTEST__.snapshot()), step = (ms) => p.evaluate((m) => __PLAYTEST__.step(m), ms), shot = (n) => p.screenshot({ path: path.join(out, n + '.png') }), jump = async (n) => { await p.evaluate((k) => __PLAYTEST__.jump(k), n); await step(700); }, res = {};
  const at = async (k) => { const s = await S(), i = s.buns.findIndex((x) => x.kind === k && !x.gone && !x.popped); return [i, s.buns[i]]; };
  const hold = async (k, ms) => { const [, o] = await at(k); await p.mouse.move(o.x, o.y); await p.mouse.down(); await step(ms); };
  const G = (f) => p.evaluate(f);
  await jump(4); await hold('soup', 520); await shot('01-灌汤包'); await p.mouse.up(); await step(100); await hold('lava', 520); await shot('02-同笼流沙'); await p.mouse.up();
  await jump(5); await hold('charsiu', 500); await p.mouse.up(); await step(300); await p.click('#pick'); await step(300); await shot('03-点单上了叉烧'); res.点单 = await G(() => __PLAYTEST__.game().need);
  await jump(6); await hold('mantou' in {} ? 'mantou' : 'soup', 100); await p.mouse.up(); let n = 0; while (n++ < 60 && !(await G(() => !!__PLAYTEST__.game().thief))) await step(100); await step(1050); await shot('04-三花伸爪');
  { const c = await G(() => ({ x: __PLAYTEST__.cat.x, y: __PLAYTEST__.cat.y })); await p.mouse.click(c.x, c.y - 60); await step(90); await shot('05-拍三花'); res.拍走 = await G(() => ({ thief: __PLAYTEST__.game().thief, shoo: __PLAYTEST__.game().shooCount })); }
  n = 0; while (n++ < 120 && (await G(() => __PLAYTEST__.game().stolenCount)) < 1) await step(50); await step(160); await shot('06-三花得手'); res.偷走 = await G(() => __PLAYTEST__.game().stolenCount); await step(900); const s6 = await S(); res.偷后 = { hearts: s6.hearts, phase: s6.phase };
  await jump(7); await hold('lava', 100); await p.mouse.up(); await shot('07-转台0秒'); await step(3000); await shot('08-转台3秒');
  await jump(8); await hold('naihuang', 60); await p.mouse.up(); await step(2700); await shot('09-快颠了'); await step(350); await shot('10-正在颠'); res.颠 = await G(() => __PLAYTEST__.game().bump());
  await jump(9); await hold('lava', 560); await shot('11-厚皮流沙'); await p.mouse.up(); await step(190); await shot('12-厚皮流沙在晃');
  await jump(5); { const [, o] = await at('charsiu'); await p.mouse.move(o.x, o.y); await p.mouse.down(); let k = 0; while (k++ < 400 && !(await S()).bursts) await step(20); await step(330); await shot('13-叉烧戳爆'); await p.mouse.up(); }
  await step(2600); await jump(10); await step(200); await shot('14-压轴');
  await G(() => { const g = __PLAYTEST__.game(); g.hearts = 1; g.left = 0.05; }); await hold('soup', 60); await p.mouse.up(); await step(400); await step(2300); await shot('15-续关卡片'); const bt = await p.$$eval('#card button', (a) => a.map((x) => x.textContent)); res.卡片 = bt.join(' '); await p.click('#card button'); await step(300); const s = await S(); res.续关 = { level: s.level, hearts: s.hearts, phase: s.phase };
  // 玩到一半换笼：暂停时表不走，点第 7 笼直接进，重新打开页面还记得过了哪几笼
  await hold('soup', 80); await p.mouse.up(); await p.click('#hearts'); const l0 = (await S()).left; await step(1500); res.暂停不走表 = l0 === (await S()).left; await shot('16-换一笼'); await p.click('#card .grid button:nth-child(7)'); await step(400); { const q = await S(); res.换到 = { level: q.level, hearts: q.hearts, phase: q.phase }; }
  for (const w of ['lava', 'lava']) { await hold(w, 120); await p.mouse.up(); await step(200); await p.click('#pick'); await step(1500); } await step(2500); { const q = await S(); res.过关后 = { level: q.level, phase: q.phase }; }
  await p.reload(); await p.waitForFunction(() => window.__PLAYTEST__ && window.__PLAYTEST__.ready, null, { polling: 100 }); await p.waitForTimeout(300); res.记得过了 = await p.$$eval('#card .grid .done', (a) => a.map((x) => x.textContent)); await shot('17-开场选笼'); await p.setViewportSize({ width: 360, height: 560 }); await p.waitForTimeout(300); await shot('18-小屏选笼'); res.小屏按钮全在 = await p.$$eval('#card button', (a) => a.every((x) => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }));
  console.log(JSON.stringify({ errs, ...res }, null, 1)); await b.close();
  const bad = [errs.length && '页面报错', !res.暂停不走表 && '暂停还在走表', res.换到.level !== 7 && '换笼没换到', res.过关后.level !== 8 && '过关没进下一笼', !res.小屏按钮全在 && '小屏有按钮出界', res.拍走.shoo !== 1 && '三花没拍走', res.偷走 < 1 && '三花没得手', res.续关.level !== 10 && '没从倒下那笼接着来', !res.记得过了.length && '没记住过关'].filter(Boolean); if (bad.length) { console.error('没过：' + bad.join('、')); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
