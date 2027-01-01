'use strict';
/* 规则：不碰画布、不碰页面，Node 里直接能跑。
   固定每秒 60 步，随机全走 rnd()：同一个种子 + 同样的手指动作 = 一模一样的一局。
   坐标是逻辑坐标：宽恒为 390，高 H 随屏幕比例变（1080×1920 时约 693）。*/
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const W = 390; let H = 844, SAFE = 0, HY = 287;
/* 字的安全区，按 1080×1920 算：顶 180、底 1480、左右各 90，右侧 850 以右从 700 往下不放字 */
const Z = { l: 90 / 1080 * W, r: 990 / 1080 * W, r2: 850 / 1080 * W, t: 0, m: 0, b: 0 };
function setSize(h, safe) { H = clamp(h, 560, 900); SAFE = safe || 0; HY = clamp(H * .34, 196, 300); Z.t = Math.max(H * 180 / 1920, SAFE + 8); Z.m = H * 700 / 1920; Z.b = H * 1480 / 1920; }
const zr = y => y > Z.m ? Z.r2 : Z.r;      // 这一行字右边最多到哪
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const back = t => { t = clamp(t, 0, 1) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };
let rs = 1; const seed = n => { rs = n | 0; };
function rnd() { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ rs >>> 15, 1 | rs); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }

/* 输入：真手指和自动演示走同一个入口 */
const In = {
  ptr: new Map(), taps: [], dx: 0, abs: 0, x: W / 2, y: 600,
  down(id, x, y) { this.ptr.set(id, { x, y }); this.taps.push({ x, y }); this.x = x; this.y = y; },
  move(id, x, y) { const p = this.ptr.get(id); if (!p) return; this.dx += x - p.x; this.abs += Math.abs(x - p.x); p.x = x; p.y = y; this.x = x; this.y = y; },
  up(id) { this.ptr.delete(id); },
  clear() { this.taps.length = 0; this.dx = 0; this.abs = 0; },
  reset() { this.ptr.clear(); this.clear(); },
  get hold() { return this.ptr.size > 0; }
};

/* 全局状态 */
const FOOD = ['叉烧包', '煎饺', '糯米鸡'];
const G = {
  tick: 0, scene: null, name: '', k: 0, t: 0, level: 1, clock: 492, stars: 0, food: [1, 1, 1],
  mission: '', freeze: 0, slow: 0, shake: 0, flash: 0, demo: false, playTicks: 0, starPop: 0, foodPop: [0, 0, 0],
  stat: {}, btns: [], log: [], sfx: [], cleared: [0, 0, 0, 0], paused: 0, onSfx: null, onClear: null, camx: 0, hud: true, showSec: false, mode: 'none', help: 0, failAt: 0, fixSeed: 0
};
const LATE = 540;                       // 09:00
const fx = { floats: [], parts: [], stamp: null, hint: null, splat: null };
const sfx = n => { G.sfx.push([G.tick, n]); G.onSfx && G.onSfx(n); };
const D = (a, b) => G.demo ? b : a;        // 真人用 a，自动演示用 b（只剪等待，不动判定）
const logEv = (e, v) => G.log.push([G.tick, e, v]);

const scenes = {};
function go(name, arg) {
  G.name = name; G.scene = scenes[name]; G.k = 0; G.t = 0; G.btns = []; G.camx = 0; G.showSec = false; fx.floats.length = 0; fx.stamp = null;
  const S = G.scene; S.enter && S.enter(arg); logEv('scene', name);
}
const at = s => G.k === Math.round(s * 60);     // 本场戏第 s 秒那一步

function float(s, x, y, o = {}) { fx.floats.push(Object.assign({ s, x, y, vy: -46, life: 1.1, t: 0, size: 24, fill: '#fff', rot: 0 }, o)); }
function stamp(s, o = {}) { fx.stamp = Object.assign({ s, t: 0, life: 1.5, size: 52, fill: '#ffd23f', y: .36, rot: -.07, sub: '' }, o); }
/* 当关那一句：留在画面里，玩家做到了才收 */
function hint(tag, line) { fx.hint = { tag, line, t: 0, out: 0 }; logEv('hint', line); }
const unhint = () => { if (fx.hint && !fx.hint.out) fx.hint.out = .001; };
function burst(x, y, n, cols, pow = 240) {
  for (let i = 0; i < n; i++) { const a = rnd() * TAU, v = pow * (.35 + rnd() * .65); fx.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, r: 3 + rnd() * 5, c: cols[i % cols.length], life: .5 + rnd() * .5, t: 0, g: 620, sq: rnd() < .5 }); }
}
const shake = a => { G.shake = Math.max(G.shake, a); };

/* 委屈星：只有剧情能加，和玩得好不好无关 */
function addStar(text) {
  G.stars = Math.min(7, G.stars + 1); G.starPop = 1; logEv('star', G.stars); sfx('star');
  float('委屈 +1　' + text, W, Z.t + 92, { size: 20, fill: '#ffd23f', vy: 0, life: 1.6 });
}
const LOSE = [['叉烧包先走一步了', '叉烧包 −1'], ['煎饺会飞，就是不会回来', '煎饺 −1'], ['荷叶也没兜住', '糯米鸡 −1']];
function loseFood(x, y) {
  const i = G.food.indexOf(1); if (i < 0) return false;
  G.food[i] = 0; G.foodPop[i] = 1; logEv('lose', FOOD[i]); sfx('hit'); shake(13); G.freeze = 5; G.flash = .5;
  fx.splat = { i, t: 0, x0: x, y0: y, x: 90 + 210 * rnd(), y: H * .5 };
  float(LOSE[i][1], W / 2, Z.t + 128, { size: 34, fill: '#ff5a5f', life: 1.5, vy: -8 });
  float(LOSE[i][0], W / 2, Z.t + 160, { size: 18, life: 1.7, vy: -6 });
  return true;
}
const foodLeft = () => G.food[0] + G.food[1] + G.food[2];


