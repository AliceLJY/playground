'use strict';
/* 声音全部现场合成，没有音频文件。手机要先碰一下屏幕才会响；静音时每件事都另有画面和飘字。*/
const Snd = { ac: null, out: null, nb: null, mute: false, step: 0, r: 7 };
const jit = () => { Snd.r = (Snd.r * 16807) % 2147483647; return 1 + (Snd.r / 2147483647 - .5) * .12; };   // 每次音高偏一点，连点不像机枪；不占用规则的随机数
function audioOn() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try { if (!Snd.ac) { Snd.ac = new AC(); const k = Snd.ac.createDynamicsCompressor(); Snd.out = Snd.ac.createGain(); Snd.out.gain.value = .55; Snd.out.connect(k); k.connect(Snd.ac.destination); } if (Snd.ac.state !== 'running') { const p = Snd.ac.resume(); p && p.catch && p.catch(() => {}); } } catch (e) { Snd.ac = null; }
}
const live = () => Snd.ac && !Snd.mute && Snd.ac.state === 'running';
function tone(f, d, type = 'square', v = .12, f2 = 0, delay = 0) {
  if (!live()) return; const a = Snd.ac, t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g); g.connect(Snd.out); o.start(t); o.stop(t + d + .02);
}
function noise(d, v = .2, fq = 1200, delay = 0, type = 'lowpass') {
  if (!live()) return; const a = Snd.ac; if (!Snd.nb) { Snd.nb = a.createBuffer(1, a.sampleRate, a.sampleRate); const b = Snd.nb.getChannelData(0); let r = 7; for (let i = 0; i < b.length; i++) { r = (r * 16807) % 2147483647; b[i] = r / 1073741823 - 1; } }
  const t = a.currentTime + delay, s = a.createBufferSource(), g = a.createGain(), fl = a.createBiquadFilter(); s.buffer = Snd.nb; fl.type = type; fl.frequency.value = fq; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(fl); fl.connect(g); g.connect(Snd.out); s.start(t); s.stop(t + d + .02);
}
const seq = (L, d, type, v, gap) => L.forEach((f, i) => tone(f, d, type, v, 0, i * gap));
const SFX = {
  tap: k => tone(620 * k, .05, 'triangle', .14), ok: k => { tone(660 * k, .07, 'triangle', .18); tone(990 * k, .11, 'triangle', .18, 0, .06); }, whoosh: k => { noise(.2, .22, 1500 * k, 0, 'bandpass'); tone(300 * k, .14, 'sine', .05, 700); },
  hit: k => { noise(.18, .55, 800); tone(210 * k, .26, 'sawtooth', .22, 48); tone(920 * k, .2, 'square', .06, 190, .05); }, star: () => { seq([392, 370, 349, 311], .17, 'triangle', .2, .09); tone(1568, .25, 'sine', .06, 0, .36); },
  door: () => { seq([988, 784, 988, 784], .1, 'sine', .14, .12); noise(.4, .12, 500, .3); }, ding: () => { tone(1046, .6, 'sine', .24); tone(1318, .7, 'sine', .16, 0, .16); }, scan: k => { tone(1480 * k, .07, 'square', .07); tone(1976 * k, .1, 'square', .07, 0, .08); },
  bad: () => { tone(196, .14, 'square', .1, 180); tone(147, .24, 'square', .1, 120, .14); }, train: () => { noise(1.1, .32, 420); tone(62, 1, 'sawtooth', .12, 118); tone(1900, .7, 'sine', .03, 900, .3); }, ped: k => { tone(170 * k, .07, 'triangle', .26, 88); noise(.03, .08, 3200); },
  miss: k => tone(120 * k, .09, 'square', .07, 90), step: k => { noise(.05, .24, 600 * k); tone(105 * k, .06, 'sine', .22, 60); }, rage: () => { tone(70, 1, 'sawtooth', .24, 440); tone(105, 1, 'sawtooth', .12, 660); noise(1, .28, 1800); seq([440, 554, 659, 880], .16, 'square', .09, .1); },
  crash: () => { noise(.8, .75, 1600); noise(.25, .4, 4200, 0, 'highpass'); tone(130, .55, 'sawtooth', .28, 32); }, buzz: () => { tone(155, .2, 'square', .1); tone(155, .2, 'square', .1, 0, .28); tone(1318, .09, 'sine', .1, 0, .02); tone(1760, .12, 'sine', .1, 0, .12); },
  bite: k => { noise(.09, .34, 2400 * k); tone(320 * k, .07, 'triangle', .14, 190); }, pop: k => tone(460 * k, .1, 'sine', .22, 980), win: () => { seq([523, 659, 784, 1046, 1318], .2, 'square', .08, .09); seq([262, 330, 392, 523], .22, 'triangle', .16, .09); }, sad: () => seq([330, 311, 294, 220], .32, 'triangle', .2, .24), growl: () => { tone(92, .9, 'sawtooth', .16, 52); tone(74, 1, 'sine', .22, 46, .1); }
};
const BGM = {   // n 每几步走一格；b 低音，m 旋律，k 鼓（1 底鼓 2 军鼓 3 踩镲）
  walk: { n: 9, b: [131, 0, 196, 0, 147, 0, 196, 0, 165, 0, 196, 0, 147, 0, 196, 98], m: [523, 0, 0, 587, 659, 0, 523, 0, 440, 0, 0, 494, 523, 0, 392, 0, 523, 0, 0, 587, 659, 0, 784, 0, 880, 0, 784, 659, 587, 0, 0, 0], k: [1, 3, 2, 3] },
  ride: { n: 7, b: [147, 147, 220, 0, 147, 147, 220, 0, 131, 131, 196, 0, 165, 165, 247, 0], m: [587, 0, 740, 880, 0, 740, 587, 0, 523, 0, 659, 784, 0, 659, 740, 0, 587, 0, 740, 988, 0, 880, 740, 0, 784, 0, 659, 523, 0, 587, 0, 0], k: [1, 3, 2, 3, 1, 1, 2, 3] },
  lobby: { n: 11, b: [110, 0, 0, 0, 104, 0, 0, 0, 98, 0, 0, 0, 104, 0, 0, 0], m: [440, 0, 415, 0, 0, 0, 392, 0, 0, 0, 370, 0, 415, 0, 0, 0], k: [3, 0, 3, 0] },
  rage: { n: 5, b: [110, 110, 220, 110, 131, 110, 220, 165, 110, 110, 220, 110, 98, 98, 196, 104], m: [880, 0, 0, 784, 880, 0, 1046, 0, 880, 0, 0, 784, 659, 0, 698, 0, 880, 0, 0, 784, 880, 0, 1175, 0, 1046, 0, 988, 0, 880, 784, 698, 659], k: [1, 3, 2, 3] },
  calm: { n: 14, b: [131, 0, 0, 0, 165, 0, 0, 0, 175, 0, 0, 0, 196, 0, 0, 0], m: [659, 0, 784, 0, 659, 0, 587, 0, 523, 0, 440, 0, 523, 0, 0, 0], k: [0] }
};
function bgmTick() {
  const b = BGM[G.mode]; if (!b || !live() || G.paused || G.tick % b.n) return; const i = Snd.step++, B = b.b[i % b.b.length], M = b.m[i % b.m.length], K = b.k[i % b.k.length];
  if (B) tone(B, .15, 'triangle', .17); if (M) { tone(M, .13, 'square', .026); tone(M * 2, .1, 'sine', .014); } if (K === 1) tone(120, .1, 'sine', .28, 42); if (K === 2) noise(.08, .12, 2200, 0, 'bandpass'); if (K === 3) noise(.03, .05, 7000, 0, 'highpass');
}
G.onSfx = n => { if (live() && SFX[n]) SFX[n](jit()); };
