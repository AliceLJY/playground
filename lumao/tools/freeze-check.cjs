// Freeze check for 撸猫撸了一手毛, run by hand (not part of CI: it needs a real browser and takes about two minutes).
//   python3 -m http.server 8972 --bind 127.0.0.1            (inside lumao/)
//   NODE_PATH="$(npm root -g)" node tools/freeze-check.cjs <output-dir> [page-url]
// page-url defaults to http://127.0.0.1:8972/index.html
// On a desktop and a phone viewport it strokes the cat with real input, switches through the poses and a second cat, and
// records how long the page went without drawing a frame; then it takes the WebGL context away, with and without giving it
// back, and kills the GPU process. Writes screenshots and freeze.json into <output-dir>; exits 1 when any check fails.
// The version before 2026-12-14 fails it: lying her down stopped the page for tens of seconds, and a lost context left it blank.
const {chromium}=require('playwright');
const fs=require('fs');
const out=process.argv[2]||'check-out',base=process.argv[3]||'http://127.0.0.1:8972/index.html';
fs.mkdirSync(out,{recursive:true});
const FREEZE=1000;      // ms without a frame that counts as a freeze
const STROKE_P95=60;    // ms per frame while stroking
const TEXTURE_MB=80;    // three poses of one cat are about 70 MB
const GPU=['--use-angle='+(process.platform==='darwin'?'metal':'default'),'--enable-gpu','--ignore-gpu-blocklist'];
const SIZES={desktop:{ctx:{viewport:{width:1064,height:501},deviceScaleFactor:1},cpu:1},
  phone:{ctx:{viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true},cpu:6}};
const report={base,checks:[],numbers:{}};let failed=0;
const check=(name,pass,detail)=>{report.checks.push({name,pass:!!pass,detail});if(!pass)failed++;console.log(pass?'ok  ':'FAIL',name,detail==null?'':JSON.stringify(detail));};
const stats=a=>{a=a.slice().sort((x,y)=>x-y);const q=p=>+(a[Math.min(a.length-1,Math.floor(a.length*p))]||0).toFixed(1);return{frames:a.length,median:q(0.5),p95:q(0.95),longest:+(a.at(-1)||0).toFixed(0)};};
// every gap between animation frames, the bytes held in WebGL textures, and the page's own context, kept for the loss tests
function instrument(){
  const R=window.__freeze={frames:[],tex:new Map(),gl:null};let last=0;
  const loop=t=>{if(last)R.frames.push([t,t-last]);last=t;requestAnimationFrame(loop);};requestAnimationFrame(loop);
  const G=WebGLRenderingContext.prototype,active=G.activeTexture,bind=G.bindTexture,image=G.texImage2D,del=G.deleteTexture,bound={};let unit=0;
  G.activeTexture=function(u){unit=u;R.gl=this;return active.call(this,u);};
  G.bindTexture=function(t,x){bound[unit]=x;return bind.call(this,t,x);};
  G.texImage2D=function(...a){const px=a.length>6?a[3]*a[4]:a[5].naturalWidth*a[5].naturalHeight;if(!this.isContextLost())R.tex.set(bound[unit],px*4);return image.apply(this,a);};
  G.deleteTexture=function(t){R.tex.delete(t);return del.call(this,t);};
}

