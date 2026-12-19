// 碎碎平安 · 闯关版 · every thing is drawn in code: flat fills, one thick ink outline, a hard offset shadow.
// draw(ctx, it, R, t): ctx is already moved to the thing's centre; R = its radius in CSS px; t = seconds.
export const INK = '#2b2747';
export const PAL = {
  bg0: '#fff7ec', bg1: '#ffe9f1', bg2: '#e6f4ff', red: '#f25c54', red2: '#d8403a', gold: '#ffc94a', gold2: '#f3a712',
  cream: '#fffaf0', paper: '#fffdf7', kraft: '#e8b06a', kraft2: '#c98a44', blue: '#6cb4ff', blue2: '#3f86e6',
  green: '#7fd6a8', green2: '#4fb784', pink: '#ffb3c7', pink2: '#ff8aa8', grey: '#cfcbe0', grey2: '#a6a1bf', iron: '#545b70', iron2: '#3a3f52',
};

let LW = 3;
function lw(R) { LW = Math.max(2.2, Math.min(5, R * 0.085)); return LW; }

// Fill and outline one path, with a hard shadow under it (shadow drawn first).
function shape(ctx, path, fill, { shadow = true, stroke = INK, width } = {}) {
  if (shadow) {
    ctx.save(); ctx.translate(LW * 0.9, LW * 1.1); ctx.beginPath(); path(ctx);
    ctx.fillStyle = 'rgba(43,39,71,.16)'; ctx.fill(); ctx.restore();
  }
  ctx.beginPath(); path(ctx);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = width || LW; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
}
function line(ctx, pts, width, color = INK) {
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.lineWidth = width || LW; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
}
const rr = (x, y, w, h, r) => (c) => { c.roundRect(x, y, w, h, r); };
const ell = (x, y, a, b) => (c) => { c.ellipse(x, y, a, b, 0, 0, Math.PI * 2); };
function shine(ctx, x, y, w, h) { // the little white highlight stroke every shiny thing gets
  ctx.beginPath(); ctx.moveTo(x, y + h); ctx.quadraticCurveTo(x, y, x + w, y);
  ctx.lineWidth = LW * 0.9; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineCap = 'round'; ctx.stroke();
}
function text(ctx, s, x, y, size, color = INK, weight = 800, max) {
  ctx.font = `${weight} ${size}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  if (max) { const m = ctx.measureText(s).width; if (m > max) ctx.font = `${weight} ${size * max / m}px "PingFang SC","Microsoft YaHei",system-ui,sans-serif`; }
  ctx.fillText(s, x, y);
}
function face(ctx, x, y, s, mood = 'meh') { // tiny grumpy faces on the clutter: two dots and a mouth
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(x - s, y, s * 0.32, 0, 7); ctx.arc(x + s, y, s * 0.32, 0, 7); ctx.fill();
  ctx.beginPath();
  if (mood === 'meh') { ctx.moveTo(x - s * 0.45, y + s * 0.8); ctx.lineTo(x + s * 0.45, y + s * 0.8); }
  else { ctx.arc(x, y + s * 1.15, s * 0.5, Math.PI * 1.15, Math.PI * 1.85); }
  ctx.lineWidth = LW * 0.7; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke();
}

// Seeded crack lines grow with damage taken (0..1).
function cracks(ctx, it, R, f) {
  if (f <= 0) return;
  let a = (it.id * 2654435761) >>> 0;
  const r = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  const n = Math.ceil(f * 5);
  ctx.save();
  for (let i = 0; i < n; i++) {
    const an = r() * 6.28; let x = Math.cos(an) * R * 0.15, y = Math.sin(an) * R * 0.15;
    ctx.beginPath(); ctx.moveTo(x, y);
    const steps = 3 + Math.floor(r() * 2);
    for (let s = 0; s < steps; s++) { const d = R * (0.18 + r() * 0.2); const b = an + (r() - 0.5) * 1.2; x += Math.cos(b) * d; y += Math.sin(b) * d; ctx.lineTo(x, y); }
    ctx.lineWidth = LW * 0.75; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  }
  ctx.restore();
}

const ART = {
  box(ctx, R) {
    shape(ctx, rr(-R * 0.85, -R * 0.55, R * 1.7, R * 1.35, R * 0.12), PAL.kraft);
    shape(ctx, (c) => { c.moveTo(-R * 0.85, -R * 0.55); c.lineTo(-R * 1.0, -R * 0.95); c.lineTo(-R * 0.05, -R * 0.82); c.lineTo(0, -R * 0.55); c.closePath(); }, '#f2c486', { shadow: false });
    shape(ctx, (c) => { c.moveTo(R * 0.85, -R * 0.55); c.lineTo(R * 1.0, -R * 0.9); c.lineTo(R * 0.08, -R * 0.82); c.lineTo(0, -R * 0.55); c.closePath(); }, '#f2c486', { shadow: false });
    shape(ctx, rr(-R * 0.16, -R * 0.55, R * 0.32, R * 1.35, 2), 'rgba(255,240,200,.9)', { shadow: false, width: LW * 0.6 });
    face(ctx, 0, R * 0.25, R * 0.16);
  },
  bottle(ctx, R) {
    shape(ctx, (c) => { c.moveTo(-R * 0.18, -R); c.lineTo(R * 0.18, -R); c.lineTo(R * 0.2, -R * 0.45); c.quadraticCurveTo(R * 0.55, -R * 0.3, R * 0.55, R * 0.05); c.lineTo(R * 0.55, R * 0.82); c.quadraticCurveTo(R * 0.55, R * 0.98, R * 0.38, R * 0.98); c.lineTo(-R * 0.38, R * 0.98); c.quadraticCurveTo(-R * 0.55, R * 0.98, -R * 0.55, R * 0.82); c.lineTo(-R * 0.55, R * 0.05); c.quadraticCurveTo(-R * 0.55, -R * 0.3, -R * 0.2, -R * 0.45); c.closePath(); }, PAL.green);
    shape(ctx, rr(-R * 0.55, R * 0.12, R * 1.1, R * 0.46, 2), PAL.cream, { shadow: false, width: LW * 0.7 });
    text(ctx, '空', 0, R * 0.36, R * 0.34);
    shine(ctx, -R * 0.36, -R * 0.12, R * 0.12, R * 0.45);
  },
  mug(ctx, R) {
    shape(ctx, (c) => { c.arc(R * 0.62, R * 0.05, R * 0.34, -1.3, 1.3); }, null, { width: LW * 1.9 });
    shape(ctx, (c) => { c.moveTo(-R * 0.65, -R * 0.62); c.lineTo(-R * 0.25, -R * 0.62); c.lineTo(-R * 0.12, -R * 0.45); c.lineTo(R * 0.04, -R * 0.62); c.lineTo(R * 0.65, -R * 0.62); c.lineTo(R * 0.56, R * 0.75); c.quadraticCurveTo(R * 0.52, R * 0.9, R * 0.36, R * 0.9); c.lineTo(-R * 0.36, R * 0.9); c.quadraticCurveTo(-R * 0.52, R * 0.9, -R * 0.56, R * 0.75); c.closePath(); }, '#ffffff');
    shape(ctx, rr(-R * 0.62, -R * 0.15, R * 1.22, R * 0.24, 2), PAL.blue, { shadow: false, width: LW * 0.6 });
    shine(ctx, -R * 0.42, -R * 0.45, R * 0.1, R * 0.25);
  },
  pot(ctx, R) {
    line(ctx, [0, -R * 0.55, -R * 0.1, -R * 0.95], LW * 0.9, '#8a6a3b');
    line(ctx, [0, -R * 0.62, R * 0.25, -R * 0.9], LW * 0.9, '#8a6a3b');
    shape(ctx, (c) => { c.moveTo(-R * 0.62, -R * 0.2); c.lineTo(R * 0.62, -R * 0.2); c.lineTo(R * 0.45, R * 0.92); c.lineTo(-R * 0.45, R * 0.92); c.closePath(); }, '#ef8f5f');
    shape(ctx, rr(-R * 0.82, -R * 0.55, R * 1.64, R * 0.38, R * 0.08), '#f7a576', { shadow: false });
    face(ctx, 0, R * 0.32, R * 0.14);
  },
  sheet(ctx, R, it) {
    ctx.rotate(((it.id % 5) - 2) * 0.07);
    shape(ctx, (c) => { c.moveTo(-R * 0.7, -R * 0.9); c.lineTo(R * 0.4, -R * 0.9); c.lineTo(R * 0.7, -R * 0.6); c.lineTo(R * 0.7, R * 0.9); c.lineTo(-R * 0.7, R * 0.9); c.closePath(); }, PAL.paper);
    line(ctx, [R * 0.4, -R * 0.9, R * 0.4, -R * 0.6, R * 0.7, -R * 0.6], LW * 0.7);
    text(ctx, '总结', -R * 0.1, -R * 0.52, R * 0.36, PAL.red2, 900);
    for (let i = 0; i < 4; i++) line(ctx, [-R * 0.45, -R * 0.1 + i * R * 0.26, R * (0.45 - (i === 3) * 0.3), -R * 0.1 + i * R * 0.26], LW * 0.55, '#b9b5cf');
  },
  folder(ctx, R) {
    shape(ctx, rr(-R * 0.7, -R * 0.85, R * 1.3, R * 1.2, 3), PAL.paper, { shadow: false, width: LW * 0.7 });
    shape(ctx, (c) => { c.moveTo(-R * 0.9, -R * 0.55); c.lineTo(-R * 0.35, -R * 0.55); c.lineTo(-R * 0.22, -R * 0.38); c.lineTo(R * 0.9, -R * 0.38); c.lineTo(R * 0.9, R * 0.8); c.lineTo(-R * 0.9, R * 0.8); c.closePath(); }, PAL.gold);
    text(ctx, '年终', 0, R * 0.22, R * 0.4, INK, 900);
  },
  parcel(ctx, R, it) {
    shape(ctx, rr(-R * 0.85, -R * 0.7, R * 1.7, R * 1.4, R * 0.12), '#f0bd78');
    shape(ctx, rr(-R * 0.85, -R * 0.12, R * 1.7, R * 0.24, 1), 'rgba(255,240,200,.95)', { shadow: false, width: LW * 0.6 });
    shape(ctx, rr(R * 0.05, -R * 0.62, R * 0.62, R * 0.38, 3), it.id % 2 ? PAL.red : PAL.blue, { shadow: false, width: LW * 0.6 });
    text(ctx, '年货', R * 0.36, -R * 0.43, R * 0.24, '#fff', 900);
  },
  bigbox(ctx, R) {
    shape(ctx, rr(-R * 0.9, -R * 0.72, R * 1.8, R * 1.5, R * 0.08), PAL.kraft);
    shape(ctx, (c) => { c.moveTo(-R * 0.9, -R * 0.72); c.lineTo(-R * 0.72, -R * 0.95); c.lineTo(R * 0.72, -R * 0.95); c.lineTo(R * 0.9, -R * 0.72); c.closePath(); }, '#f4c98c', { shadow: false });
    shape(ctx, rr(-R * 0.12, -R * 0.95, R * 0.24, R * 1.73, 1), 'rgba(255,240,200,.95)', { shadow: false, width: LW * 0.6 });
    shape(ctx, rr(-R * 0.78, -R * 0.38, R * 0.55, R * 0.5, 4), PAL.red, { shadow: false, width: LW * 0.7 });
    text(ctx, '易碎', -R * 0.5, -R * 0.13, R * 0.22, '#fff', 900);
    line(ctx, [R * 0.45, R * 0.45, R * 0.45, R * 0.05, R * 0.33, R * 0.17, R * 0.45, R * 0.05, R * 0.57, R * 0.17], LW * 0.8);
    face(ctx, -R * 0.45, R * 0.42, R * 0.1, 'sad');
  },
  bowls(ctx, R, it) { stackOf(ctx, R, it, (y, w) => { shape(ctx, (c) => { c.moveTo(-w, y); c.quadraticCurveTo(-w * 0.9, y + w * 0.55, 0, y + w * 0.55); c.quadraticCurveTo(w * 0.9, y + w * 0.55, w, y); c.closePath(); }, '#fff'); line(ctx, [-w * 0.75, y + w * 0.18, w * 0.75, y + w * 0.18], LW * 0.9, PAL.blue2); }, 0.34); },
  plates(ctx, R, it) { stackOf(ctx, R, it, (y, w) => { shape(ctx, ell(0, y, w, w * 0.2), '#fff'); shape(ctx, ell(0, y - w * 0.02, w * 0.62, w * 0.11), null, { shadow: false, stroke: PAL.blue, width: LW * 0.8 }); }, 0.2); },
  bubble(ctx, R, it) {
    shape(ctx, (c) => { c.ellipse(0, -R * 0.08, R * 1.05, R * 0.7, 0, 0, Math.PI * 2); c.moveTo(-R * 0.25, R * 0.55); c.lineTo(-R * 0.5, R * 0.95); c.lineTo(R * 0.05, R * 0.6); }, it.id % 3 === 0 ? '#ffe3ec' : it.id % 3 === 1 ? '#e7f2ff' : '#fff3d6');
    text(ctx, it.text || '？', 0, -R * 0.08, R * 0.32, INK, 900, R * 1.55);
    shine(ctx, -R * 0.75, -R * 0.2, R * 0.25, R * 0.3);
  },
  dust(ctx, R, it, t) {
    const k = 14;
    shape(ctx, (c) => { for (let i = 0; i <= k; i++) { const a = (i / k) * Math.PI * 2, rr2 = R * (0.82 + 0.12 * Math.sin(i * 2.3 + it.id)); const x = Math.cos(a) * rr2, y = Math.sin(a) * rr2 * 0.86; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); }, PAL.grey);
    const wob = Math.sin(t * 6 + it.id) * R * 0.04;
    face(ctx, wob, -R * 0.05, R * 0.16, 'sad');
    line(ctx, [-R * 0.5, R * 0.45, -R * 0.3, R * 0.35], LW * 0.6, PAL.grey2);
    line(ctx, [R * 0.35, -R * 0.5, R * 0.55, -R * 0.4], LW * 0.6, PAL.grey2);
  },
  jar(ctx, R, it) {
    shape(ctx, rr(-R * 0.62, -R * 0.55, R * 1.24, R * 1.5, R * 0.3), 'rgba(214,240,255,.95)');
    const cols = [PAL.red, PAL.gold, PAL.green, PAL.pink2, PAL.blue];
    for (let i = 0; i < 7; i++) { const x = -R * 0.35 + (i % 3) * R * 0.35, y = R * 0.6 - Math.floor(i / 3) * R * 0.34; shape(ctx, ell(x, y, R * 0.16, R * 0.12), cols[(i + it.id) % 5], { shadow: false, width: LW * 0.6 }); }
    shape(ctx, rr(-R * 0.7, -R * 0.85, R * 1.4, R * 0.36, R * 0.1), PAL.red, { shadow: false });
    shine(ctx, -R * 0.45, -R * 0.1, R * 0.1, R * 0.45);
  },
  cracker(ctx, R, it, t) {
    line(ctx, [0, -R * 0.7, R * 0.15, -R * 0.95, R * 0.05, -R * 1.05], LW * 0.9, '#8a6a3b');
    const sp = (Math.sin(t * 20 + it.id) + 1) * 0.5;
    ctx.fillStyle = sp > 0.5 ? PAL.gold : '#ff9a3c'; ctx.beginPath(); ctx.arc(R * 0.05, -R * 1.05, R * (0.1 + sp * 0.07), 0, 7); ctx.fill();
    for (let i = -1; i <= 1; i++) { shape(ctx, rr(i * R * 0.42 - R * 0.2, -R * 0.7 + Math.abs(i) * R * 0.1, R * 0.4, R * 1.55, R * 0.12), PAL.red); shape(ctx, rr(i * R * 0.42 - R * 0.2, -R * 0.15 + Math.abs(i) * R * 0.1, R * 0.4, R * 0.2, 1), PAL.gold, { shadow: false, width: LW * 0.6 }); }
  },
  sticky(ctx, R, it) {
    const c0 = ['#fff27a', '#ffc2d4', '#bfe4ff', '#c8f2c2'][it.id % 4];
    ctx.rotate(((it.id % 7) - 3) * 0.05);
    shape(ctx, (c) => { c.moveTo(-R * 0.85, -R * 0.85); c.lineTo(R * 0.85, -R * 0.85); c.lineTo(R * 0.85, R * 0.55); c.lineTo(R * 0.55, R * 0.85); c.lineTo(-R * 0.85, R * 0.85); c.closePath(); }, c0);
    shape(ctx, rr(-R * 0.35, -R * 1.0, R * 0.7, R * 0.28, 2), 'rgba(255,255,255,.75)', { shadow: false, width: LW * 0.5 });
    text(ctx, it.text || '待办', 0, R * 0.02, R * 0.46, INK, 900, R * 1.5);
  },
  wok(ctx, R, it, t) {
    shape(ctx, rr(R * 0.7, -R * 0.12, R * 0.55, R * 0.22, R * 0.1), '#8a5a35');
    shape(ctx, (c) => { c.moveTo(-R * 0.9, -R * 0.2); c.quadraticCurveTo(-R * 0.8, R * 0.8, 0, R * 0.8); c.quadraticCurveTo(R * 0.8, R * 0.8, R * 0.9, -R * 0.2); c.closePath(); }, PAL.iron);
    shape(ctx, ell(0, -R * 0.2, R * 0.9, R * 0.22), PAL.iron2, { shadow: false });
    ctx.fillStyle = 'rgba(214,164,70,.8)'; ctx.beginPath(); ctx.ellipse(-R * 0.2, -R * 0.2, R * 0.35, R * 0.08, 0, 0, 7); ctx.fill();
    shine(ctx, -R * 0.62, R * 0.15, R * 0.15, R * 0.25);
    // steel glint so it reads as "hard"
    const g = (Math.sin(t * 2 + it.id) + 1) / 2;
    ctx.globalAlpha = 0.35 + g * 0.4; line(ctx, [R * 0.25, R * 0.25, R * 0.45, R * 0.05], LW * 0.8, '#fff'); ctx.globalAlpha = 1;
  },
  greasy(ctx, R) {
    shape(ctx, ell(0, 0, R * 0.95, R * 0.7), '#fff');
    shape(ctx, ell(0, 0, R * 0.6, R * 0.42), null, { shadow: false, stroke: PAL.blue, width: LW * 0.8 });
    ctx.fillStyle = 'rgba(196,140,62,.75)';
    ctx.beginPath(); ctx.ellipse(R * 0.15, -R * 0.05, R * 0.32, R * 0.18, 0.4, 0, 7); ctx.ellipse(-R * 0.3, R * 0.12, R * 0.14, R * 0.09, 0, 0, 7); ctx.fill();
  },
  report(ctx, R, it, t) {
    const w = R * 1.45, h = R * 1.8;
    shape(ctx, rr(-w / 2 + R * 0.08, -h / 2 + R * 0.08, w, h, R * 0.08), PAL.paper);
    shape(ctx, rr(-w / 2, -h / 2, w, h, R * 0.08), PAL.blue);
    shape(ctx, rr(-w / 2, -h / 2, w * 0.16, h, R * 0.06), PAL.blue2, { shadow: false });
    for (let i = 0; i < 3; i++) shape(ctx, ell(-w / 2 + w * 0.08, -h * 0.3 + i * h * 0.3, R * 0.06, R * 0.06), '#e9eefb', { shadow: false, width: LW * 0.6 });
    shape(ctx, rr(-w * 0.28, -h * 0.36, w * 0.68, h * 0.34, R * 0.05), '#fff', { shadow: false });
    text(ctx, '2026', w * 0.06, -h * 0.29, R * 0.2, PAL.blue2, 900);
    text(ctx, '年终总结', w * 0.06, -h * 0.15, R * 0.24, INK, 900);
    face(ctx, w * 0.06, h * 0.18, R * 0.09, 'sad');
    text(ctx, '第 1/86 页', w * 0.06, h * 0.38, R * 0.11, '#e9eefb', 700);
  },
  suitcase(ctx, R) {
    const w = R * 1.75, h = R * 1.3;
    shape(ctx, rr(-R * 0.3, -h / 2 - R * 0.28, R * 0.6, R * 0.34, R * 0.12), null, { width: LW * 1.6 });
    shape(ctx, ell(-w * 0.35, h / 2 + R * 0.05, R * 0.1, R * 0.1), INK, { shadow: false });
    shape(ctx, ell(w * 0.35, h / 2 + R * 0.05, R * 0.1, R * 0.1), INK, { shadow: false });
    shape(ctx, rr(-w / 2, -h / 2, w, h, R * 0.16), '#ff8a7a');
    for (let i = -2; i <= 2; i++) line(ctx, [i * w * 0.18, -h / 2 + R * 0.08, i * w * 0.18, h / 2 - R * 0.08], LW * 0.6, 'rgba(43,39,71,.25)');
    // zipper
    ctx.setLineDash([R * 0.05, R * 0.05]); line(ctx, [-w / 2 + R * 0.08, R * 0.12, w / 2 - R * 0.08, R * 0.12], LW * 1.2, INK); ctx.setLineDash([]);
    shape(ctx, rr(w * 0.12, h * 0.15, w * 0.3, h * 0.24, 6), PAL.gold, { shadow: false, width: LW * 0.7 });
    text(ctx, '回家', w * 0.27, h * 0.27, R * 0.13, INK, 900);
    shape(ctx, rr(-w * 0.42, h * 0.16, w * 0.22, h * 0.22, 6), PAL.blue, { shadow: false, width: LW * 0.7 });
    text(ctx, '春运', -w * 0.31, h * 0.27, R * 0.11, '#fff', 900);
  },
  lock(ctx, R) {
    shape(ctx, (c) => { c.arc(0, -R * 0.15, R * 0.42, Math.PI, 0); }, null, { width: LW * 1.5 });
    shape(ctx, rr(-R * 0.68, -R * 0.2, R * 1.36, R * 1.0, R * 0.2), PAL.gold);
    shape(ctx, ell(0, R * 0.22, R * 0.13, R * 0.13), INK, { shadow: false });
    line(ctx, [0, R * 0.25, 0, R * 0.5], LW * 0.9);
  },
  slip(ctx, R, it) {
    const s = R * 0.88;
    ctx.save(); ctx.rotate(Math.PI / 4);
    shape(ctx, rr(-s, -s, s * 2, s * 2, R * 0.05), PAL.red);
    ctx.beginPath(); ctx.rect(-s * 0.86, -s * 0.86, s * 1.72, s * 1.72); ctx.lineWidth = LW * 0.8; ctx.strokeStyle = PAL.gold; ctx.stroke();
    let a = 7; for (let i = 0; i < 26; i++) { a = (a * 16807) % 2147483647; const x = ((a % 1000) / 1000 - 0.5) * s * 1.7; a = (a * 16807) % 2147483647; const y = ((a % 1000) / 1000 - 0.5) * s * 1.7; ctx.fillStyle = PAL.gold; ctx.fillRect(x, y, R * 0.03, R * 0.03); }
    ctx.restore();
    const words = Array.from(it.text || '烦心事');
    const fs = Math.min(R * 0.42, (R * 1.3) / Math.max(2, Math.ceil(words.length / (words.length > 5 ? 2 : 1))));
    if (words.length <= 5) text(ctx, words.join(''), 0, 0, fs, '#1a0d0a', 900, R * 1.3);
    else { const h = Math.ceil(words.length / 2); text(ctx, words.slice(0, h).join(''), 0, -fs * 0.6, fs, '#1a0d0a', 900, R * 1.3); text(ctx, words.slice(h).join(''), 0, fs * 0.6, fs, '#1a0d0a', 900, R * 1.3); }
  },
};

function stackOf(ctx, R, it, one, step) {
  const n = Math.max(1, it.hp), w = R * 0.85;
  for (let i = 0; i < n; i++) one(R * 0.55 - i * R * step * 1.6 - (n - 1) * 0, w * (1 - i * 0.03));
}

// Main entry. Applies the hit squash and the cracks; the caller has translated to the centre.
export function draw(ctx, it, R, t, opts = {}) {
  lw(R);
  ctx.save();
  const since = t - (it.hitAt ?? -9);
  if (since < 0.18 && !opts.still) { const k = 1 - since / 0.18; ctx.scale(1 + 0.12 * k, 1 - 0.1 * k); ctx.rotate(Math.sin(since * 60) * 0.06 * k); }
  const fn = ART[it.kind] || ART.box;
  fn(ctx, R, it, t);
  ctx.restore();
  if (it.max > 1 && !['bowls', 'plates'].includes(it.kind) && it.kind !== 'suitcase') {
    ctx.save(); lw(R); cracks(ctx, it, R * (it.kind === 'slip' ? 0.8 : 0.75), 1 - it.hp / it.max); ctx.restore();
  }
}
export { text as drawText, shape, rr, ell, line };
