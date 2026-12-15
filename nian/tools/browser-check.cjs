// NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <url of nian/> <out-dir> [parts]
// parts (optional, comma separated): runs, interrupt, late, short, turn, edge, frames, home. Leave it out to run everything.
// Real Chromium, real input. In four viewports (two portrait phones, a phone held sideways, a desktop with a mouse) the three
// levels are played from 「点一下开始」 to the result page and 「再来」: taps for level 1, flicks and drags sent as touch sequences
// (CDP Input.dispatchTouchEvent) on the phones and as mouse moves on the desktop. Along the way: sound only after the first tap,
// taps land on the beat, the torch follows the finger, the score line is not under the tip bar, the closing gong is not cut off,
// 「再来」 is big enough and on screen, a second run starts clean, nothing is requested from outside, no page errors.
// Then the cases a full run does not reach: sound interrupted or the page hidden mid-level, short and narrow screens, turning the
// phone mid-level, the field's edge on a desktop, frame time with and without a slowed-down CPU, and the home page card with its cover.
// Levels are skipped (lv.t = lv.end) only in those extra layout checks. Screenshots are written to <out-dir> and still have to
// be opened and read: passing here does not prove the picture is right. A headless browser cannot really hide a tab or play
// sound, so "hidden" is a dispatched visibilitychange and "interrupted" is AudioContext.suspend(); real phones need a person.
const { chromium } = require('playwright'), fs = require('node:fs');
const [base, out, only] = process.argv.slice(2); if (!base || !out) throw Error('URL and output directory required'); fs.mkdirSync(out, { recursive: true });
const want = part => !only || only.split(',').includes(part);   // optional third argument: run only some parts, e.g. interrupt,late,short
const VIEWS = { p390: [390, 664, true], p412: [412, 700, true], land: [664, 390, true], desk: [1280, 720, false] };
const SHORT = { land340: [700, 340], p360: [360, 560], p320: [320, 460] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const checks = [], errors = [], consoleBad = [], requests = [];
const check = (name, ok, data) => { checks.push({ name, ok: !!ok, data }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || data === undefined ? '' : ' ' + JSON.stringify(data)}`); };

// read-only helpers inside the page; the game's own top-level names (G, AC, srcs, audioStart) are visible to them
function helpers() {
  window.__chk = {
    geo() { const LH = G.run.H, s = Math.min(innerWidth / 360, innerHeight / LH), c = document.getElementById('c'); return { LH, s, ox: (innerWidth - 360 * s) / 2, oy: (innerHeight - LH * s) / 2, vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio, cw: c.width, ch: c.height }; },
    clock() { return AC ? AC.currentTime - audioStart - (AC.outputLatency || AC.baseLatency || 0) : null; },
    snap() {
      const r = G.run, lv = r.lv, o = { mode: G.mode, phase: r.phase, li: r.li, ct: r.ct, scores: r.scores.slice(), ac: AC ? AC.state : null, srcs: srcs.length };
      if (!lv) return o;
      Object.assign(o, { t: lv.t, k: this.clock(), end: lv.end, score: lv.score, combo: lv.combo, stats: Object.assign({}, lv.stats) });
      if (r.li === 0) { const n = lv.notes.find(n => n.st === 0); o.next = n ? n.t : null; o.pending = lv.notes.filter(n => n.st === 0).length; o.threat = lv.threat; }
      if (r.li === 1) { o.nian = { x: lv.nian.x, y: lv.nian.y, vx: lv.nian.vx }; o.sp = lv.speed(); o.lamp = lv.lamp && { x: lv.lamp.x }; o.ready = lv.t >= lv.ready; o.zoneY = lv.zoneY; }
      if (r.li === 2) {
        o.p = { x: lv.p.x, y: lv.p.y }; o.lives = lv.lives;
        // where a careful player would stand: the same grid search as tests/bots.cjs
        const danger = (x, y, look) => { let d = 0; for (const h of lv.haz) { if (h.k === 'rock') { const ty = (y - h.y) / h.vy; if (ty > -0.05 && ty < look && Math.abs(h.x - x) < h.s / 2 + 25) d += 100; } else { if (h.warn + h.act - (lv.t - h.t0) <= 0) continue; if (h.k === 'claw' ? Math.abs(x - h.x) < h.w / 2 + 21 : Math.abs(y - h.y) < h.h / 2 + 21) d += 100; } } return d; };
        let bc = 1e9;
        for (let x = 20; x <= 340; x += 20) for (let y = lv.top + 20; y <= lv.bot - 20; y += 20) { const dist = Math.hypot(x - lv.p.x, y - lv.p.y); let c = danger(x, y, 1.2) + dist * 0.15; for (let q = 1; q < 4; q++) c += danger(lv.p.x + (x - lv.p.x) * q / 4, lv.p.y + (y - lv.p.y) * q / 4, 0.6) * 0.5; for (const pk of lv.picks) if (Math.hypot(pk.x - x, pk.y - y) < 20) c -= 40; if (c < bc) { bc = c; o.best = { x, y }; } }
      }
      return o;
    },
    // the score digits as drawn on the canvas (top-left of the field), against the bottom of the tip bar laid over it
    hud() {
      const g = this.geo(), c = document.getElementById('c'), d = c.width / innerWidth, x0 = Math.floor((g.ox + 10 * g.s) * d), w = Math.ceil(80 * g.s * d), h = Math.ceil((g.oy + 100 * g.s) * d);
      const im = c.getContext('2d').getImageData(x0, 0, w, h).data; let top = -1;
      for (let y = 0; y < h && top < 0; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (im[i] > 200 && im[i + 1] > 200 && im[i + 2] > 200) { top = y; break; } }
      return { scoreTop: +(top / d).toFixed(1), tipBottom: +document.getElementById('tip').getBoundingClientRect().bottom.toFixed(1) };
    },
    // level 1: the colour at the middle of the nian's left eye
    eye() { const g = this.geo(), lv = G.run.lv, c = document.getElementById('c'), d = c.width / innerWidth, ny = 110 + lv.threat * (lv.hitY - 260); return [...c.getContext('2d').getImageData(Math.round((g.ox + 147.6 * g.s) * d), Math.round((g.oy + (ny + 26.25) * g.s) * d), 1, 1).data].slice(0, 3); },
    // level 3: the box (in field units) around the orange life dots near the top of the field
    lives() { const g = this.geo(), c = document.getElementById('c'), d = c.width / innerWidth, W = Math.ceil(360 * g.s * d), H = Math.ceil(110 * g.s * d), im = c.getContext('2d').getImageData(Math.round(g.ox * d), Math.round(g.oy * d), W, H).data; let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, n = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (im[i] > 240 && im[i + 1] > 135 && im[i + 1] < 175 && im[i + 2] > 20 && im[i + 2] < 70) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
      return { n, box: [x0, y0, x1, y1].map(v => +(v / d / g.s).toFixed(1)), tipBottom: +((document.getElementById('tip').getBoundingClientRect().bottom - g.oy) / g.s).toFixed(1) }; },
    // level 1: how many pixels under the gold line carry the gold of the 「先听两小节锣鼓」 line
    introGold() { const g = this.geo(), lv = G.run.lv, c = document.getElementById('c'), d = c.width / innerWidth, x = Math.round((g.ox + 70 * g.s) * d), y = Math.round((g.oy + (lv.hitY + 56) * g.s) * d), w = Math.round(220 * g.s * d), h = Math.round(62 * g.s * d), im = c.getContext('2d').getImageData(x, y, w, h).data; let n = 0;
      for (let i = 0; i < im.length; i += 4) if (Math.abs(im[i] - 255) < 4 && Math.abs(im[i + 1] - 216) < 4 && Math.abs(im[i + 2] - 74) < 4) n++; return n; },
    px(x, y) { const c = document.getElementById('c'), d = c.width / innerWidth; return [...c.getContext('2d').getImageData(Math.round(x * d), Math.round(y * d), 1, 1).data].slice(0, 3); },
    result() { const b = document.getElementById('again'), r = b.getBoundingClientRect(), rows = document.getElementById('rows').getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { rows: document.getElementById('rows').innerText, tot: document.getElementById('tot').textContent, scores: G.run.scores.slice(), again: { x: r.x, y: r.y, w: r.width, h: r.height }, rowsTop: rows.top, onScreen: rows.top >= 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, hit: hit === b, vh: innerHeight }; },
    skip() { const r = G.run; if (r.phase === 'play') r.lv.t = r.lv.end; },
    frames(n) { return new Promise(res => { const ts = []; function f(t) { ts.push(t); if (ts.length <= n) requestAnimationFrame(f); else { const d = ts.slice(1).map((x, i) => x - ts[i]).sort((a, b) => a - b); res({ median: +d[d.length >> 1].toFixed(1), p95: +d[Math.floor(d.length * 0.95)].toFixed(1) }); } } requestAnimationFrame(f); }); },
  };
}

(async () => {
  const browser = await chromium.launch();
  async function open(name, [vw, vh, touch = true]) {
    const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
    const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
    page.on('pageerror', e => errors.push(`${name}: ${e}`));
    page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/willReadFrequently/.test(m.text())) consoleBad.push(`${name}: ${m.text()}`); });   // that one warning is caused by this script reading the canvas back
    page.on('request', r => requests.push(r.url()));
    await ctx.addInitScript(helpers); await page.goto(base); await page.waitForFunction(() => window.G && G.run, null, { polling: 50 }); await page.waitForTimeout(300);
    const S = { name, page, cdp, vw, vh, touch, ctx };
    S.ev = (f, a) => page.evaluate(f, a); S.snap = () => page.evaluate(() => __chk.snap()); S.geo = await page.evaluate(() => __chk.geo());
    S.C = (x, y) => ({ x: S.geo.ox + x * S.geo.s, y: S.geo.oy + y * S.geo.s });
    S.tap = async (x, y) => { if (touch) await page.touchscreen.tap(x, y); else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); } };
    S.down = async (x, y) => { if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); else { await page.mouse.move(x, y); await page.mouse.down(); } };
    S.move = async (x, y) => { if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); else await page.mouse.move(x, y); };
    S.up = async () => { if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up(); };
    S.shot = n => page.screenshot({ path: `${out}/${name}-${n}.png` });
    S.until = (f, a, timeout = 8000) => page.waitForFunction(f, a, { polling: 50, timeout }).then(() => true).catch(() => false);
    S.skipTo = async li => { for (let i = 0; i < 300; i++) { const s = await S.snap(); if (s.mode === 'over' || (s.phase === 'play' && s.li >= li)) return s; if (s.phase === 'play') await S.ev(() => __chk.skip()); await sleep(40); } };
    return S;
  }

  // one whole run by real input; returns what happened in each level
  async function playRun(S, tag, { die = false } = {}) {
    const { geo, vw, vh } = S, R = { levels: [], hud: [], oneToOne: null, eye: null, firstState: null }, done = new Set();
    const once = async n => { if (!done.has(n)) { done.add(n); await S.shot(tag + n); } };
    await S.tap(vw / 2, vh * 0.7); await sleep(80); R.afterTap = await S.snap();
    const t0 = Date.now(); let last = null, lastLi = -1, finger = null, held = false, lastFlick = 0;
    while (Date.now() - t0 < 200000) {
      const s = await S.snap(); if (s.mode === 'over') break;
      if (s.phase === 'card') { if (held) { await S.up(); held = false; } if (last && last.phase === 'play') R.levels[last.li] = last; if (s.ct > 1.3) await once(`L${s.li + 1}-0card`); last = s; await sleep(40); continue; }
      const li = s.li, T = s.t; last = s;
      if (li !== lastLi) { lastLi = li; if (!R.firstState) R.firstState = s; R.levelStart = R.levelStart || []; R.levelStart[li] = { ac: s.ac, srcs: s.srcs }; }
      if (T > 1.2 && !done.has('hud' + li)) { done.add('hud' + li); R.hud[li] = await S.ev(() => __chk.hud()); if (li === 0) { R.eye = await S.ev(() => __chk.eye()); R.intro = await S.ev(() => __chk.introGold()); } if (li === 2) R.lives = await S.ev(() => __chk.lives()); }
      if (li === 0 && T > 5 && R.introAfter == null) R.introAfter = await S.ev(() => __chk.introGold());
      if (T > 1.5) await once(`L${li + 1}-1start`); if (T > s.end * 0.5) await once(`L${li + 1}-2mid`); if (T > s.end - 1.6) await once(`L${li + 1}-3end`);
      if (li === 0) {
        if (s.next != null) { const now = s.k != null ? Math.max(s.t, s.k) : s.t, wait = (s.next - now) * 1000 - 12; if (wait < 400) { if (wait > 0) await sleep(wait); await S.tap(vw * 0.5, vh * 0.8); await sleep(70); continue; } }
        await sleep(30);
      } else if (li === 1) {
        if (s.ready && Date.now() - lastFlick > 620 && !(s.lamp && Math.abs(s.lamp.x - s.nian.x) < 70)) {
          lastFlick = Date.now(); const sx = 180, sy = s.zoneY + (geo.LH - s.zoneY) * 0.6, tx = Math.max(50, Math.min(310, s.nian.x + Math.sign(s.nian.vx) * s.sp * 0.42)), ty = s.nian.y;
          const a = S.C(sx, sy), d = Math.hypot(tx - sx, ty - sy), ux = (tx - sx) / d, uy = (ty - sy) / d, len = 150 * geo.s;
          await S.down(a.x, a.y); for (let i = 1; i <= 5; i++) { await sleep(14); await S.move(a.x + ux * len * i / 5, a.y + uy * len * i / 5); } await sleep(10); await S.up();
        }
        await sleep(30);
      } else {
        if (!held) { // put a finger down and check the torch follows it one to one before the dodging starts
          finger = S.C(180, geo.LH * 0.72); await S.down(finger.x, finger.y); held = true; const a = (await S.snap()).p;
          for (let i = 1; i <= 3; i++) { finger.x += 10; await S.move(finger.x, finger.y); await sleep(16); }
          const b = (await S.snap()).p; R.oneToOne = { moved: +(b.x - a.x).toFixed(1), expected: +(30 / geo.s).toFixed(1) };
        } else if (!die && s.best) { const dx = (s.best.x - s.p.x) * geo.s, dy = (s.best.y - s.p.y) * geo.s, d = Math.hypot(dx, dy), m = Math.min(d, 26); if (d > 1) { finger = { x: finger.x + dx / d * m, y: finger.y + dy / d * m }; await S.move(finger.x, finger.y); } }
        await sleep(25);
      }
    }
    if (held) await S.up(); if (last && last.phase === 'play') R.levels[last.li] = last;
    await sleep(150); R.gong = await S.ev(() => srcs.length); await once('R-0just-ended');
    R.under = await S.ev(() => { const g = __chk.geo(); return __chk.px(g.ox + 146.5 * g.s, g.oy + 62.25 * g.s); });   // where the level 3 nian's left eye was
    R.res = await S.ev(() => __chk.result());
    await S.tap(R.res.again.x + R.res.again.w / 2, R.res.again.y + R.res.again.h / 2); await sleep(60); R.instant = (await S.snap()).mode;
    await sleep(850); await S.shot(tag + 'R-1result'); R.wall = (Date.now() - t0) / 1000;
    return R;
  }

  async function fullRun(name) {
    const S = await open(name, VIEWS[name]), die = name === 'p412';
    const pre = await S.ev(() => ({ ac: AC === null ? null : AC.state, srcs: srcs.length, mode: G.mode }));
    check(`${name}: before any input there is no audio context and nothing is scheduled`, pre.ac === null && pre.srcs === 0 && pre.mode === 'ready', pre);
    check(`${name}: the canvas matches the viewport (not stretched), so things are judged where they are drawn`, Math.abs(S.geo.cw - S.geo.vw * S.geo.dpr) <= 1 && Math.abs(S.geo.ch - S.geo.vh * S.geo.dpr) <= 1 && S.geo.ox >= -0.5 && S.geo.oy >= -0.5, S.geo);
    await S.shot('a-00-ready');
    const R = await playRun(S, 'a-', { die }), [A, B, C] = R.levels;
    check(`${name}: the first ${S.touch ? 'tap' : 'click'} starts the run and the sound; all three levels begin with their music scheduled`, R.afterTap.mode === 'play' && R.afterTap.ac === 'running' && R.levelStart.length === 3 && R.levelStart.every(l => l.ac === 'running' && l.srcs > 100), { afterTap: R.afterTap.ac, starts: R.levelStart });
    check(`${name}: level 1, real ${S.touch ? 'taps' : 'clicks'} on the beat are judged as hits (at least 60 of 73, at most 3 strays)`, A && A.stats.perfect + A.stats.good >= 60 && A.stats.extra <= 3 && A.score > 300, A && { stats: A.stats, score: A.score });
    check(`${name}: level 1, the nian's face is drawn where it can be seen (its eye is red, not covered by the lane)`, R.eye && R.eye[0] > 150 && R.eye[1] < 90 && R.eye[2] < 90, R.eye);
    check(`${name}: level 2, real flicks throw paper and hit the nian (at least 10 throws, 5 hits)`, B && B.stats.throws >= 10 && B.stats.hits >= 5 && B.score > 0, B && { stats: B.stats, score: B.score });
    check(`${name}: level 3, the torch follows the ${S.touch ? 'finger' : 'mouse'} one to one`, R.oneToOne && Math.abs(R.oneToOne.moved - R.oneToOne.expected) < 1.5, R.oneToOne);
    if (die) check(`${name}: level 3, a torch that never moves loses its three lives and the run still reaches the result page`, C && C.lives <= 1 && C.t < C.end - 1 && R.res.scores.length === 3, C && { lives: C.lives, t: C.t });
    if (die) check(`${name}: the hit that took the last life is still heard as the result page appears (gong plus the hit)`, R.gong >= 6, { sourcesAlive: R.gong });
    // the scripted dodger polls the page every 25 ms and is slower than a person when the machine is busy, so it is asked to last, not to be flawless
    else check(`${name}: level 3, a dragged torch dodges for 20 s or more of the 36 (one left alone is caught within about 10)`, C && C.t >= 20 && C.score > 150, C && { lives: C.lives, t: C.t, score: C.score });
    check(`${name}: the score line sits clear below the tip bar (2 px or more) in all three levels`, R.hud.length === 3 && R.hud.every(h => h && h.scoreTop >= 0 && h.scoreTop >= h.tipBottom + 2), R.hud);
    check(`${name}: level 1 says 「先听两小节锣鼓」 under the gold line while the opening bars play, and takes it away once the firecrackers arrive`, R.intro > 50 && R.introAfter === 0, { goldPixelsDuring: R.intro, after: R.introAfter });
    check(`${name}: level 3, the three lives sit under the score, clear of the tip bar and left of the nian's head`, R.lives && R.lives.n > 30 && R.lives.box[2] < 90 && R.lives.box[1] > R.lives.tipBottom + 2 && R.lives.box[1] > 64, R.lives);
    check(`${name}: the closing gong is still sounding when the result page appears`, R.gong >= 5, { sourcesAlive: R.gong });
    check(`${name}: under the result panel the canvas shows the night sky, not the last frame of level 3 (no red eye where the nian's was)`, R.under && !(R.under[0] > 150 && R.under[1] < 90), R.under);
    const sum = R.res.scores.reduce((a, b) => a + b, 0);
    check(`${name}: result page lists three levels and a total that is their sum`, ['怕响', '怕红', '怕火'].every(n => R.res.rows.includes(n)) && R.res.scores.length === 3 && R.res.tot === String(sum), R.res);
    check(`${name}: 「再来」 is at least 44 px, fully on screen and is what a tap at its centre hits`, R.res.again.h >= 44 && R.res.again.w >= 44 && R.res.onScreen && R.res.hit, R.res);
    check(`${name}: a tap on 「再来」 the moment the result appears does not skip it`, R.instant === 'over', R.instant);
    await S.tap(R.res.again.x + R.res.again.w / 2, R.res.again.y + R.res.again.h / 2); await sleep(200);
    const fresh = await S.ev(() => ({ s: __chk.snap(), over: getComputedStyle(document.getElementById('over')).display, cls: document.getElementById('again').className, tip: document.getElementById('tip').textContent }));
    check(`${name}: 「再来」 goes back to the start page with nothing left over`, fresh.s.mode === 'ready' && fresh.s.li === 0 && fresh.s.phase === 'card' && !fresh.s.scores.length && fresh.over === 'none' && fresh.cls === '' && fresh.tip.startsWith('年兽三关'), fresh);
    if (name === 'p390') { // play a second whole run on the same page
      const R2 = await playRun(S, 'b-'), f = R2.firstState, [A2, B2, C2] = R2.levels, sum2 = R2.res.scores.reduce((a, b) => a + b, 0);
      check(`${name}: second run, level 1 starts from zero (score, combo, all 73 notes, threat)`, f && f.li === 0 && f.t < 1 && f.score === 0 && f.combo === 0 && f.pending === 73 && Math.abs(f.threat - 0.35) < 0.02 && Object.values(f.stats).every(v => v === 0), f);
      check(`${name}: second run plays through like the first and totals only its own scores`, A2.stats.perfect + A2.stats.good >= 60 && B2.stats.hits >= 5 && C2.t >= 20 && R2.res.scores.length === 3 && R2.res.tot === String(sum2) && R2.gong >= 5, { scores: R2.res.scores, tot: R2.res.tot, gong: R2.gong });
    }
    console.log(`  ${name}: scores ${JSON.stringify(R.res.scores)}, level 1 ${JSON.stringify(A && A.stats)}, level 2 ${JSON.stringify(B && B.stats)}, ${R.wall.toFixed(0)} s`);
    await S.ctx.close();
  }
  if (want('runs')) await Promise.all(Object.keys(VIEWS).map(fullRun));

  // sound interrupted mid-level (a call, the app switcher): the level must wait for it, not run on in silence and then freeze
  if (want('interrupt')) {
    const S = await open('interrupt', VIEWS.p390); await S.tap(195, 460);
    await S.until(() => G.run.phase === 'play' && G.run.lv.t > 0.8);
    const a = await S.snap(); await S.ev(() => AC.suspend()); await sleep(2500); const b = await S.snap(); await S.shot('1-waiting');
    check('interrupt: while the sound is interrupted the level stands still instead of running on in silence', b.ac === 'suspended' && b.t - a.t < 0.2, { before: a.t, after: b.t, ac: b.ac });
    await S.tap(195, 460); await sleep(250); const c = await S.snap(); await sleep(1000); const d = await S.snap();
    check('interrupt: one tap brings the sound back, is not judged as a stray tap, and the level goes on in step with the music', c.ac === 'running' && d.stats.extra === 0 && d.t - c.t > 0.7 && Math.abs(d.k - d.t) < 0.1, { ac: c.ac, extra: d.stats.extra, advanced: +(d.t - c.t).toFixed(2), drift: +(d.k - d.t).toFixed(2) });
    // the page goes to the background: a headless browser cannot hide a tab, so the event is dispatched with visibilityState overridden
    await S.ev(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(300); const e = await S.snap(); await sleep(1500); const f = await S.snap();
    check('hidden: when the page is hidden the sound is paused and the level stands still', e.ac === 'suspended' && f.t - e.t < 0.1, { ac: e.ac, moved: +(f.t - e.t).toFixed(2) });
    await S.ev(() => { delete document.visibilityState; delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(500); const g = await S.snap(); await sleep(1000); const h = await S.snap();
    check('hidden: back in front, sound and level carry on together from where they stopped', g.ac === 'running' && h.t - g.t > 0.7 && Math.abs(h.k - h.t) < 0.1 && g.t - f.t < 0.6, { ac: g.ac, advanced: +(h.t - g.t).toFixed(2), drift: +(h.k - h.t).toFixed(2) });
    await S.ctx.close();
  }
  // sound not available when a level starts and arriving later: the level may not freeze to wait for the music to catch up
  if (want('late')) {
    const S = await open('late', VIEWS.p390); await S.tap(195, 460); await sleep(300); await S.ev(() => AC.suspend());
    await S.until(() => G.run.phase === 'play' && G.run.lv.t > 1.5, null, 12000); const a = await S.snap();
    check('late sound: with no sound at the start of a level, the level runs on the frame clock', a.t > 1.5 && a.ac === 'suspended', { t: a.t, ac: a.ac });
    await S.tap(195, 460); await sleep(300); const b = await S.snap(); await sleep(1000); const c = await S.snap();
    check('late sound: when the sound arrives the level keeps moving and the rest of the music joins in step', b.ac === 'running' && c.t - b.t > 0.7 && c.srcs > 0 && Math.abs(c.k - c.t) < 0.15, { ac: b.ac, advanced: +(c.t - b.t).toFixed(2), drift: c.k != null && +(c.k - c.t).toFixed(2), srcs: c.srcs });
    await S.ctx.close();
  }
  // short and narrow screens (a phone held sideways under browser bars, small phones): levels are skipped here, this is layout only
  if (want('short')) for (const [name, v] of Object.entries(SHORT)) {
    const S = await open(name, v); await S.tap(v[0] / 2, v[1] / 2); const hud = [];
    for (const li of [0, 1, 2]) { await S.skipTo(li); await S.until(() => G.run.lv && G.run.lv.t > 0.5); hud.push(await S.ev(() => __chk.hud())); await S.shot(`L${li + 1}`); }
    check(`${name} ${v[0]}x${v[1]}: the score line sits clear below the tip bar (2 px or more) in all three levels`, hud.every(h => h.scoreTop >= 0 && h.scoreTop >= h.tipBottom + 2), hud);
    await S.ev(() => __chk.skip()); await S.until(() => G.mode === 'over'); await sleep(900); const r = await S.ev(() => __chk.result()); await S.shot('result');
    check(`${name} ${v[0]}x${v[1]}: the result page fits and 「再来」 can be tapped`, r.onScreen && r.hit && r.again.h >= 44, { rowsTop: r.rowsTop, again: r.again, vh: r.vh });
    await S.tap(r.again.x + r.again.w / 2, r.again.y + r.again.h / 2); check(`${name} ${v[0]}x${v[1]}: a real tap on 「再来」 restarts`, (await S.snap()).mode === 'ready');
    await S.ctx.close();
  }
  // the phone is turned sideways in the middle of level 3
  if (want('turn')) {
    const S = await open('turn', VIEWS.p390); await S.tap(195, 460); await S.skipTo(2); await sleep(300);
    await S.page.setViewportSize({ width: 664, height: 390 }); await sleep(400); const g = await S.ev(() => __chk.geo()), a = (await S.snap()).p;
    await S.down(300, 200); for (let i = 1; i <= 10; i++) { await sleep(16); await S.move(300 + i * 4, 200); } const b = (await S.snap()).p; await S.up(); await S.shot('L3');
    check('turn: after turning the phone mid-level the canvas refits and the torch still follows one to one', Math.abs(g.cw - 664 * g.dpr) <= 1 && Math.abs(g.ch - 390 * g.dpr) <= 1 && Math.abs((b.x - a.x) - 40 / g.s) < 1.5, { canvas: [g.cw, g.ch], moved: +(b.x - a.x).toFixed(1), expected: +(40 / g.s).toFixed(1) });
    await S.ctx.close();
  }
  // desktop: the field is a strip in the middle. Nothing may be drawn outside it, and its edge is marked
  if (want('edge')) {
    const S = await open('edge', VIEWS.desk); await S.tap(640, 400); await S.skipTo(1);
    const out = await S.until(() => { const L = G.run.lv && G.run.lv.lamp; return L && (L.x < -12 || L.x > 372); }, null, 38000);
    const r = out && await S.ev(() => { const g = __chk.geo(), L = G.run.lv.lamp; return { lamp: +L.x.toFixed(1), atLamp: __chk.px(g.ox + L.x * g.s, g.oy + L.y * g.s), margin: __chk.px(g.ox - 20, 300), left: __chk.px(g.ox, 300), right: __chk.px(g.ox + 360 * g.s, 300) }; }); await S.shot('L2-lantern-outside');
    check('edge: on a desktop the flying lantern is not drawn outside the field (where its centre is, the margin colour shows)', r && String(r.atLamp) === String(r.margin) && Math.max(...r.margin) < 20, r);
    check('edge: on a desktop the field has a red edge line on both sides', r && [r.left, r.right].every(p => p[0] > p[1] + 25 && p[0] > p[2] + 15), r);
    await S.ctx.close();
  }
  // frame time in each level (measured alone, after the parallel runs are over)
  if (want('frames')) {
    const S = await open('frames', VIEWS.p390); await S.tap(195, 460); const ft = [];
    for (const li of [0, 1, 2]) { await S.skipTo(li); await sleep(2000); ft.push(await S.ev(() => __chk.frames(120))); }
    check('frame time: median under 20 ms in each level on this machine (headless, 390x664 at 2x)', ft.every(f => f.median < 20), ft);
    await S.ctx.close();
    // the same with three times the pixels and the CPU slowed four times: a stand-in for a slow phone. A headless browser draws the
    // canvas on the CPU, so this is harsher than a phone with a working GPU; it is here to catch a frame that got much more expensive.
    const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
    page.on('pageerror', e => errors.push(`slow: ${e}`)); page.on('request', r => requests.push(r.url())); await ctx.addInitScript(helpers); await page.goto(base); await page.waitForFunction(() => window.G && G.run, null, { polling: 50 }); await page.waitForTimeout(300);
    await page.touchscreen.tap(195, 460); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); const slow = [];
    for (const li of [0, 1, 2]) { for (let i = 0; i < 400; i++) { if (await page.evaluate(li => { const r = G.run; if (r.phase === 'play' && r.li < li) __chk.skip(); return r.phase === 'play' && r.li >= li; }, li)) break; await sleep(60); }
      await page.waitForFunction(() => G.run.lv && G.run.lv.t > (G.run.li === 0 ? 4.5 : 2), null, { polling: 100, timeout: 60000 }); slow.push(await page.evaluate(() => __chk.frames(180))); }
    check('frame time, slow phone stand-in (3x pixels, CPU slowed 4 times): median under 20 ms in each level on this machine', slow.every(f => f.median < 20), slow);
    await ctx.close();
  }
  const pageUrl = new URL(base).href, outside = requests.filter(u => u !== pageUrl);
  check('the game requests nothing but its own page', requests.length > 0 && !outside.length, outside.slice(0, 5));
  check('no page errors, no console errors or warnings', !errors.length && !consoleBad.length, [...errors, ...consoleBad].slice(0, 5));
  // home page: the card points here and its cover loads
  if (want('home')) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(), home = new URL('../', base).href;
    await p.goto(home); await p.waitForTimeout(800);
    const card = await p.evaluate(async () => { const a = document.querySelector('a.card[href="nian/"]'); if (!a) return null; const img = new Image(); img.src = 'covers/nian.webp'; const ok = await new Promise(r => { img.onload = () => r(true); img.onerror = () => r(false); }); return { href: a.href, name: a.querySelector('.name').textContent, tag: a.dataset.tag, cover: ok && [img.naturalWidth, img.naturalHeight] }; });
    check('home page: the 年兽三关 card links to this page', card && card.href === pageUrl, card);
    check('home page: covers/nian.webp loads as a 640x480 picture, so the tile does not fall back to 「还没有封面」', card && card.cover && card.cover[0] === 640 && card.cover[1] === 480, card);
    await ctx.close();
  }
  const failed = checks.filter(c => !c.ok).length; console.log(`${checks.length - failed}/${checks.length} passed`);
  fs.writeFileSync(`${out}/report.json`, JSON.stringify({ base, checkedAt: new Date().toISOString(), checks }, null, 1));
  await browser.close(); process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