/* 跟在身后的镜头：世界坐标（米）→ 屏幕 */
const PZ = 4, CAMH = 3.2;
const pj = (x, y, z) => { const k = 380 / z; return [W / 2 + (x - G.camx) * k, HY + (CAMH - y) * k, k]; };

/* ───────── 开场 + 第一关 挤地铁 ───────── */
const btn = (x, y, w, h, s, fn, o = {}) => G.btns.push(Object.assign({ x, y, w, h, s, fn, col: '#ffc42e', size: 22 }, o));
function newRun(level) {                 // 从第几关开始；委屈星固定是这一关该有的数
  G.level = level; G.stars = [0, 0, 2, 4][level]; G.clock = [0, 492, 511, 526][level]; G.food = [1, 1, 1];
  G.slow = G.freeze = 0; fx.floats.length = fx.parts.length = 0; fx.stamp = fx.splat = fx.hint = null; In.reset();
  if (!G.demo) seed(G.fixSeed || Date.now()); G.shake = G.flash = G.starPop = 0; G.help = G.failAt === level ? (G.help || 0) + 1 : 0; G.failAt = 0; if (level === 1) G.stat = { knee: 0, pass: 0, tap: 0, dodge: 0 };
  logEv('level', level);
}

const LEVELS = ['挤地铁', '抢单车', '抢电梯'];
function startLevel(n) { G.paused = 0; G.playTicks = 0; G.stat = { knee: 0, pass: 0, tap: 0, dodge: 0 }; newRun(n); G.hud = true; go(['walk', 'flyer', 'lobby'][n - 1]); }
const levelBtns = (x, y, w = 268) => LEVELS.forEach((s, i) => btn(x + i * (w + 6) / 3, y, (w - 12) / 3, 41, s, () => startLevel(i + 1), { col: '#cfe9ff', size: 15, done: G.cleared[i + 1], tag: '第' + '一二三'[i] + '关' }));
const clearLevel = n => { if (!G.demo) { G.cleared[n] = 1; G.onClear && G.onClear(); } };
/* 玩到一半：停一下、换关、回首页 */
function pause() { if (G.demo || G.paused || G.name === 'title' || G.name === 'fail' || G.scene.fin) return; G.paused = 1; G.keep = G.btns; G.btns = []; const x = Z.l, y = Z.b - 150; btn(x, y, 268, 54, '接着玩', () => { G.paused = 0; G.btns = G.keep; }, { size: 24 }); levelBtns(x, y + 64); btn(x, y + 113, 268, 37, '回首页', () => { G.paused = 0; go('title'); }, { col: '#fff', size: 16 }); }
scenes.title = {
  enter() {
    seed(812); G.stars = 0; G.food = [1, 1, 1]; G.clock = 492; G.hud = false; G.mode = 'calm'; G.demo = false; fx.floats.length = 0; fx.stamp = fx.hint = fx.splat = null;
    const y = Z.b - 148, x = Z.l; btn(x, y, 268, 54, '出门上班', () => { G.playTicks = 0; newRun(1); go('intro'); }, { size: 26 });
    btn(x, y + 62, 268, 38, '看它自己玩一遍', () => startDemo(), { col: '#fff', size: 17 }); levelBtns(x, y + 107);
  },
  upd() { },
};

scenes.intro = {                         // 08:12 出门
  enter() { G.hud = true; G.mode = 'walk'; G.mission = '九点前打卡'; },
  upd() {
    if (at(.1)) { stamp('08:12', { sub: '拎着早餐出门', size: 70, life: D(1.35, 1.1) }); sfx('pop'); }
    for (let i = 0; i < 3; i++) if (at(D(.45, .3) + i * D(.25, .18))) { G.foodPop[i] = 1; sfx('ok'); float(['叉烧包 +1', '煎饺 +1', '糯米鸡 +1'][i], 70 + i * 92, Z.t + 96 + i * 4, { size: 17, vy: 10, life: .9 }); }
    if (at(D(1.7, 1.3))) go('walk');
  },
};

