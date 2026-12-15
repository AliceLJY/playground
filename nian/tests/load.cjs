// Loads nian/index.html's one script into a stub DOM in Node, so the tests use the same code the page runs.
// The three level rules (CoreA, CoreB, CoreC) come out as globals of that context; the page's own state is window.G.
// Touch is simulated by calling the canvas's real pointer listeners with pointerType 'touch'.
// Audio is optional: a fake AudioContext whose clock is the fake frame clock, or none at all.
const fs = require('fs'), vm = require('vm'), path = require('path');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const SCRIPTS = [...HTML.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);

function page({ audio = true, latency = 0, width = 390, height = 664 } = {}) {
  const mk = id => ({
    id, style: {}, classList: { add() {}, remove() {} }, textContent: '', innerHTML: '', _h: {},
    addEventListener(t, f) { (this._h[t] = this._h[t] || []).push(f); }, setPointerCapture() {}, getBoundingClientRect: () => ({ top: 0, bottom: 29, left: 0, right: 0 }),
    getContext: () => new Proxy({}, { get: (t, k) => k in t ? t[k] : /^create(Linear|Radial)Gradient$/.test(k) ? (() => ({ addColorStop() {} })) : (() => {}), set: (t, k, v) => { t[k] = v; return true; } }),
    width: 0, height: 0,
  });
  const els = {}; for (const id of ['c', 'over', 'again', 'tip', 'rows', 'tot']) els[id] = mk(id);
  let now = 0, raf = null, started = 0, stopped = 0; const errors = [], sources = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
  // a source remembers when it starts and the last time it was told to stop, so a test can ask what is still sounding
  const node = () => { const n = { connect() {}, start(w) { started++; n.from = w || 0; sources.push(n); }, stop(w) { stopped++; n.to = w || 0; }, frequency: param(), gain: param(), Q: param(),
    threshold: param(), ratio: param(), knee: param(), attack: param(), release: param(), type: '', buffer: null }; return n; };
  // the audio clock follows the frame clock while running and stands still while suspended, as a real context does
  let ac = null; const docH = {};
  class AC {
    constructor() { this.state = 'running'; this.sampleRate = 8000; this.destination = {}; this.outputLatency = latency; this._off = 0; this._held = null; ac = this; }
    get currentTime() { return this._held != null ? this._held : now / 1000 - this._off; }
    suspend() { if (this.state === 'running') { this._held = this.currentTime; this.state = 'suspended'; } }
    resume() { if (this.state !== 'running') { this._off = now / 1000 - this._held; this._held = null; this.state = 'running'; } }
    createDynamicsCompressor() { return node(); } createGain() { return node(); } createOscillator() { return node(); }
    createBiquadFilter() { return node(); } createBufferSource() { return node(); }
    createBuffer(c, l) { return { getChannelData: () => new Float32Array(l) }; }
  }
  const win = {
    innerWidth: width, innerHeight: height, devicePixelRatio: 3, addEventListener() {}, performance: { now: () => now },
    requestAnimationFrame: f => { raf = f; }, document: { hidden: false, getElementById: id => els[id], addEventListener(t, f) { (docH[t] = docH[t] || []).push(f); } },
    navigator: { vibrate() {} }, setTimeout: f => f(), Math, console,
  };
  if (audio) win.AudioContext = AC;
  win.window = win; win.self = win;
  const ctx = vm.createContext(win);
  for (const sc of SCRIPTS) vm.runInContext(sc, ctx);
  // logical width is 360; this viewport is letterboxed by its own scale
  const S = Math.min(width / 360, height / 600);
  const fire = (type, x, y, id = 7) => { for (const f of els.c._h[type] || []) f({ type, clientX: x * S, clientY: y * S, pointerId: id, pointerType: 'touch', preventDefault() {} }); };
  const frame = (ms = 1000 / 60) => { now += ms; const f = raf; raf = null; if (!f) return; try { f(now); } catch (e) { errors.push(e.stack); } };
  return { ctx, G: ctx.G, els, fire, frame, errors, started: () => started, stopped: () => stopped, sounding: () => { const t = ac ? ac.currentTime : now / 1000; return sources.filter(n => n.from <= t + 0.01 && n.to > t).length; }, now: () => now,
    sources: () => { const t = ac ? ac.currentTime : now / 1000; return sources.map(n => ({ type: n.type, from: n.from, on: n.to > t })); },   // every source started so far: oscillator type, start time, still sounding
    ac: () => ac, hide: v => { win.document.hidden = v; for (const f of docH.visibilitychange || []) f({ type: 'visibilitychange' }); }, wait: ms => { now += ms; } };
}

// the rules only, for the bots: one stub page is enough
let cores = null;
function rules() { if (!cores) { const p = page({ audio: false }); cores = { CoreA: p.ctx.CoreA, CoreB: p.ctx.CoreB, CoreC: p.ctx.CoreC }; } return cores; }

module.exports = { page, rules, SCRIPTS };
