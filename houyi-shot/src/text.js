// 较真神话 · 后羿射日 —— 画面上的文字：数字格式、断行、结果卡文案（浏览器和 Node 共用，无依赖）
// 从 index.html 里搬出来，是为了让 tests/text.test.cjs 能直接检查「结果卡到底写了什么」。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HOUYI_TEXT = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- 数字格式 ----------
  function fmtDist(km){ if (km < 1) return `${Math.round(km*1000)} 米`; if (km < 1e4) return `${km < 10? km.toFixed(1) : Math.round(km)} 公里`; return `${Math.round(km/1e4)} 万公里`; }
  function fmtSpeed(kms){ return kms < 1 ? `每秒 ${Math.round(kms*1000)} 米` : `每秒 ${kms.toFixed(1)} 公里`; }
  function fmtTime(s){ if (s < 90) return `${Math.round(s)} 秒`; if (s < 5400) return `${Math.round(s/60)} 分钟`; if (s < 86400*2) return `${(s/3600).toFixed(1)} 小时`; return `${Math.round(s/86400)} 天`; }
  const wan = km => Math.round(km/1e4);

  // ---------- 断行：measure(字符串) 返回像素宽 ----------
  // 按「不能拆的小块」排，不按单个字排：数字连着后面的单位是一块（7142 万公里、11.2 公里、20 秒），
  // 英文词是一块，逗号句号这类标点粘在前一块后面（不落到行首），开引号开括号粘在后一块前面（不留在行尾）。
  const CLOSERS = '，。、；：！？」）》', OPENERS = '「（《';
  // 专名也是一块，不拆在两行；长的排前面（「太阳系」先于「太阳」）。卡片文案里出现新的专名就加进来
  const KEEP = ['帕克太阳探测器', '帕克探测器', '小黑煤球', '逃逸速度', '巴黎大炮', '太阳系', '大气层', '探测器', '平安夜', '金星', '地球', '太阳', '后羿', '帕克', '煤球', '大炮', '好弓', '神弓', '火箭', '引力'];
  function chunks(text){
    const raw = text.match(new RegExp(KEEP.join('|') + '|' + /[0-9][0-9.]*(?:\s*(?:万公里|公里|万|米|秒|分钟|小时|天|次|年))?|万公里|公里|[A-Za-z@][A-Za-z0-9@.]*|[★☆]+|\s+|[\s\S]/.source, 'gu')) || [];
    const out = []; let pre = '';
    for (const t of raw){
      if (CLOSERS.includes(t) && out.length) out[out.length-1] += t;
      else if (OPENERS.includes(t)) pre += t;
      else { out.push(pre + t); pre = ''; }
    }
    if (pre) out.push(pre);
    return out;
  }
  function wrap(text, maxW, measure){
    const out = []; let line = '';
    for (const ck of chunks(text)){
      if (line.trim() && measure((line + ck).trimEnd()) > maxW){ out.push(line.trimEnd()); line = ck.trimStart(); }
      else line += ck;
    }
    if (line.trim()) out.push(line.trimEnd());
    return out;
  }

  // ---------- 第一关：箭落回地面时的结果卡 ----------
  // s：P.shootEarth 的结果，另带 weapon（0 好弓 / 1 巴黎大炮 / 2 火箭）
  function l1LandedLines(s, P){
    // 第一行同时报最高点和落点：竖直往上射时落点就在脚边，只报落点会把「飞了五百多米高」写成「飞了 4 米」
    const high = Math.round(s.maxAlt*1000) >= 1;
    const lines = [high ? `最高 ${fmtDist(s.maxAlt)}，落在 ${fmtDist(s.range)}外，飞了 ${fmtTime(s.time)}` : `贴着地面飞了 ${fmtDist(s.range)}就落地了`];
    if (s.weapon === 0){
      // 好弓到底能射多远：拿拉满、45°（没有空气时最远的角度）那一箭现算，不写死，免得和上一行的数字打架
      const w = P.WEAPONS[0], far = P.shootEarth(w.max, Math.PI/4).range;
      lines.push(`${w.name}才${fmtSpeed(w.max)}，拉满最远 ${fmtDist(far)}`);
    }
    else if (s.weapon === 1) lines.push('一战里射得最远的大炮，炮弹还是落回了地上');
    else if (s.maxAlt > 100) lines.push('出了大气层还是被拽回来'), lines.push('出了大气层并不自由，看看速度条上那根绿线');
    else lines.push('连大气层都没出去');
    return lines;
  }

  // ---------- 第三关结果卡里讲「从前面过了几次」的那一行 ----------
  // log：每次掠过一条 {front}；stars：拿到几星
  function l3FlybyLine(log, stars){
    const fronts = log.filter(x => x.front).length;
    if (log.length === 0) return '箭连金星轨道都没碰到，先像第二关那样往反方向射';
    // 被金星推出去、不再往里穿金星轨道时，会不满七次就结束：实际掠过几次就说几次
    const n = '零一二三四五六七八九'[log.length] || String(log.length);
    if (stars > 0) return `${n}次里有 ${fronts} 次从金星前面过：前面过，金星往后拽你，帮你刹车`;
    return `${n}次里只有 ${fronts} 次从金星前面过，后面过会被金星往前推、越推越远`;
  }

  // ---------- 金星特写里的说明 ----------
  // 提示那句照 knowledge.json 的 K3：从行星运动方向的前面掠过，引力把你往后拽、帮你减速
  const flybyTitle = n => `第 ${n} 次掠过金星：按住拖动小黄点，松手就过`;
  const FLYBY_TIP = '从金星前面过，金星往后拽你，帮你减速';

  return { fmtDist, fmtSpeed, fmtTime, wan, wrap, KEEP, l1LandedLines, l3FlybyLine, flybyTitle, FLYBY_TIP };
});