(async()=>{
  const browser=await chromium.launch({args:GPU});report.browser=browser.version();
  async function open(size){
    const ctx=await browser.newContext(SIZES[size].ctx),page=await ctx.newPage(),errors=[];page.setDefaultTimeout(300000);
    page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(instrument);
    const cdp=await ctx.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:SIZES[size].cpu});
    await page.goto(base);await page.waitForFunction(()=>window.__lumao&&window.__lumao.ready,null,{polling:100});await page.waitForTimeout(800);
    return{ctx,page,errors};
  }
  const now=page=>page.evaluate(()=>performance.now());
  const framesSince=(page,t)=>page.evaluate(t=>window.__freeze.frames.filter(f=>f[0]>=t).map(f=>f[1]),t);
  const pose=page=>page.evaluate(()=>{const p=window.__lumao.probe();return p.cat+'/'+p.pose;});
  async function stroke(page,secs){
    const t=await now(page),a=await page.evaluate(()=>[window.__lumao.coreToCss(0.14,0.14),window.__lumao.coreToCss(0.14,0.88)]),end=Date.now()+secs*1000;
    for(let n=0;Date.now()<end;n++){const [p,q]=n%5===4?[a[1],a[0]]:a;await page.mouse.move(p[0],p[1]);await page.mouse.down();
      for(let k=1;k<=14;k++){await page.mouse.move(p[0]+(q[0]-p[0])*k/14,p[1]+(q[1]-p[1])*k/14);await page.waitForTimeout(16);}await page.mouse.up();}
    return stats(await framesSince(page,t));
  }
  async function change(page,want,click){const t=await now(page),t0=Date.now();await click();
    await page.waitForFunction(w=>{const p=window.__lumao.probe();return window.__lumao.ready&&p.cat+'/'+p.pose===w;},want,{polling:20});const ms=Date.now()-t0;
    await page.waitForTimeout(500);return{ms,longest:stats(await framesSince(page,t)).longest};}
  const toPose=(page,c,p)=>change(page,`${c}/${p}`,()=>page.evaluate(p=>document.querySelector(`#poses button[data-pose="${p}"]`).click(),p));
  const toCat=(page,c,p)=>change(page,`${c}/${p}`,()=>page.evaluate(c=>document.querySelector(`#catlist button[data-cat="${c}"]`).click(),c));
  const textures=page=>page.evaluate(()=>+([...window.__freeze.tex.values()].reduce((a,b)=>a+b,0)/1048576).toFixed(0));
  // how many pixels of the cat layer are opaque; read right after a frame, so an empty layer really reads as empty
  const catPixels=page=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>{const s=document.getElementById('gl'),c=document.createElement('canvas');c.width=100;c.height=100;const x=c.getContext('2d');x.drawImage(s,0,0,100,100);
    const d=x.getImageData(0,0,100,100).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>128)n++;ok(n);})));
  const bgPainted=page=>page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.drawImage(document.getElementById('bg'),0,0,1,1);return x.getImageData(0,0,1,1).data[3]>200;});
  const notice=page=>page.evaluate(()=>{const e=document.getElementById('nogl');return e.hidden?null:e.textContent;});

  for(const size of Object.keys(SIZES)){
    const {ctx,page,errors}=await open(size),n=report.numbers[size]={};
    n.renderer=await page.evaluate(()=>window.__lumao.renderer());
    n.stroke=await stroke(page,10);await page.screenshot({path:`${out}/freeze-${size}-stand.png`});
    check(`${size}: stroking runs without a freeze`,n.stroke.longest<FREEZE&&n.stroke.p95<STROKE_P95,n.stroke);
    for(const [key,go] of [['stand to belly',()=>toPose(page,'xiaoju','belly')],['belly to sleep',()=>toPose(page,'xiaoju','sleep')],['sleep to stand',()=>toPose(page,'xiaoju','stand')],
      ['another cat',()=>toCat(page,'sanhua','stand')],['another cat to belly',()=>toPose(page,'sanhua','belly')],['another cat to sleep',()=>toPose(page,'sanhua','sleep')],
      ['back to the first cat',()=>toCat(page,'xiaoju','sleep')],['back to standing',()=>toPose(page,'xiaoju','stand')]]){
      n[key]=await go();check(`${size}: ${key} does not freeze the page`,n[key].longest<FREEZE,n[key]);await page.screenshot({path:`${out}/freeze-${size}-${key.replace(/ /g,'-')}.png`});}
    n.textureMB=await textures(page);check(`${size}: pictures of cats no longer on screen are let go`,n.textureMB<=TEXTURE_MB,n.textureMB);
    n.strokeAfter=await stroke(page,5);check(`${size}: stroking is as smooth after all the switching`,n.strokeAfter.longest<FREEZE&&n.strokeAfter.p95<STROKE_P95,n.strokeAfter);
    check(`${size}: no page errors`,!errors.length,errors);await ctx.close();
  }
  // the context goes and comes back: she is drawn again where she was, with the same hair on your hand
  {
    const {ctx,page,errors}=await open('desktop');await stroke(page,2);await page.waitForTimeout(1500);
    const before={cat:await catPixels(page),pose:await pose(page),hairs:await page.evaluate(()=>window.__lumao.probe().hairsShown)};
    await page.evaluate(()=>{window.__lose=window.__freeze.gl.getExtension('WEBGL_lose_context');window.__lose.loseContext();});await page.waitForTimeout(500);
    const gone=await catPixels(page);await page.evaluate(()=>window.__lose.restoreContext());await page.waitForTimeout(1500);
    const after={cat:await catPixels(page),pose:await pose(page),hairs:await page.evaluate(()=>window.__lumao.probe().hairsShown)};
    check('context lost and restored: she comes back as she was',before.cat>200&&gone===0&&Math.abs(after.cat-before.cat)<before.cat*0.1&&after.pose===before.pose&&after.hairs===before.hairs&&await notice(page)===null,{before,gone,after});
    await page.screenshot({path:`${out}/lost-restored.png`});
    await toPose(page,'xiaoju','belly');check('context lost and restored: switching pose still works',await catPixels(page)>200);
    // lost while the next pose is on its way: the late pictures must not end up in the dead context
    await page.evaluate(()=>{document.querySelector('#poses button[data-pose="sleep"]').click();setTimeout(()=>{window.__lose.loseContext();setTimeout(()=>window.__lose.restoreContext(),250);},30);});
    await page.waitForTimeout(2500);check('context lost in the middle of a switch: the pose asked for is drawn',await pose(page)==='xiaoju/sleep'&&await catPixels(page)>200,[await pose(page),await catPixels(page)]);
    check('restored page: no page errors',!errors.length,errors);await ctx.close();
  }
  // the context goes for good: a sentence asks for a reload instead of an empty room
  {
    const {ctx,page,errors}=await open('desktop');
    await page.evaluate(()=>{window.__lose=window.__freeze.gl.getExtension('WEBGL_lose_context');window.__lose.loseContext();});await page.waitForTimeout(1000);
    const early=await notice(page);await page.waitForTimeout(4000);const late=await notice(page);
    check('context lost for good: after a few seconds the page says to open it again',early===null&&/重新打开/.test(late||''),{early,late});
    await page.screenshot({path:`${out}/lost-for-good.png`});
    await page.evaluate(()=>window.__lose.restoreContext());await page.waitForTimeout(1500);
    check('context back after all: the sentence goes and she is drawn',await notice(page)===null&&await catPixels(page)>200,[await notice(page),await catPixels(page)]);
    check('lost page: no page errors',!errors.length,errors);await ctx.close();
  }
  // lost again while the pictures are still being put back: each pose is loaded once, no second set is left behind
  {
    const ctx=await browser.newContext(SIZES.desktop.ctx),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(instrument);
    await page.addInitScript(()=>{const st=window.setTimeout;window.setTimeout=(f,ms,...a)=>st(f,ms===0?120:ms,...a);});   // a slow phone: every upload waits
    await page.goto(base);await page.waitForFunction(()=>window.__lumao&&window.__lumao.ready,null,{polling:100});
    await page.evaluate(()=>{const x=window.__lose=window.__freeze.gl.getExtension('WEBGL_lose_context');document.getElementById('gl').addEventListener('webglcontextlost',()=>window.__freeze.tex.clear());
      const st=window.setTimeout;x.loseContext();st(()=>x.restoreContext(),200);st(()=>x.loseContext(),600);st(()=>x.restoreContext(),800);});
    await page.waitForTimeout(5000);const held=await page.evaluate(()=>window.__freeze.tex.size),cat=await catPixels(page);
    check('context lost twice in a row: one set of pictures is held, and she is drawn',held===9&&cat>200&&!errors.length,{held,cat,errors});await ctx.close();
  }
  // a page that only manages a frame every 450 ms steps its quality down; at ten frames a second the notice still comes after three real seconds
  {
    const slow=async ms=>{const ctx=await browser.newContext(SIZES.desktop.ctx),page=await ctx.newPage();await page.addInitScript(instrument);
      await page.addInitScript(ms=>{window.requestAnimationFrame=f=>window.setTimeout(()=>f(performance.now()),ms);},ms);
      await page.goto(base);await page.waitForFunction(()=>window.__lumao&&window.__lumao.ready,null,{polling:100});return{ctx,page};};
    const a=await slow(450);await a.page.waitForTimeout(6000);const layers=await a.page.evaluate(()=>window.__lumao.probe().layers);
    check('very slow frames step the quality down',layers<10,layers);await a.ctx.close();
    const b=await slow(100);await b.page.evaluate(()=>window.__freeze.gl.getExtension('WEBGL_lose_context').loseContext());await b.page.waitForTimeout(4500);
    const said=await notice(b.page);check('slow page, context lost: the notice comes after three real seconds',/重新打开/.test(said||''),said);await b.ctx.close();
  }
  // touching the page before the first pictures are there does nothing, and breaks nothing
  {
    const ctx=await browser.newContext(SIZES.desktop.ctx),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(instrument);
    await page.route('**/cat-base.webp',async r=>{await new Promise(k=>setTimeout(k,2500));await r.continue();});
    await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForTimeout(600);await page.mouse.click(530,250);await page.keyboard.press('c');
    await page.waitForFunction(()=>window.__lumao&&window.__lumao.ready,null,{polling:100});await page.waitForTimeout(600);
    check('touched while loading: no page errors, and she still appears',!errors.length&&await catPixels(page)>200,errors);await ctx.close();
  }
  // the real thing: the GPU process dies, taking every canvas with it (the room behind her included)
  {
    const {ctx,page,errors}=await open('desktop');const b=await browser.newBrowserCDPSession();
    await page.evaluate(()=>{window.__gone=0;document.getElementById('gl').addEventListener('webglcontextlost',()=>window.__gone++);});
    await b.send('Browser.crashGpuProcess').catch(()=>{});await page.waitForTimeout(5000);
    const cat=await catPixels(page),room=await bgPainted(page),said=await notice(page),lost=await page.evaluate(()=>window.__gone);
    check('GPU process killed: the page really lost its context',lost>0,lost);
    check('GPU process killed: the cat and the room are drawn again, or the page says so',room&&cat>200&&said===null||/重新打开/.test(said||''),{cat,room,said});
    await page.screenshot({path:`${out}/gpu-killed.png`});
    check('GPU process killed: no page errors',!errors.length,errors);await ctx.close();
  }
  await browser.close();
  report.failed=failed;fs.writeFileSync(`${out}/freeze.json`,JSON.stringify(report,null,2));
  console.log(failed?`${failed} check(s) failed`:'all checks passed');process.exit(failed?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
