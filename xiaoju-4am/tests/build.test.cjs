// 构建产物合规检查（验收 A10，CI 里跑）：Unity 的 C# 逻辑在这里测不了，这里只管「拷进仓里的产物是完整、未压缩、不联网、不超预算的」。
//   cd xiaoju-4am && node --test tests/*.test.cjs
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '..');
const buildDir = path.join(dir, 'Build');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const files = fs.readdirSync(buildDir);
const BUDGET = 20 * 1024 * 1024;

test('index.html 引用的 Build/ 文件都在', () => {
  const refs = [...html.matchAll(/Build\/([A-Za-z0-9._-]+)/g)].map((m) => m[1]);
  assert.ok(refs.length >= 4, `index.html 里只找到 ${refs.length} 个 Build/ 引用`);
  for (const r of refs) assert.ok(files.includes(r), `index.html 引用了 Build/${r}，但目录里没有`);
});

test('加载器、框架、数据、wasm 各一份，名字是内容哈希', () => {
  for (const ext of ['.loader.js', '.framework.js', '.data', '.wasm']) {
    const hit = files.filter((f) => f.endsWith(ext));
    assert.strictEqual(hit.length, 1, `Build/ 里 ${ext} 应该正好一份，实际 ${hit.join(', ') || '没有'}`);
    assert.match(hit[0], /^[0-9a-f]{16,}/, `${hit[0]} 不是哈希文件名（nameFilesAsHashes 没生效，Pages 缓存会新旧混用）`);
  }
});

test('没有 Unity 自带压缩（交给 Pages gzip）', () => {
  const bad = files.filter((f) => /\.(gz|br|unityweb)$/.test(f));
  assert.deepStrictEqual(bad, [], `Build/ 里有压缩产物：${bad.join(', ')}`);
  const wasm = files.find((f) => f.endsWith('.wasm'));
  const head = fs.readFileSync(path.join(buildDir, wasm)).subarray(0, 4);
  assert.deepStrictEqual([...head], [0, 0x61, 0x73, 0x6d], 'wasm 文件头不是 \\0asm，可能被压缩过');
});

test('页面不从外面加载任何东西', () => {
  const ext = html.match(/https?:\/\/[^\s"'<>)]+/g) || [];
  assert.deepStrictEqual(ext, [], `index.html 里有外链：${ext.join(', ')}`);
});

test('总大小不超预算', () => {
  let total = fs.statSync(path.join(dir, 'index.html')).size;
  for (const f of files) total += fs.statSync(path.join(buildDir, f)).size;
  assert.ok(total <= BUDGET, `产物合计 ${(total / 1048576).toFixed(2)} MB，超过 ${(BUDGET / 1048576).toFixed(0)} MB 预算`);
});

test('试玩钩子与中文界面在页面里', () => {
  assert.ok(html.includes('window.__PLAYTEST__'), '缺 window.__PLAYTEST__');
  for (const id of ['btn-wake', 'btn-retry', 'btn-again', 'meters', 'bowl']) assert.ok(html.includes(`id="${id}"`), `缺 #${id}`);
  assert.ok(!/\{\{\{|#if /.test(html), '模板变量没被 Unity 替换干净');
});

test('C# 源码镜像在仓里', () => {
  for (const f of ['Game.cs', 'Rules.cs', 'GameWorld.cs', 'GameView.cs', 'Autopilot.cs']) {
    assert.ok(fs.existsSync(path.join(dir, 'unity/Assets/Scripts', f)), `unity/Assets/Scripts/${f} 不在`);
  }
});