/* ── 1a 左右滑，躲转身的大书包 ── */
const BAGGERS = [['背包客', '包里装了个家', '#ff8552', .2], ['程序员', '三台电脑一个锅', '#5b6ee1', 6], ['小学生', '书包比人重', '#ff6fa5', 7], ['考研人', '包里全是真题', '#4fa36a', 1], ['露营的', '帐篷没收好', '#d9a441', 4], ['出差的', '刚从上海来', '#8d99ae', 2], ['健身的', '包里有哑铃', '#e85d5d', 0]];
const LANE = 1.25;
scenes.walk = {
  enter() {
    G.level = 1; G.mode = 'walk'; G.mission = '挤上地铁'; hint('第一关　挤地铁', '左右滑，躲开转身的大书包'); this.x = this.tx = 0; this.inv = 0; this.v = 0; this.spin = 0;
    const plan = G.demo ? [[0, 1], [0, -1], [-1, 1], [1, -1]] : null, off = Math.floor(rnd() * 7); let last = 9;
    const Ts = G.demo ? [1.6, 2.7, 3.7, 4.7] : [2.2, 3.7, 5, 6.3, 7.4, 8.4]; this.end = Ts[Ts.length - 1] + D(.75, 1); this.n = Ts.map((T, i) => { let l, s; do { l = Math.floor(rnd() * 3) - 1; s = l ? -l : rnd() < .5 ? 1 : -1; } while (s === last && rnd() < .7); last = s; if (plan) [l, s] = plan[i]; return { T, x: l * LANE, s, b: BAGGERS[(i + (G.demo ? 0 : off)) % 7], done: 0 }; });
  },
  upd() {
    G.clock += .7 / 60; this.tx = clamp(this.tx + In.dx * .0165, -1.6, 1.6); const ox = this.x; this.x = lerp(this.x, this.tx, .38); this.v = lerp(this.v, (this.x - ox) * 10, .3); G.camx = this.x * .4;
    if (this.inv > 0) this.inv--; if (this.spin > 0) this.spin = Math.max(0, this.spin - 1 / 40); if (G.k % 14 === 0) sfx('step');
    for (const n of this.n) {
      const d = n.T - G.t; if (Math.abs(d - 1.1) < .009) sfx('tap'); if (Math.abs(d - .3) < .009) sfx('whoosh');
      if (!n.done && d < .1) {
        n.done = 1; unhint(); const r = (this.x - n.x) * n.s, inSweep = r > -.62 && r < 1.95;
        if (inSweep && !this.inv) { n.done = 2; this.inv = 66; this.spin = 1; const p = pj(this.x, 1, PZ); burst(p[0], p[1], 14, ['#fff', '#ffd23f', n.b[2]]); loseFood(p[0], p[1]); if (!foodLeft()) return go('fail', 'food'); }
        else if (!inSweep) { G.stat.dodge++; const p = pj(this.x, 1.5, PZ); float(['擦肩而过', '好险', '腰真好', '早高峰身法', '这也行'][n.b[3] % 5 | 0], p[0], p[1] - 84, { size: 21, fill: '#8ff0c0', life: .8 }); sfx('ok'); }
      }
    }
    if (G.t >= this.end) go('gate');
  },
};

/* ── 1b 闸机：第 1 颗星 ── */
scenes.gate = {
  enter() { G.mission = '过闸机'; },
  upd() { if (at(.35)) sfx('bad'); if (at(D(1.2, .85))) { addStar('闸机口堵了一位'); shake(4); } if (at(D(2, 1.5))) { G.clock = Math.max(G.clock, 501); go('train'); } },
};

/* ── 1c 门开了，一个人都不下：第 2 颗星 ── */
scenes.train = {
  enter() { G.mode = 'none'; G.mission = '等下一班'; sfx('train'); this.hx = W / 2; this.tc = D(3.5, 3.1); },   // tc：什么时候关门
  upd() {
    this.hx = clamp(this.hx + In.dx * .9, 60, W - 60); if (at(.75)) sfx('door'); if (at(D(2.9, 2.5))) { addStar('一个人都不下'); stamp('没有人要下车', { size: 36, life: 1.1, low: 1 }); } if (at(this.tc - .1)) sfx('door'); if (at(D(4.2, 3.75))) { G.clock = Math.max(G.clock, 506); go('surge'); }
  },
};
const bot0 = () => HY + 172;

/* ── 1d 人潮：越划越挤不进去，松手反而被端进去 ── */
scenes.surge = {
  enter() { G.mode = 'ride'; G.mission = '挤进车厢'; hint('人潮来了', '用力划，挤进车门'); this.p = .34; this.idle = 0; this.sw = 0; this.carry = 0; this.say = 0; this.wob = 0; },
  upd() {
    G.clock = Math.min(LATE, G.clock + (this.carry ? 0 : .32 / 60)); if (G.clock >= LATE) return go('fail', 'late');
    if (!this.carry) {
      const push = In.abs + In.taps.length * 24; this.sw += push; this.wob = lerp(this.wob, clamp(In.dx, -20, 20), .3);
      this.p = clamp(this.p - push * .00042 + (In.hold ? .0002 : .0016), 0, .55);
      const n = Math.floor(this.sw / 330); if (n > this.say) { this.say = n; sfx('whoosh'); if (n === 4) hint('', '……要不，先别使劲？'); if (n === 8) hint('', '松开手指试试'); shake(4); const L = ['越挤越远了', '退后 3 米', '鞋差点掉了', '人群把你还回来了', '别划了，真的', '门在笑你']; float(L[(n - 1) % L.length], W / 2 + (n % 2 ? -60 : 30), HY + 150 + (n % 2) * 28, { size: 23, fill: '#ffb3b8' }); }
      this.idle = In.hold || push ? 0 : this.idle + 1; if (G.k > 54 && this.idle > (this.sw > 200 ? 44 : 100)) { this.carry = 1; logEv('carried', +G.t.toFixed(2)); sfx('pop'); unhint(); G.mode = 'calm'; float('诶？诶诶？', W / 2, HY + 96, { size: 28, fill: '#8ff0c0', life: 1.3 }); }
    } else { this.carry++; if (this.carry === 96) { sfx('door'); } if (this.carry === 126) { stamp('本关无需操作', { size: 46, life: 2, low: 1, sub: '松手就好，人民群众端你进去', fill: '#8ff0c0' }); sfx('win'); } if (this.carry === D(218, 192)) { G.clock = Math.max(G.clock, 511); clearLevel(1); go('flyer'); } }
  },
};

