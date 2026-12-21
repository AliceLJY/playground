// 找不同 · 欲言又止：页面与交互。两张图（手机竖屏上下叠，宽屏左右并排），点任一张都算。
(function () {
  'use strict';
  const C = window.SpotCore, LEVELS = window.SPOT_LEVELS;
  const $ = (s) => document.querySelector(s);
  const params = new URLSearchParams(location.search);
  const STORE = 'spot-diff-done-v1';
  const done = new Set(JSON.parse(localStorage.getItem(STORE) || '[]'));
  let st = null, timer = null, startAt = 0, musicOn = true, bannerTimer = null, pausedAt = 0;
  const view = params.get('view');   // 固定机位：只为截图和检查，不往浏览器里记通关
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
    const r = cls === 'hint' ? Math.min(c.r, 170) : c.r;   // 提示圈封顶：整块布帘那种大改动，圈太大等于没提示
    pics.forEach((p) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      el.setAttribute('cx', c.cx); el.setAttribute('cy', c.cy); el.setAttribute('r', r);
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
    $('#lv').textContent = `${L.tier} · 第 ${st.level + 1} 关 · ${L.title}`;
    $('#cnt').textContent = `${st.found.length} / ${L.diffs.length}`;
    $('#hint-n').textContent = st.hints;
    $('#hint-btn').disabled = st.hints <= 0 || st.done;
    $('#found-list').innerHTML = L.diffs.map((d, i) => `<li class="${st.found.includes(i) ? 'ok' : ''}">${st.found.includes(i) ? d.what : '？'}</li>`).join('');
  }
  function tick() {
    if (!st || st.done || pausedAt) return;
    st.elapsed = (performance.now() - startAt) / 1000;
    const s = Math.floor(st.limit ? Math.max(0, st.limit - st.elapsed) : st.elapsed); $('#time').textContent = (st.limit ? '剩 ' : '') + `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  function banner(text, ms) {
    const b = $('#banner'); b.textContent = text; b.hidden = false; clearTimeout(bannerTimer);
    if (ms) bannerTimer = setTimeout(() => { b.hidden = true; }, ms);
  }
  // 面板（选关、结算）盖着图的时候计时停住，关掉再接着走；停手的 3 秒也跟着顺延
  function pause() { if (st && !st.done && !pausedAt) pausedAt = performance.now(); }
  function resume() {
    if (pausedAt) { const d = performance.now() - pausedAt; startAt += d; if (st && st.lockUntil) st.lockUntil += d; pausedAt = 0; }
    $('#panel').hidden = true;
  }
  function startLevel(i) {
    st = C.newState(i, LEVELS); clearMarks(); pausedAt = 0;
    pics.forEach((p, k) => { p.querySelector('img').src = `assets/${LEVELS[i].id}-${k ? 'B' : 'A'}.jpg`; });
    $('#panel').hidden = true; $('#game').hidden = false;
    startAt = performance.now(); clearInterval(timer); timer = setInterval(tick, 250); tick();
    const tl = LEVELS[i].tier === '高手' ? `，${st.limit} 秒内找齐才有三星，连错 3 次停 3 秒` : '';
    banner(`第 ${i + 1} 关：${LEVELS[i].theme}——两张图里找出 ${LEVELS[i].diffs.length} 处不同${tl}`, 6000);   // 6 秒后自己收起，不一直盖着底下那排进度格
    hud();
    if (musicOn && audio.paused) audio.play().catch(() => {});
  }
  function onTap(ev) {
    if (!st || st.done) return;
    const img = ev.currentTarget.querySelector('img'); const r = img.getBoundingClientRect();
    const x = (ev.clientX - r.left) / r.width * C.IMG_W, y = (ev.clientY - r.top) / r.height * C.IMG_H;
    const res = C.tap(LEVELS, st, x, y, performance.now());
    if (res.locked) { banner(`连错三次，还要停 ${Math.max(1, Math.ceil((st.lockUntil - performance.now()) / 1000))} 秒`, 900); return; }
    if (res.hit !== undefined) {
      svgOf(pics[0]).querySelectorAll(`.hint[data-i="${res.hit}"]`).forEach((e) => e.remove());
      svgOf(pics[1]).querySelectorAll(`.hint[data-i="${res.hit}"]`).forEach((e) => e.remove());
      mark(res.hit, 'found'); banner(`找到了：${LEVELS[st.level].diffs[res.hit].what}`, 1600);
      if (res.done) finish();
    } else if (res.miss) { cross(x, y); banner(res.lock ? '连错三次，停 3 秒再找' : '这里一样哦', res.lock ? 2000 : 900); }
    hud();
  }
  function finish() {
    clearInterval(timer); tick(); done.add(st.level); if (!view) localStorage.setItem(STORE, JSON.stringify([...done]));
    const n = C.stars(st), L = LEVELS[st.level], last = done.size === LEVELS.length, why = C.starsWhy(st);
    setTimeout(() => panel(
      `第 ${st.level + 1} 关找齐了`,
      `${'★'.repeat(n)}${'☆'.repeat(3 - n)}　用时 ${Math.floor(st.elapsed / 60)}:${String(Math.floor(st.elapsed % 60)).padStart(2, '0')}，点错 ${st.misses} 次<br>` +
      (why.length ? `<small>离三星差在：${why.join('、')}</small><br>` : '') +
      L.diffs.map((d) => d.what).join('、') + '。' +
      (last ? `<br><br>${LEVELS.length} 关都找完啦。这些不同，全是 AI 给这首歌做 MV 时真犯过的那类错。` : ''),
      [st.level + 1 < LEVELS.length ? ['下一关', () => startLevel(st.level + 1), 'main'] : ['回到第一关', () => startLevel(0), 'main'],
       ['再看看这关', () => { $('#panel').hidden = true; }]]), 700);
  }
  function panel(title, html, buttons) {
    $('#panel-title').textContent = title; $('#panel-text').innerHTML = html;
    const row = $('#panel-buttons'); row.innerHTML = '';
    buttons.forEach(([t, fn, cls]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (cls) b.className = cls; b.onclick = fn; row.appendChild(b); });
    const lv = $('#level-row'); lv.innerHTML = '';
    ['入门', '进阶', '高手'].forEach((t) => {
      const h = document.createElement('p'); h.className = 'tier'; const n = { '入门': 5, '进阶': 7, '高手': 9 }[t];
      h.textContent = `${t} · 每关 ${n} 处` + (t === '高手' ? ' · 限时三星' : ''); lv.appendChild(h);
      LEVELS.forEach((L, i) => { if (L.tier !== t) return; const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `${i + 1}<small>${done.has(i) ? '✓' : L.title}</small>`; b.onclick = () => (st && !st.done && st.level === i && !$('#game').hidden ? resume() : startLevel(i)); if (st && !st.done && st.level === i && !$('#game').hidden) b.classList.add('cur'); lv.appendChild(b); });
    });
    pause(); $('#panel').hidden = false;
  }
  function title() {
    panel('找不同 · 欲言又止',
      '边听歌，边找茬。<br>十八关图都来自这首粤语歌的 MV，分入门、进阶、高手三档，越往后不同越多、越细——<br>都是 AI 画画时真犯过的那类错。点图上不同的地方就行。<br><small>三星：不用提示、点错不超过 2 次；高手档还要 150 秒内找齐，连着点错 3 次会停 3 秒。</small>',
      [['开始（放歌）', () => { musicOn = true; startLevel(0); }, 'main'], ['静音开始', () => { musicOn = false; audio.pause(); $('#music-btn').textContent = '♪ 放歌'; startLevel(0); }]]);
  }
  pics.forEach((p) => p.addEventListener('pointerdown', onTap));
  $('#hint-btn').onclick = () => { const i = C.hint(LEVELS, st); if (i >= 0) { mark(i, 'hint'); banner('提示：看看圈里', 1400); } hud(); };
  $('#menu-btn').onclick = () => panel('选一关', `${LEVELS.length} 关都开着，随便挑；换一关或重开，这关找到的不留。计时先停着。<br><small>三星：不用提示、点错不超过 2 次；高手档还要 150 秒内找齐。</small>`, [['继续这关', resume, 'main'], ['重开这关', () => startLevel(st.level)]]);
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
  if (view === 'play') startLevel(+(params.get('level') || 1) - 1);
  else if (view === 'found') { startLevel(+(params.get('level') || 1) - 1); LEVELS[st.level].diffs.slice(0, 3).forEach((d) => { const c = C.circleOf(d); C.tap(LEVELS, st, c.cx, c.cy); }); st.found.forEach((i) => mark(i, 'found')); hud(); }
  else if (view === 'done') { startLevel(+(params.get('level') || 1) - 1); LEVELS[st.level].diffs.forEach((d, i) => { const c = C.circleOf(d); C.tap(LEVELS, st, c.cx, c.cy); mark(i, 'found'); }); hud(); finish(); }
  else title();
})();
