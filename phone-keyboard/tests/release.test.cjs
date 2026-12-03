'use strict';
// 手机键盘是安卓 App，网页上只发布一张下载介绍页和截图。这里核对「发出去的东西对得上」：
// 介绍页引用的文件都在、截图尺寸与页面标注一致；三处下载链接、版本号、大小、最低安卓版本与 AndroidManifest / 打包脚本一致；
// CI 与打包脚本编译的纯 Java 文件一致、没有漏掉新的纯逻辑类；并顺带跑 Java 的按键边界测试。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const DIR = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(DIR, p), 'utf8');
const html = read('index.html');
const yml = fs.readFileSync(path.join(DIR, '..', '.github', 'workflows', 'pages.yml'), 'utf8');
const build = read('tools/build.sh');
const VERSION = /android:versionName="([^"]+)"/.exec(read('AndroidManifest.xml'))[1];

function jpegSize(file) {
  const d = fs.readFileSync(file);
  for (let i = 2; i < d.length;) {
    const marker = d[i + 1], len = d.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc2) return { h: d.readUInt16BE(i + 5), w: d.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error(`${file} 不是能读出尺寸的 JPEG`);
}

test('1 介绍页引用的本地文件都在，并且都在 CI 发布时拷贝的清单里；截图标注的宽高与图片一致', () => {
  const local = [...html.matchAll(/\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:|data:|#|mailto:)/.test(u));
  assert.ok(local.includes('assets/screenshot.jpg'));
  const publish = /- name: Assemble Phone Keyboard\n\s+run: \|\n([\s\S]*?)\n\n/.exec(yml);
  assert.ok(publish, 'pages.yml 里找不到 Assemble Phone Keyboard 一段');
  for (const u of local) {
    if (u === '../') { assert.ok(fs.existsSync(path.join(DIR, '..', 'index.html')), '返回链接指向的首页不在'); continue; }
    assert.ok(fs.existsSync(path.join(DIR, u)), `介绍页引用的 ${u} 不存在`);
    assert.ok(publish[1].includes(`phone-keyboard/${u}`), `介绍页引用了 ${u}，但发布时没拷它：线上会是坏图或 404`);
  }
  const img = /<img class="shot" src="assets\/screenshot\.jpg" width="(\d+)" height="(\d+)"/.exec(html);
  assert.ok(img, '截图的 <img> 没有标宽高');
  const { w, h } = jpegSize(path.join(DIR, 'assets', 'screenshot.jpg'));
  assert.deepEqual([+img[1], +img[2]], [w, h], `截图实际 ${w}×${h}，页面标的是 ${img[1]}×${img[2]}：手机上加载前占位会变形`);
});

test('2 下载链接、版本、大小、最低安卓版本三处一致，且与 AndroidManifest、打包脚本一致', () => {
  const url = `https://github.com/AliceLJY/playground/releases/download/phone-keyboard-v${VERSION}/phone-keyboard-v${VERSION}.apk`;
  const cn = read('README_CN.md'), en = read('README.md');
  for (const [name, text] of [['index.html', html], ['README_CN.md', cn], ['README.md', en]]) {
    const urls = [...text.matchAll(/https:\/\/github\.com\/AliceLJY\/playground\/releases\/download\/[^\s)"]+/g)].map((m) => m[0]);
    assert.deepEqual(urls, [url], `${name} 的下载链接不是 Manifest 版本 ${VERSION} 的那个：${urls}`);
  }
  const size = /v[\d.]+，(\d+) KB/.exec(html)[1];
  assert.match(cn, new RegExp(`（${size} KB，安卓 10\\+）`), 'README_CN 的大小或最低版本与介绍页不一致');
  assert.match(en, new RegExp(`\\(${size} KB, Android 10\\+`), 'README 的大小或最低版本与介绍页不一致');
  assert.match(html, new RegExp(`下载安装包（v${VERSION.replace('.', '\\.')}，`), '介绍页按钮上的版本号与 Manifest 不一致');
  assert.match(html, /安卓 10 及以上/);
  // 安卓 10 = API 29：打包脚本的 min-sdk 与 d8 的 min-api 都要是 29，否则 README 写的「10+」不成立
  assert.equal(/--min-sdk-version (\d+)/.exec(build)[1], '29');
  assert.equal(/--min-api (\d+)/.exec(build)[1], '29');
  assert.match(read('AndroidManifest.xml'), /android:versionCode="\d+"/);
});

test('3 CI 与打包脚本编译、运行的是同一组纯 Java 文件；所有不依赖安卓的源码都在测试编译里', () => {
  const ciStep = /working-directory: phone-keyboard\n\s+run: \|\n([\s\S]*?)\n\n/.exec(yml);
  assert.ok(ciStep, 'pages.yml 里找不到 phone-keyboard 的测试步骤');
  const list = (s) => /javac -encoding UTF-8 -d \S+ ([^\n]+)/.exec(s)[1].trim().split(/\s+/).sort();
  const ci = list(ciStep[1]), local = list(build.slice(build.indexOf('== 测试')));
  assert.deepEqual(ci, local, 'CI 和 tools/build.sh 编译的测试文件不一样，两边结果会不同');
  assert.match(ciStep[1], /java -cp \S+ KeyStateTest/);
  assert.match(build, /java -cp \S+ KeyStateTest/);
  const srcDir = 'src/com/alice/phonekb';
  for (const f of fs.readdirSync(path.join(DIR, srcDir)).filter((f) => f.endsWith('.java'))) {
    const pure = !/^import android\./m.test(read(`${srcDir}/${f}`));
    assert.equal(ci.includes(`${srcDir}/${f}`), pure, pure ? `${f} 不依赖安卓却没进测试编译` : `${f} 依赖安卓却进了测试编译，CI 会编不过`);
  }
  for (const f of ci) assert.ok(fs.existsSync(path.join(DIR, f)), `CI 编译的 ${f} 不存在`);
  // CI 只运行 KeyStateTest：触控板测试必须由它带着跑，否则 TouchpadTest 编译了也不会执行
  assert.match(read('tests/KeyStateTest.java'), /\n\s+TouchpadTest\.run\(\);\n[\s\S]*System\.exit\(fails == 0 \? 0 : 1\)/, 'KeyStateTest 不再调用 TouchpadTest.run()，或调用晚于退出');
});

const javac = spawnSync('javac', ['-version'], { encoding: 'utf8' });
test('4 按键状态机边界（tests/KeyStateEdgeTest.java）', { skip: (javac.error || javac.status !== 0) ? '没有可用的 javac（macOS 没装 JDK 时 /usr/bin/javac 只是个会报错的占位程序）：用 KeyStateEdgeTest.java 开头注释里的两行命令单独跑' : false }, () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pk-edge-'));
  try {
    const c = spawnSync('javac', ['-encoding', 'UTF-8', '-d', out, 'src/com/alice/phonekb/Layout.java', 'src/com/alice/phonekb/KeyState.java', 'tests/KeyStateEdgeTest.java'], { cwd: DIR, encoding: 'utf8' });
    assert.equal(c.status, 0, `编译失败：\n${c.stderr}`);
    const r = spawnSync('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-cp', out, 'KeyStateEdgeTest'], { cwd: DIR, encoding: 'utf8' });
    const fails = r.stdout.split('\n').filter((l) => l.startsWith('FAIL'));
    assert.equal(r.status, 0, `KeyStateEdgeTest 没过：\n${fails.join('\n') || r.stderr}`);
    assert.match(r.stdout, /ALL PASS/);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});
