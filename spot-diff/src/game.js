// 找不同 · 欲言又止：页面与交互。两张图（手机竖屏上下叠，宽屏左右并排），点任一张都算。
(function () {
  'use strict';
  const C = window.SpotCore, LEVELS = window.SPOT_LEVELS;
  const $ = (s) => document.querySelector(s);
  const params = new URLSearchParams(location.search);
  const STORE = 'spot-diff-done-v1';
  const done = new Set(JSON.parse(localStorage.getItem(STORE) || '[]'));
  let st = null, timer = null, startAt = 0, musicOn = true, bannerTimer = null;
  const audio = $('#song');
  // 歌词：跟着正在播的歌走；静音时不显示
  const LY = window.SPOT_LYRICS || [];
  function lyric() {
    const el = $('#lyric'); if (!el) return;
    const t = audio.currentTime; const line = !audio.paused && LY.find(([a, b]) => t >= a && t < b);
    if (line) { if (el.textContent !== line[2]) el.textContent = line[2]; el.classList.add('on'); } else el.classList.remove('on');
  }
  audio.addEventListener('timeupdate', lyric); audio.addEventListener('pause', lyric);

  const pics = [...document.querySelectorAll('.pic')];
  function svgOf(pic) { return pic.querySelector('svg'); }
  function clearMarks() { pics.forEach((p) => { svgOf(p).innerHTML = ''; }); }
  function mark(i, cls) {
    const c = C.circleOf(LEVELS[st.level].diffs[i]);
    pics.forEach((p) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      el.setAttribute('cx', c.cx); el.setAttribute('cy', c.cy); el.setAttribute('r', c.r);
      el.setAttribute('class', cls); el.dataset.i = i; svgOf(p).appendChild(el);
    });
  }
  function cross(x, y) {
    pics.forEach((p) => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'miss'); g.setAttribute('transform', `translate(${x},${y})`);
      g.innerHTML = '<path d="M-30-30L30 30M30-30L-30 30"/>'; svgOf(p).appendChild(g);
      setTimeout(() => g.remove(), 700);
    });
  }
  function hud() {
    const L = LEVELS[st.level];
    $('#lv').textContent = `第 ${st.level + 1} 关 · ${L.title}`;
    $('#cnt').textContent = `${st.found.length} / ${L.diffs.length}`;
    $('#hint-n').textContent = st.hints;
    $('#hint-btn').disabled = st.hints <= 0 || st.done;
    $('#found-list').innerHTML = L.diffs.map((d, i) => `<li class="${st.found.includes(i) ? 'ok' : ''}">${st.found.includes(i) ? d.what : '？'}</li>`).join('');
  }
  function tick() {
    if (!st || st.done) return;
    st.elapsed = (performance.now() - startAt) / 1000;
    const s = Math.floor(st.elapsed); $('#time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  function banner(text, ms) {
    const b = $('#banner'); b.textContent = text; b.hidden = false; clearTimeout(bannerTimer);
    if (ms) bannerTimer = setTimeout(() => { b.hidden = true; }, ms);
  }
  function startLevel(i) {
    st = C.newState(i); clearMarks();
    pics.forEach((p, k) => { p.querySelector('img').src = `assets/${LEVELS[i].id}-${k ? 'B' : 'A'}.jpg`; });
    $('#panel').hidden = true; $('#game').hidden = false;
    startAt = performance.now(); clearInterval(timer); timer = setInterval(tick, 250); tick();
    banner(`第 ${i + 1} 关：${LEVELS[i].theme}——两张图里找出 ${LEVELS[i].diffs.length} 处不同`, 0);
    hud();
    if (musicOn && audio.paused) audio.play().catch(() => {});
  }
  function onTap(ev) {
    if (!st || st.done) return;
    const img = ev.currentTarget.querySelector('img'); const r = img.getBoundingClientRect();
    const x = (ev.clientX - r.left) / r.width * C.IMG_W, y = (ev.clientY - r.top) / r.height * C.IMG_H;
    const res = C.tap(LEVELS, st, x, y);
    if (res.hit !== undefined) {
      svgOf(pics[0]).querySelectorAll(`.hint[data-i="${res.hit}"]`).forEach((e) => e.remove());
      svgOf(pics[1]).querySelectorAll(`.hint[data-i="${res.hit}"]`).forEach((e) => e.remove());
      mark(res.hit, 'found'); banner(`找到了：${LEVELS[st.level].diffs[res.hit].what}`, 1600);
      if (res.done) finish();
    } else if (res.miss) { cross(x, y); banner('这里一样哦', 900); }
    hud();
  }
  function finish() {
    clearInterval(timer); tick(); done.add(st.level); localStorage.setItem(STORE, JSON.stringify([...done]));
    const n = C.stars(st), L = LEVELS[st.level], last = done.size === LEVELS.length;
    setTimeout(() => panel(
      `第 ${st.level + 1} 关找齐了`,
      `${'★'.repeat(n)}${'☆'.repeat(3 - n)}　用时 ${$('#time').textContent}，点错 ${st.misses} 次<br>` +
      L.diffs.map((d) => d.what).join('、') + '。' +
      (last ? '<br><br>六关都找完啦。这些不同，全是 AI 给这首歌做 MV 时真犯过的错。' : ''),
      [st.level + 1 < LEVELS.length ? ['下一关', () => startLevel(st.level + 1), 'main'] : ['回到第一关', () => startLevel(0), 'main'],
       ['再看看这关', () => { $('#panel').hidden = true; }]]), 700);
  }
  function panel(title, html, buttons) {
    $('#panel-title').textContent = title; $('#panel-text').innerHTML = html;
    const row = $('#panel-buttons'); row.innerHTML = '';
    buttons.forEach(([t, fn, cls]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (cls) b.className = cls; b.onclick = fn; row.appendChild(b); });
    const lv = $('#level-row'); lv.innerHTML = '';
    LEVELS.forEach((L, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `${i + 1}<small>${done.has(i) ? '✓' : L.title}</small>`; b.onclick = () => startLevel(i); lv.appendChild(b); });
    $('#panel').hidden = false;
  }
  function title() {
    panel('找不同 · 欲言又止',
      '边听歌，边找茬。<br>六关图都来自这首粤语歌的 MV，上下两张各有五处不一样——<br>都是 AI 画画时真犯过的错。点图上不同的地方就行。',
      [['开始（放歌）', () => { musicOn = true; startLevel(0); }, 'main'], ['静音开始', () => { musicOn = false; audio.pause(); startLevel(0); }]]);
  }
  pics.forEach((p) => p.addEventListener('pointerdown', onTap));
  $('#hint-btn').onclick = () => { const i = C.hint(LEVELS, st); if (i >= 0) { mark(i, 'hint'); banner('提示：看看圈里', 1400); } hud(); };
  $('#menu-btn').onclick = () => panel('选一关', '六关都开着，随便挑。', [['继续这关', () => { $('#panel').hidden = true; }, 'main']]);
  $('#music-btn').onclick = () => { musicOn = !musicOn; if (musicOn) audio.play().catch(() => {}); else audio.pause(); $('#music-btn').textContent = musicOn ? '♪ 关歌' : '♪ 放歌'; };

  // 固定机位与试玩钩子
  const api = {
    get ready() { return document.readyState === 'complete'; },
    lyricAt: (t) => { const l = LY.find(([a, b]) => t >= a && t < b); return l ? l[2] : ''; },
    snapshot: () => st && { level: st.level, found: [...st.found], misses: st.misses, hints: st.hints, done: st.done },
    reset: () => { title(); },
    start: (i) => startLevel(i),
    tapImage: (x, y, k = 1) => { const img = pics[k].querySelector('img'), r = img.getBoundingClientRect(); onTap({ currentTarget: pics[k], clientX: r.left + x / C.IMG_W * r.width, clientY: r.top + y / C.IMG_H * r.height }); return api.snapshot(); },
  };
  window.__PLAYTEST__ = api; window.__spotDiff = api;
  const view = params.get('view');
  if (view === 'play') startLevel(+(params.get('level') || 1) - 1);
  else if (view === 'found') { startLevel(+(params.get('level') || 1) - 1); LEVELS[st.level].diffs.slice(0, 3).forEach((d) => { const c = C.circleOf(d); C.tap(LEVELS, st, c.cx, c.cy); }); st.found.forEach((i) => mark(i, 'found')); hud(); }
  else if (view === 'done') { startLevel(+(params.get('level') || 1) - 1); LEVELS[st.level].diffs.forEach((d, i) => { const c = C.circleOf(d); C.tap(LEVELS, st, c.cx, c.cy); mark(i, 'found'); }); hud(); finish(); }
  else title();
})();
