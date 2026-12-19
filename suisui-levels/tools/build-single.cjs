#!/usr/bin/env node
// Packs index.html + src/ + vendor/ into one self-contained HTML file (for phone tryouts and the artifact page).
// Each ES module is wrapped in a function scope so their top-level names cannot clash.
'use strict';
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),rd=(p)=>fs.readFileSync(path.join(root,p),'utf8');
function wrap(src,names,rename={}){
  let s=src.replace(/^export\s+\{[^}]*\};?\s*$/m,'').replace(/^export\s+(const|function|class|let)\s/mg,'$1 ').replace(/^import .*$/mg,'');
  const ret=names.map(n=>rename[n]?`${n}:${rename[n]}`:n).join(',');
  return `(()=>{\n${s}\nreturn {${ret}};\n})()`;
}
const engine=wrap(rd('vendor/dissolve-atlas.js'),['play','snapshot','cancelAll','DPR']);
const sound=wrap(rd('src/sound.js'),['Sound']);
const draw=wrap(rd('src/draw.js'),['draw','drawText','INK','PAL'],{drawText:'text'});
let game=rd('src/game.js').replace(/^import .*$/mg,'');
const mod=`const Engine=${engine};\nconst {Sound}=${sound};\nconst {draw,drawText,INK,PAL}=${draw};\n{\n${game}\n}`;
const notices=rd('THIRD_PARTY_NOTICES.md').replace(/--/g,'- -');
let html=rd('index.html')
  .replace('<script src="src/core.js"></script>',()=>`<script>\n${rd('src/core.js')}\n</script>`)
  .replace('<script type="module" src="src/game.js"></script>',()=>`<script type="module">\n${mod}\n</script>`)
  .replace('<head>',()=>`<head>\n<!--\n${notices}\n-->`);
module.exports={html};
if(require.main===module){
  const out=process.argv[2]||path.join(root,'dist','suisui-levels.html');
  fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,html);
  console.log('wrote',out,(html.length/1024).toFixed(1)+' KB');
}
