// 发布入口：页面引用的文件都在、体积不超、只连两个地方、只放公开过的歌、演示牌真的藏得住。
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const DIR=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(DIR,f),'utf8');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const js=fs.readdirSync(path.join(DIR,'js')).map(f=>'js/'+f);

test('页面引用的脚本、样式都在，整页不超过 6MB',()=>{
  const refs=[...read('index.html').matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m=>m[1].split('?')[0]);
  assert.ok(refs.length>=5); for(const r of refs) assert.ok(fs.existsSync(path.join(DIR,r)),r+' 不存在');
  const size=['index.html','styles.css','js','assets'].flatMap(p=>fs.statSync(path.join(DIR,p)).isDirectory()?walk(path.join(DIR,p)):[path.join(DIR,p)]).reduce((n,f)=>n+fs.statSync(f).size,0);
  assert.ok(size<6e6,`${size} 字节`);
});
test('只连自己的办公室接口、自己网站上的歌、四扇门和分享图',()=>{
  const urls=[...['index.html','styles.css',...js].map(read).join('\n').matchAll(/https?:\/\/[^\s"'`)<>]+/g)].map(m=>m[0]).filter(u=>!u.startsWith('http://www.w3.org/'));
  assert.ok(urls.length); for(const u of urls) assert.match(u,/^https:\/\/(mac-mini\.tail791fb9\.ts\.net:8443\/office\/(api\/state|visit|treat)$|aliceljy\.xyz\/(songs\/|videos\/$)|play\.aliceljy\.xyz\/(#games|#3d|ai-office\/|paper-house\/assets\/share\.jpg)$)/,u);
  assert.ok(fs.statSync(path.join(DIR,'assets','share.jpg')).size<200e3,'分享图太大');
});
test('歌单和像素办公室 K 房是同一批公开过的歌',()=>{
  const office=fs.readFileSync(path.join(DIR,'..','ai-office','office.js'),'utf8'); const i=office.indexOf('const SONGS = [');
  const pub=[...office.slice(i,office.indexOf(']];',i)).matchAll(/\['([a-z]+)',/g)].map(m=>m[1]).sort();
  const here=[...read('js/config.js').matchAll(/key:\s*["']([a-z]+)["']/g)].map(m=>m[1]).filter(k=>pub.includes(k)||/^[a-z]+$/.test(k)).sort();
  assert.equal(pub.length,7); assert.deepEqual([...new Set(here)],pub);
});
test('标了 hidden 的牌子一定看不见',()=>{
  assert.match(read('styles.css'),/\[hidden\]\s*\{\s*display:\s*none\s*!important/);
});
