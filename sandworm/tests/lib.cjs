'use strict';
// 机械沙虫在本仓只有打好、压缩过的单文件 sandworm.html（README：源码在作者的提示词素材库，改了整份替换）。
// 压缩后的函数名会随每次重建变，所以不按名字硬找，而按「谁在哪里被调用」认出函数，再把函数体切出来在 node:vm 里跑。
// 认不出来时报出是哪一条线索断了：那时多半是换了新包，测试的定位要跟着改。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const DIR = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(DIR, 'sandworm.html'), 'utf8');

function find(re, what) {
  const m = re.exec(html);
  if (!m) throw new Error(`sandworm.html 里找不到${what}（${re}）：包换过了，定位要跟着改`);
  return m;
}
function fnSource(name) {
  const i = html.indexOf(`function ${name}(`);
  if (i < 0) throw new Error(`找不到 function ${name}(`);
  for (let k = html.indexOf('{', i), depth = 0; k < html.length; k++) {
    if (html[k] === '{') depth++;
    else if (html[k] === '}' && --depth === 0) return html.slice(i, k + 1);
  }
  throw new Error(`function ${name} 的括号没配上`);
}

// 地面高度：地形网格逐点 setY(i, 地面(x, z))
const groundName = find(/\.setY\(\w+,(\w+)\(\w+\.getX\(\w+\),\w+\.getZ\(\w+\)\)\)/, '地形网格用的地面高度函数')[1];
// 虫身中线：每节 r = 中线(s, 时间, 参考姿态)，紧接着 o = 中线(s+.002, …) 求切向
const pathName = find(/\w+=(\w+)\(\w+,\w+,\w+\),\w+=\1\(\w+\+\.002,/, '虫身中线函数')[1];
// 驱动相位：纵剖面里 Math.floor(相位(时间, Math.floor(o/2)))
const phaseName = find(/Math\.floor\((\w+)\(\w+\.time,Math\.floor\(\w+\/2\)\)\)/, '驱动相位函数')[1];
const TAU = find(/[ ,;]re=(Math\.PI\*2)[,;]/, '常量 re = 2π')[1];

const ctx = vm.createContext({ Math });
vm.runInContext(`var re=${TAU};${fnSource(groundName)}${fnSource(pathName)}${fnSource(phaseName)};this.ground=${groundName};this.wormAt=${pathName};this.phase=${phaseName};`, ctx);

// X 光着色器里的地面高度（GLSL 字符串）
const glsl = find(/float groundHeight\(vec2 p\)\{return ([^;]+);\}/, '着色器里的 groundHeight')[1];
const shaderGround = vm.runInNewContext(`(function(x,y){const p={x,y};const sin=Math.sin,cos=Math.cos;return ${glsl};})`, { Math });

const RINGS = 48;
module.exports = { DIR, html, find, ground: ctx.ground, wormAt: ctx.wormAt, phase: ctx.phase, shaderGround, RINGS };