/* ───────── 第二关 抢共享单车 ───────── */
scenes.flyer = {                         // 第 3 颗星：地铁口传单
  enter() { G.level = 2; G.hud = true; G.mode = 'walk'; G.mission = '出地铁口'; hint('第二关　抢单车', '找一辆能骑的，扫码骑走'); if (G.food.indexOf(1) < 0) G.food = [1, 1, 1]; },
  upd() { G.clock += .5 / 60; if (at(.5)) sfx('bad'); if (at(D(1.25, .95))) { addStar('两边都堵上了'); shake(4); } if (at(D(2, 1.55))) go('bikes'); },
};
const DEFECT = { seat: [['坐垫：已离职', '坐垫被人带回家了'], '#ff5a5f'], chain: [['链条：想静静', '蹬了个寂寞'], '#ffb26b'], flat: [['轮胎：躺平了', '气都叹完了'], '#c9a6ff'] };
const BCOL = ['#3ec1d3', '#ffb703', '#7bd389', '#ff8fab', '#8ea8ff', '#ffa552'];
scenes.bikes = {
  enter() {
    G.mode = 'ride'; G.mission = '找能骑的车'; hint('', '点一辆去扫码，挑能骑的'); let L = ['best', 'low', 'seat', 'chain', 'flat', 'seat'];
    if (G.demo) L = ['seat', 'flat', 'low', 'best', 'chain', 'seat']; else for (let i = 5; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[L[i], L[j]] = [L[j], L[i]]; }
    this.b = L.map((k, i) => ({ k, i, col: BCOL[i], st: 0, t: 0 })); this.st = 'pick'; this.q = 0; this.sel = -1; this.hx = W / 2; this.hy = H - 26; this.hs = .95; this.sn = 0; this.lowTry = 0; this.idle = 0; this.riv = null; this.rt = 150; this.seatN = 0;
  },
  pos(i) { const y0 = Z.t + 124, rh = (H - y0 - 130) / 3; return { x: i % 2 ? 286 : 104, y: y0 + rh * (Math.floor(i / 2) + 1) - 14, rh, s: clamp(rh / 122, .74, 1.12) }; },
  set(s) { this.st = s; this.q = 0; },
  upd() {
    this.q++; G.clock += (this.st === 'pick' ? .55 : .35) / 60; if (G.clock >= LATE) return go('fail', 'late'); const t = this.q / 60;
    const tgt = this.sel >= 0 && this.st !== 'pick' ? this.pos(this.sel) : null, gx = tgt ? tgt.x - 34 : W / 2, gy = tgt ? tgt.y + 22 : H - 26; this.hx = lerp(this.hx, gx, .2); this.hy = lerp(this.hy, gy, .2); this.hs = lerp(this.hs, tgt ? .74 : .95, .2);
    for (const b of this.b) if (b.st === 2) b.t++;
    if (this.riv) { const r = this.riv; r.t++; if (r.t === 40) sfx('scan'); if (r.t === 66) { this.b[r.i].st = 2; const p = this.pos(r.i); float(r.say, clamp(p.x, 80, 310), p.y - 70, { size: 17, life: 1.2 }); this.riv = null; } }
    else if (!this.sn && --this.rt < 0) { this.rt = 170; const c = this.b.filter(b => !b.st && b.k !== 'best' && b.k !== 'low' && b.i !== this.sel); if (c.length > 1) { const b = c[Math.floor(rnd() * c.length)]; this.riv = { i: b.i, t: 0, say: { seat: '他站着骑走了', chain: '他推着骑走了', flat: '他颠着骑走了' }[b.k], n: Math.floor(rnd() * 8) }; } }
    if (this.st === 'pick') {
      this.idle++; let hit = -1; for (const p of In.taps) for (const b of this.b) { const q = this.pos(b.i); if (!b.st && Math.abs(p.x - q.x) < 94 && p.y > q.y - q.rh + 4 && p.y < q.y + 16) hit = b.i; }
      if (this.sn && this.q > 90 && hit < 0 && this.idle > 130) hit = this.b.findIndex(b => b.k === 'low');
      if (hit >= 0) {
        if (this.riv && this.riv.i === hit) this.riv = null; this.sel = hit; this.idle = 0; unhint(); sfx('tap'); const b = this.b[hit];
        if (b.k === 'low' && !this.sn && !this.lowTry) { this.lowTry = 1; this.set('greedy'); } else if (b.k === 'low' && !this.sn) { this.sel = this.b.findIndex(x => x.k === 'best'); this.set('run'); } else this.set('run');
      }
    } else if (this.st === 'greedy') { if (t > 1.15) { this.sel = -1; this.set('pick'); } }
    else if (this.st === 'run') { if (t > .3) { const k = this.b[this.sel].k; if (k === 'best') { this.set('snipe'); } else { sfx('scan'); this.set('scan'); } } }
    else if (this.st === 'scan') { if (t > .42) { const b = this.b[this.sel]; if (b.k === 'low') { this.set('low'); sfx('ok'); } else { b.st = 1; sfx('bad'); shake(5); const d = DEFECT[b.k], p = this.pos(b.i); let w = d[0][0]; if (b.k === 'seat' && this.seatN++) w = d[0][1]; float(w, clamp(p.x, 96, 294), p.y - 62, { size: 23, fill: d[1], life: 1.25 }); logEv('badbike', b.k); this.set('bad'); } } }
    else if (this.st === 'bad') { if (t > D(.62, .5)) { this.sel = -1; this.set('pick'); } }
    else if (this.st === 'snipe') {
      if (this.q === 22) { sfx('scan'); } if (this.q === 34) { stamp('慢了 0.3 秒', { size: 56, fill: '#ff5a5f', life: 1.35, y: .44 }); sfx('crash'); shake(12); G.freeze = 6; } if (this.q === 52) { addStar('就差一个拇指'); this.b[this.sel].st = 2; } if (this.q === D(94, 84)) { this.sn = 1; hint('', '就剩坐垫最低那辆了，点它'); this.sel = -1; this.idle = 0; this.set('pick'); G.mission = '就剩它了'; }
    } else if (this.st === 'low') { if (this.q === 26) { stamp('坐垫卡在最低', { size: 38, life: 1.05, y: .44, fill: '#ffd23f', sub: '拔不上来，别拔了' }); sfx('bad'); } if (t > D(1.25, 1.1)) { G.clock = Math.max(G.clock, 518); go('ride'); } }
  },
};

