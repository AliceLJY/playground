// 发布入口：页面引用的文件都在、不向站外要东西、图和歌都在且不过大、CI 有自己那一段、README 两份各有固定一节。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8');

test('10 脚本顺序 关卡数据 → 歌词 → 规则 → 页面；都不向站外请求', () => {
  const html = read('index.html');
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(scripts, ['src/levels.js', 'src/lyrics.js', 'src/core.js', 'src/game.js']);
  for (const f of ['index.html', ...scripts]) assert.doesNotMatch(read(f), /(src|href)=["']?https?:|fetch\(|XMLHttpRequest/, `${f} 向站外要东西`);
});

test('11 每关 A/B 两张图和歌都在，单张图不超过 700KB、歌不超过 8MB', () => {
  global.window = {}; require('../src/levels.js');
  for (const L of global.window.SPOT_LEVELS) for (const s of ['A', 'B']) {
    const f = path.join(DIR, 'assets', `${L.id}-${s}.jpg`);
    assert.ok(fs.existsSync(f), `${L.id}-${s}.jpg 不存在`);
    assert.ok(fs.statSync(f).size < 700e3, `${L.id}-${s}.jpg 太大`);
  }
  const song = path.join(DIR, 'assets', 'song.m4a');
  assert.ok(fs.existsSync(song) && fs.statSync(song).size < 8e6, '歌不在或太大');
});

test('12 每关开局有一句话说这关干什么（写在游戏画面的横幅里）', () => {
  assert.match(read('src/game.js'), /banner\(`第 \$\{i \+ 1\} 关：\$\{LEVELS\[i\]\.theme\}/);
});

test('13 CI 有自己的检查与拷贝；两份 README 分开写、末尾有固定一节', () => {
  const yml = fs.readFileSync(path.join(DIR, '..', '.github', 'workflows', 'pages.yml'), 'utf8');
  assert.match(yml, /working-directory: spot-diff[\s\S]*?node --test tests\/\*\.test\.cjs/);
  assert.match(yml, /cp -R spot-diff\/assets _site\/spot-diff\//);
  const cn = read('README_CN.md'), en = read('README.md');
  assert.match(cn, /谁会点开、AI 素材/); assert.match(en, /Who it's for, AI assets/);
  assert.doesNotMatch(en, /[一-鿿]{6,}/, '英文 README 里混了大段中文');
});

test('14 歌词 37 句、按时间排好、不重叠、都在歌的长度内', () => {
  global.window = {}; require('../src/lyrics.js'); const L = global.window.SPOT_LYRICS;
  assert.equal(L.length, 37);
  for (let i = 0; i < L.length; i++) {
    const [a, b, s] = L[i]; assert.ok(b > a && a >= 0 && b <= 177.5 && s.length >= 4, `第 ${i + 1} 句不对`);
    if (i) assert.ok(a >= L[i - 1][1] - 1e-6, `第 ${i} 和 ${i + 1} 句重叠`);
  }
});