/* ── 2b 左右交替点来蹬车；过坎要松手 ── */
const RD = 88, BUMPS = [22, 46, 71], PASSERS = [[9, 1.5, '晨跑大爷', '72 岁，配速 5 分', 2], [17, -1.5, '遛狗阿姨', '狗在遛她', 5], [33, 1.5, '踩滑板的实习生', '还没转正', 4], [41, -1.3, '跑车', '300 万，时速 0', -1], [55, 1.5, '外卖小哥', '还剩 2 分钟', 9], [62, -1.5, '送娃电动车', '娃在写作业', 7], [80, 1.4, '隔壁公司的', '手速 Lv.99', 6]];
scenes.ride = {
  enter() { G.mode = 'ride'; G.mission = '超过所有人'; hint('骑起来', '左右交替点着蹬，遇到坎就松手'); this.d = 0; this.v = 3.2; this.last = 0; this.ph = 0; this.pht = 0; this.tapAt = -99; this.up = 0; this.upv = 0; this.bi = 0; this.pi = 0; this.rot = 0; this.btn = [0, 0]; this.won = 0; this.taps = 0; },
  upd() {
    G.clock += .62 / 60; if (G.clock >= LATE) return go('fail', 'late');
    for (const p of In.taps) { const s = p.x < W / 2 ? -1 : 1; this.btn[s < 0 ? 0 : 1] = 1; this.tapAt = G.k; if (s !== this.last) { this.last = s; this.v = Math.min(12.5, this.v + .95); this.pht += Math.PI; G.stat.knee++; if (++this.taps === 8) unhint(); sfx('ped'); if (G.stat.knee % 9 === 0) float('膝盖撞下巴 ×' + G.stat.knee, W / 2 + s * 90, HY + 96, { size: 17, fill: '#ffd23f', life: .8 }); } else { sfx('miss'); float('蹬空了，换一边', W / 2, Z.b - 40, { size: 17, life: .6 }); } }
    this.ph = lerp(this.ph, this.pht, .3); this.v += (2.6 - this.v) * .0145; this.d += this.v / 60; this.btn[0] *= .85; this.btn[1] *= .85; this.rot = lerp(this.rot, Math.sin(this.ph) * .07, .2);
    if (this.up > 0 || this.upv > 0) { this.upv -= 900 / 60; this.up = Math.max(0, this.up + this.upv / 60); if (!this.up) { this.upv = 0; shake(7); sfx('step'); } }
    const b = BUMPS[this.bi];
    if (b !== undefined && this.d >= b) { this.bi++; if (G.k - this.tapAt < 18) { this.upv = 430; this.v *= .72; const p = pj(0, 1.5, PZ); burst(p[0], p[1], 14, ['#fff', '#ffd23f']); loseFood(p[0], p[1]); if (!foodLeft()) return go('fail', 'food'); } else { this.upv = 130; float(['稳！', '屁股离座成功', '减震全靠腰'][this.bi - 1], W / 2, HY + 90, { size: 26, fill: '#8ff0c0' }); sfx('ok'); } logEv('bump', G.k - this.tapAt); }
    const q = PASSERS[this.pi]; if (q && this.d >= q[0]) { this.pi++; G.stat.pass++; float('超过 ' + q[2], W / 2 - Math.sign(q[1]) * 70, HY + 60, { size: 18, life: .9 }); sfx('whoosh'); }
    if (this.d >= RD && !this.won) { this.won = G.k; stamp('全超了', { size: 64, sub: '代价是膝盖和下巴', life: 1.1, y: .4 }); sfx('win'); } if (this.won && G.k - this.won > D(50, 44)) { G.clock = Math.max(G.clock, 526); clearLevel(2); go('lobby'); }
  },
};

/* ───────── 第三关 抢电梯 + 暴走爬楼 ───────── */
const LX = [68, 195, 322];
scenes.lobby = {
  enter() { G.level = 3; G.hud = true; G.mode = 'lobby'; G.mission = '抢一部电梯'; hint('第三关　抢电梯', '看楼层灯，点最先到的那部'); if (!foodLeft()) G.food = [1, 1, 1]; this.round = 0; this.dead = [0, 0, 0]; this.px = W / 2; this.near = 0; this.start(); },
  start() {
    this.round++; this.st = 'watch'; this.q = 0; this.sel = -1; this.wrong = 0; const al = [0, 1, 2].filter(i => !this.dead[i]);
    this.win = G.demo ? [0, 2, 1][this.round - 1] : al[Math.floor(rnd() * al.length)]; this.T = [D(2.9, 2.45), D(2.4, 1.9), .6][this.round - 1]; if (this.round === 2) hint('', '还剩两部，再猜一次'); if (this.round === 3) hint('', '最后一部，这回总行了吧');
    this.lift = [0, 1, 2].map(i => { if (this.dead[i]) return { dead: 1, f: 0 }; if (i === this.win) return { f: this.round === 3 ? 4 : 15 + Math.floor(rnd() * 5), win: 1 }; return rnd() < .5 ? { f: 2 + Math.floor(rnd() * 3), stuck: 1 } : { f: 7, up: 1 }; }); this.lift.forEach(l => l.f0 = l.f);
  },
  upd() {
    this.q++; const t = this.q / 60; G.clock += .4 / 60; if (G.clock >= LATE) return go('fail', 'late'); const tx = this.sel >= 0 ? LX[this.sel] : W / 2; this.px = lerp(this.px, tx, .17); this.near = lerp(this.near, this.sel >= 0 ? 1 : 0, .15);
    if (this.st === 'watch') {
      for (const l of this.lift) { if (l.win) l.f = Math.max(1, l.f0 - (l.f0 - 1) * t / this.T); else if (l.up) l.f = t < .9 ? 7 - t * 3 : 4.3 + (t - .9) * 2.5; }
      for (const p of In.taps) { const i = p.x < 130 ? 0 : p.x < 260 ? 1 : 2; if (p.y > 120 && !this.dead[i] && i !== this.sel) { this.sel = i; unhint(); sfx('tap'); logEv('pick', i); } }
      if (this.round === 3 && t >= this.T) { if (!this.opened) { this.opened = 1; sfx('ding'); float('空的！空的！', LX[this.win], HY + 10, { size: 25, fill: '#8ff0c0' }); } if (this.sel === this.win || t > 3.4) { this.sel = this.win; this.st = 'boss'; this.q = 0; unhint(); fx.floats.length = 0; } return; }
      if (this.round < 3 && t >= this.T) { sfx('ding'); if (this.sel !== this.win) { const none = this.sel < 0; this.wrong = 1; const x = this.px; this.sel = this.win; float(none ? '发呆了！快追' : '押错了！快追', W / 2, HY + 236, { size: 24, fill: '#ffb26b' }); loseFood(x, HY + 200); if (!foodLeft()) return go('fail', 'food'); } else float('猜对了！', LX[this.win], HY + 10, { size: 25, fill: '#8ff0c0', life: .5 }); this.st = 'gag'; this.q = 0; unhint(); }
    } else if (this.st === 'gag') {
      if (this.q === 28 && this.round === 2) sfx('whoosh'); if (this.q === 72) { addStar(this.round === 1 ? '纸箱比人先上班' : '每一层都停'); shake(4); } if (this.round === 2 && this.q > 44 && this.q < 84 && this.q % 5 === 0) sfx('tap');
      if (this.q === (this.round === 1 ? D(98, 86) : D(106, 94))) { this.dead[this.win] = this.round; this.start(); }
    } else if (this.st === 'boss') { if (this.q === D(104, 122)) { addStar('门在面前合上'); shake(6); } if (this.q === D(126, 144)) { G.clock = Math.max(G.clock, 536); go('rage'); } }
  },
};

/* 七星满：暴走 */
scenes.rage = {
  enter() { G.mode = 'none'; G.mission = '？？？'; },
  upd() { if (at(.35)) { sfx('rage'); } if (at(.9)) { stamp('暴走模式', { size: 74, fill: '#ffd23f', life: 1.35, top: 1, sub: '七颗委屈星已集满' }); shake(16); G.flash = .8; G.mode = 'rage'; } if (G.t > .9 && G.k % 6 === 0) shake(5); if (at(D(2, 1.75))) go('stairs'); },
};

/* 二十八层楼梯，狂点 */
const SIGHTS = [[5, -1, 'gym'], [9, 1, 'lift1'], [14, -1, 'lift2'], [19, 1, 'dev'], [24, -1, 'boss']];
scenes.stairs = {
  enter() { G.mode = 'rage'; G.mission = '爬到 28 楼'; G.showSec = true; hint('没电梯了，爬！', '狂点屏幕，爬上 28 楼'); this.f = 1; this.v = 0; this.ph = 0; this.pht = 0; this.si = 0; this.n = 0; this.c0 = G.clock; this.lim = 18; this.pop = 0; },
  upd() {
    /* 钟先快后慢：最后一分钟越拖越长，才有赛跑的感觉 */ G.clock = LATE - (LATE - this.c0) * Math.pow(Math.max(0, 1 - G.t / this.lim), 3); if (G.t >= this.lim) return go('fail', 'late'); const need = (28 - this.f) / Math.max(.5, this.lim - G.t);
    for (const p of In.taps) { if (++this.n === 8) unhint(); this.pop = 1; this.v = Math.min(3.5, this.v + (this.v < Math.max(need * 1.12, 1.7) ? .74 : .6) * (1 + Math.min(4, G.help || 0) * .14)); this.pht += Math.PI; sfx('step'); shake(2.5); burst(W / 2 + (this.n % 2 ? -20 : 20), HY + 310, 3, ['#ffd23f', '#ff7b1c'], 160); }
    this.v *= .975; this.pop *= .85; this.f += this.v / 60; this.ph = lerp(this.ph, this.pht, .35); const s = SIGHTS[this.si]; if (s && this.f > s[0] - 2.2) { this.si++; float({ gym: '教练：办卡吗？', lift1: '纸箱还在搬', lift2: '外卖员：又是你', dev: '加班的还没下班', boss: '领导卡在 24 楼' }[s[2]], W / 2 - s[1] * 30, HY + 30, { size: 22, life: 1.25 }); sfx('pop'); if (s[2] === 'boss') sfx('ding'); }
    if (this.f >= 28) { G.stat.time = G.playTicks / 60; clearLevel(3); go('end'); }
  },
};

/* ───────── 结局 ───────── */
const clockStr = (sec) => { const m = Math.min(G.clock, 599), h = Math.floor(m / 60), a = Math.floor(m % 60), s = Math.floor(m * 60 % 60), p = v => String(v).padStart(2, '0'); return p(h) + ':' + p(a) + (sec ? ':' + p(s) : ''); };
scenes.end = {
  enter() { G.mode = 'none'; G.mission = '冲进会议室'; G.showSec = false; this.best = G.food.indexOf(1); this.left = foodLeft(); this.fin = 0; this.P = D(2.65, 2.25); this.E = D(4.9, 4.2); this.F = D(8.1, 7.35); },
  upd() {
    if (at(.45)) { sfx('crash'); shake(20); G.flash = 1; burst(W / 2, HY + 60, 30, ['#c79a68', '#e9c79b', '#fff'], 420); G.mission = '打卡'; } if (at(.95)) { stamp('打卡成功', { size: 66, fill: '#8ff0c0', life: 1.5, top: 1, sub: clockStr(1) + '  全公司第一名' }); sfx('win'); }
    if (at(this.P + .1)) { sfx('buzz'); } if (at(this.E)) { G.mode = 'calm'; G.mission = '吃早饭'; } const b = [1, 1.6, 2.2].map(v => this.E + v); b.forEach((s, i) => { if (at(s)) { sfx('bite'); burst(W / 2, HY + 108, 7, ['#fff7ea', '#ffdf9a', '#5c9a4a'], 130); float(['嗯……', '还是热的', '好吃！'][i], W / 2 + (i - 1) * 84, HY + 30, { size: 20, fill: '#fff' }); } });
    for (let i = 0; i < 7; i++) if (at(this.E + .8 + i * .22)) { G.stars = 6 - i; G.starPop = .7; sfx('ok'); } if (at(this.E + 2.4)) float('委屈值已清零', W, Z.t + 92, { size: 22, fill: '#ffd23f', vy: 12, life: 1.4 });
    if (at(this.F)) { this.fin = 1; G.hud = false; logEv('finish', { clock: clockStr(1), food: G.food.slice(), stars: G.stars, playSec: +(G.playTicks / 60).toFixed(2) }); sfx('win'); if (!G.demo) { btn(Z.l, Z.b - 98, 268, 54, '再上一天班', () => { G.playTicks = 0; newRun(1); go('intro'); }, { size: 24 }); btn(Z.l, Z.b - 37, 268, 37, '回首页', () => go('title'), { col: '#fff', size: 16 }); } }
  },
};
scenes.fail = {
  enter(kind) { this.kind = kind; this.lv = G.level; G.failAt = kind === 'late' ? G.level : 0; G.mode = 'none'; G.mission = kind === 'late' ? '假装没迟到' : '找早餐'; G.clock = kind === 'late' ? LATE : G.clock;fx.hint = null; logEv('fail', kind); },
  upd() { if (at(.2)) { sfx(this.kind === 'late' ? 'bad' : 'growl'); shake(8); } if (at(.9)) sfx('sad'); if (this.kind === 'late' && at(1.5)) sfx('buzz'); if (at(1.9)) { const n = this.lv; btn(Z.l, Z.b - 98, 268, 54, '从第' + '一二三'[n - 1] + '关接着来', () => { newRun(n); go(['walk', 'flyer', 'lobby'][n - 1]); }, { size: 23 }); btn(Z.l, Z.b - 37, 268, 37, '回首页', () => go('title'), { col: '#fff', size: 16 }); } },
};

/* 一步 = 1/60 秒 */
function tickFx() {
  const d = 1 / 60; for (const f of fx.floats) { f.t += d; f.y += f.vy * d; f.vy *= .97; } for (let i = fx.floats.length; i--;) if (fx.floats[i].t > fx.floats[i].life) fx.floats.splice(i, 1);
  for (const p of fx.parts) { p.t += d; p.x += p.vx * d; p.y += p.vy * d; p.vy += p.g * d; } for (let i = fx.parts.length; i--;) if (fx.parts[i].t > fx.parts[i].life) fx.parts.splice(i, 1);
  if (fx.stamp && (fx.stamp.t += d) > fx.stamp.life) fx.stamp = null; if (fx.splat && (fx.splat.t += d) > 1.35) fx.splat = null;
  const h = fx.hint; if (h) { h.t += d; if (h.out && (h.out += d) > .3) fx.hint = null; }
  G.shake *= .88; G.flash *= .85; G.starPop *= .92; for (let i = 0; i < 3; i++) G.foodPop[i] *= .9;
}
function hitBtn() { for (const p of In.taps) { const b = G.btns.find(b => p.x > b.x - 3 && p.x < b.x + b.w + 3 && p.y > b.y - 3 && p.y < b.y + b.h + 6); if (b) { sfx('ok'); In.clear(); b.fn(); return true; } } }
function step() {
  if (G.paused) { hitBtn(); In.clear(); return; }
  G.tick++; if (G.name !== 'title' && !G.scene.fin && G.name !== 'fail') G.playTicks++; if (G.demo) Bot.step(); else if (G.sfx.length > 400) { G.sfx.length = 0; if (G.log.length > 400) G.log.splice(0, 200); }
  tickFx(); if (G.btns.length && hitBtn()) return;
  if (G.freeze > 0) { G.freeze--; return; }                // 顿帧时手指动作留到下一步，不会丢
  G.k++; G.t = G.k / 60; G.scene.upd(); In.clear();
}

function startDemo() { In.reset(); G.tick = 0; G.log = []; G.sfx = []; G.demo = true; G.paused = 0; G.playTicks = 0; seed(812); G.failAt = G.help = 0; newRun(1); Bot.reset(); go('intro'); }
/* 演示的手指。只看这一场戏走到第几步，不看真实时间，所以每次都一样 */
const Bot = {
  id: 'bot', dn: 0, x: W / 2, y: 640, next: 0, sd: -1, show: 0, rel: 0,
  reset() { this.dn = 0; this.x = W / 2; this.y = H - 130; this.next = 0; this.sd = -1; this.show = 0; this.rel = 0; this.g = this.w = 0; },
  press(x, y) { if (this.dn) this.up(); In.down(this.id, x, y); this.dn = 1; this.x = x; this.y = y; this.show = 40; }, to(x, y) { In.move(this.id, x, y); this.x = x; this.y = y; this.show = 40; }, up() { In.up(this.id); this.dn = 0; },
  tap(x, y) { this.press(x, y); this.rel = 4; },
  step() {
    const S = G.scene, n = G.name, k = G.k; if (this.show) this.show--; if (this.rel && !--this.rel) this.up();
    if (n === 'walk') {
      if (!this.dn) this.press(W / 2, H - 130); const nx = S.n.find(b => !b.done && b.T - G.t < 1.05 && b.T - G.t > -.1); let g = 0; if (nx) { const d = nx.T - G.t, i = S.n.indexOf(nx); const safe = nx.x ? -Math.sign(nx.x) * 1.2 : -nx.s * 1.15; g = i === 3 ? (d > .42 ? -1.1 : .7) : safe; this.g = g; } else g = this.g || 0;
      const e = clamp((g - S.tx) / .0165, -15, 15); if (Math.abs(e) > 1) this.to(clamp(this.x + e, -400, 800), this.y);
    } else if (n === 'train') { if (k === 2 && this.dn) this.up(); if (k === 86) this.press(W / 2, H - 120); if (k > 86 && k < 150) this.to(W / 2 + Math.sin((k - 86) * .09) * 90, this.y); if (k === 152) this.up(); }
    else if (n === 'surge') { if (k > 28 && k < 114) { const c = (k - 28) % 17; if (c === 1) this.press(90, H - 210); else if (c < 14) this.to(90 + c * 17, H - 210 - c * 5); else if (c === 14) this.up(); } if (k === 114) this.up(); }
    else if (n === 'bikes') {
      if (S.st !== 'pick' || k < 34) return; this.w = (this.w || 0) + 1; if (this.w < (S.sn ? 16 : 7)) return; const want = S.sn ? 'low' : !S.b.some(b => b.st === 1) ? 'seat' : 'best', b = S.b.find(b => b.k === want && !b.st); if (b) { const p = S.pos(b.i); this.tap(p.x + 8, p.y - 30); this.w = 0; }
    } else if (n === 'ride') { const b = BUMPS[S.bi], gap = b === undefined ? 99 : (b - S.d) / S.v; if (k > 10 && !S.won && k >= this.next && !(gap < .5 && S.bi !== 1)) { this.sd = -S.last || -1; this.tap(W / 2 + this.sd * 62, H - 76); this.next = k + 7; } if (k < 3) this.next = 0; }
    else if (n === 'lobby') { if (S.st === 'watch') { if (S.q === (S.round === 1 ? 56 : 34) && S.round < 3) this.tap(LX[S.round === 1 ? 1 : 1], HY + 90); if (S.q === (S.round === 1 ? 106 : 82) && S.round < 3) this.tap(LX[S.win], HY + 90); if (S.round === 3 && S.q === 52) this.tap(LX[S.win], HY + 90); } }
    else if (n === 'stairs') { if (k > 6 && k % 6 === 0) { this.sd = -this.sd; this.tap(W / 2 + this.sd * 30, H - 230); } }
  }
};

if (typeof module !== 'undefined') module.exports = { G, In, fx, Bot, scenes, step, setSize, startDemo, startLevel, newRun, go, pause, seed, Z, zr, BUMPS, LX, RD, LATE, foodLeft, clockStr, W, getH: () => H, getHY: () => HY };
