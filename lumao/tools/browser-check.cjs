// Browser acceptance for 撸猫撸了一手毛, run by hand (not part of CI). Needs a Playwright install; uses its bundled Chromium.
//   python3 -m http.server 8972 --bind 127.0.0.1            (inside lumao/)
//   NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <output-dir> [page-url]
// page-url defaults to http://127.0.0.1:8972/index.html; online it is https://aliceljy.github.io/playground/lumao/
// Writes screenshots and report.json into <output-dir>; exits 1 when any check fails. Read the screenshots: green here
// only means the page runs, lays out and reacts to a real drag; how the fur feels and the purr sounds still needs a person.
const {chromium}=require('playwright');
const fs=require('fs');
const out=process.argv[2]||'check-out',base=process.argv[3]||'http://127.0.0.1:8972/index.html';
const page0=new URL(base),dir=page0.pathname.replace(/[^/]*$/,'');
const rel=u=>{const x=new URL(u);return x.origin===page0.origin&&x.pathname.startsWith(dir)?x.pathname.slice(dir.length):null;};
const STATES={stand:['purr','look','warn','bite','lick'],belly:['purr','look','warn','bite','lick'],sleep:['drowsy','awake','purr','look','warn','bite','lick']};
const CATS=['xiaoju','sanhua','nainiu','heimao','lihua','lanmao','jinjianceng','meiduan','budou'];
const catDir=(c,p)=>c==='xiaoju'?`assets/${p}`:`assets/cats/${c}/${p}`;
const ALLOWED=new Set(['','index.html','src/core.js','src/cat-data.js','src/cats.js','src/game.js','assets/thumb.webp','src/core.js?v=20261128d','src/cat-data.js?v=20261128d','src/game.js?v=20261128d',
  'assets/sfx/meow-cute.mp3','assets/sfx/meow-ask.mp3','assets/sfx/meow-startle.mp3','assets/sfx/meow-wake.mp3','assets/sfx/meow-bite.mp3','assets/sfx/hiss.mp3',
  ...CATS.flatMap(c=>[`assets/cats/${c}/thumb.webp`,...Object.entries(STATES).flatMap(([p,ss])=>[`${catDir(c,p)}/data.json`,`${catDir(c,p)}/cat-base.webp`,`${catDir(c,p)}/cat-masks.png`,...ss.map(s=>`${catDir(c,p)}/cat-${s}.webp`)])])]);
fs.mkdirSync(out,{recursive:true});
// interaction runs at 1× pixels: on a software renderer (SwiftShader) 3× makes one stroke take ~8 s, far from a person's pace
const SIZES={iphone1x:{viewport:{width:390,height:664},deviceScaleFactor:1,hasTouch:true,isMobile:true},android1x:{viewport:{width:412,height:700},deviceScaleFactor:1,hasTouch:true,isMobile:true},
  iphone:{viewport:{width:390,height:664},deviceScaleFactor:3,hasTouch:true,isMobile:true},
  android:{viewport:{width:412,height:700},deviceScaleFactor:2.625,hasTouch:true,isMobile:true},
  desktop:{viewport:{width:1280,height:720},deviceScaleFactor:1}};
const report={base,checks:[]};let failed=0;
const check=(name,pass,detail)=>{report.checks.push({name,pass:!!pass,detail});if(!pass)failed++;console.log(pass?'ok  ':'FAIL',name,detail==null?'':JSON.stringify(detail));};
const url=q=>base.replace(/[?#].*$/,'')+q;
const inside=(r,vw,vh,m)=>r.x>=m&&r.y>=m&&r.x+r.w<=vw-m&&r.y+r.h<=vh-m;
const overlap=(a,b)=>!!(a&&b&&a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h);

(async()=>{
  const browser=await chromium.launch();report.browser=browser.version();
  async function open(query,size){
    const ctx=await browser.newContext(SIZES[size]),page=await ctx.newPage(),errors=[],stray=[];
    page.on('pageerror',e=>errors.push(e.message));
    // Chromium refuses navigator.vibrate until the first tap; that console line is expected, everything else counts
    page.on('console',m=>{if(m.type()==='error'&&!/vibrate/.test(m.text()))errors.push(m.text());});
    page.on('request',r=>{const u=r.url();if(u.startsWith('data:'))return;const p=rel(u);if(p==null||!ALLOWED.has(p))stray.push(u);});
    await page.goto(url(query),{waitUntil:'domcontentloaded',timeout:60000});
    await page.waitForFunction(()=>window.__lumao&&window.__lumao.ready,null,{polling:100,timeout:30000});
    return{ctx,page,errors,stray};
  }
  const probe=p=>p.evaluate(()=>window.__lumao.probe());
  // which real recordings the page actually started (meows, hiss); it only counts what went to the speakers with sound on
  const sounds=p=>p.evaluate(()=>window.__lumao.sounds());
  const box=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s);if(!e||e.hidden)return null;const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};},sel);
  // fur units (x across the side back→belly, y along head→tail) → css px, through the page's own mapping
  const toCss=(page,x,y)=>page.evaluate(([x,y])=>{const p=window.__lumao.coreToCss(x,y);return{X:p[0],Y:p[1]};},[x,y]);
  async function drag(page,l,x0,y0,x1,y1,steps,shot){
    const a=await toCss(page,x0,y0),b=await toCss(page,x1,y1);await page.mouse.move(a.X,a.Y);await page.mouse.down();
    for(let k=1;k<=steps;k++){const t=k/steps;await page.mouse.move(a.X+(b.X-a.X)*t,a.Y+(b.Y-a.Y)*t);await page.waitForTimeout(16);
      if(shot&&k===Math.round(steps*0.66))await page.screenshot({path:shot});}
    await page.mouse.up();await page.waitForTimeout(120);
  }

  // layout on three viewports: the whole cat inside the visible area; hand + label, hint and sound button clear of her
  for(const pose of ['stand','belly','sleep'])for(const size of ['iphone','android','desktop']){
    const {ctx,page,errors,stray}=await open(`?pose=${pose}&view=hero`,size);
    const pr=await probe(page),l=pr.layout,cat=l.cat;
    const tag=`${pose}/${size}`;
    check(`${tag}: reports the pose it was asked for`,pr.pose===pose,pr.pose);
    const catb=await box(page,'#cat'),snd0=await box(page,'#sound');
    check(`${tag}: the cat picker button is inside the viewport, clear of the cat, the hand label and the sound button`,catb&&inside(catb,l.VW,l.VH,2)&&!overlap(catb,cat)&&!overlap(catb,l.label)&&!overlap(catb,l.hand)&&!overlap(catb,snd0),{catb,cat,label:l.label,snd0});
    check(`${tag}: whole cat inside the viewport`,inside(cat,l.VW,l.VH,4),cat);
    check(`${tag}: hand and its label clear of the cat`,!overlap(l.hand,cat)&&!overlap(l.label,cat)&&inside(l.label,l.VW,l.VH,2),{hand:l.hand,label:l.label,cat});
    const hint=await box(page,'#hint'),snd=await box(page,'#sound'),bar=await box(page,'#poses');
    check(`${tag}: hint shown on a fresh page and below the cat`,pr.hint&&hint&&hint.y>=cat.y+cat.h-6,{hint,catBottom:cat.y+cat.h});
    check(`${tag}: sound button clear of the cat`,!overlap(snd,cat),{snd,cat});
    check(`${tag}: pose buttons inside the viewport, clear of the cat and the hint`,bar&&inside(bar,l.VW,l.VH,2)&&!overlap(bar,cat)&&!overlap(bar,hint),{bar,hint});
    check(`${tag}: she starts as she should (${pose==='sleep'?'asleep':'awake, calm'})`,pose==='sleep'?pr.state==='sleep'&&pr.head==='base':pr.state==='idle'&&pr.head==='base',[pr.state,pr.head]);
    report[tag]={renderer:await page.evaluate(()=>window.__lumao.renderer()),cat,hand:l.hand,Lc:l.Lc};
    await page.screenshot({path:`${out}/hero-${pose}-${size}.png`});
    check(`${tag}: no page errors`,!errors.length,errors);check(`${tag}: no outside requests`,!stray.length,stray);
    await ctx.close();
  }

  // real input with the grain (down the back): combs her, makes her happy, puts hair on the hand; tapping the hand claps it off
  {
    const {ctx,page,errors}=await open('','iphone1x');
    const l=(await probe(page)).layout,before=await probe(page);
    check('fresh page: she stands in profile, calm',before.head==='base'&&before.state==='idle',[before.head,before.state]);
    await drag(page,l,0.14,0.12,0.14,0.9,18,`${out}/drag-mid.png`);
    const one=await probe(page);
    check('real drag: the hint goes away after the first stroke',!one.hint,one.hint);
    for(let i=0;i<8;i++)await drag(page,l,0.1+(i%3)*0.06,0.12,0.1+(i%3)*0.06,0.9,18);
    const after=await probe(page);
    check('real drag: the back is flatter and shinier',after.backMess<before.backMess-0.05&&after.backShine>before.backShine+0.1,{before:[before.backMess,before.backShine],after:[after.backMess,after.backShine]});
    check('real drag: nine strokes with the grain make her happy (eyes shut)',after.happy&&after.state==='happy'&&after.head==='purr',[after.state,after.head]);
    check('real drag: hair stuck to the hand',after.hairsCore>0,after.hairsCore);
    let snd=await sounds(page);
    check('sound: all six recordings load after the first touch',snd.loaded===6,snd);
    check('sound: she meows once when the purring starts',snd.played.filter(n=>n==='meow-cute').length===1,snd.played);
    await page.waitForTimeout(1800);
    const landed=await probe(page);
    check('loose hair flies to the hand in the corner',landed.hairsShown>0&&landed.hairsShown<=landed.hairsCore,{shown:landed.hairsShown,core:landed.hairsCore});
    await page.screenshot({path:`${out}/after-strokes.png`});
    await page.mouse.click(l.hand.x+l.hand.w*0.5,l.hand.y+l.hand.h*0.6);await page.waitForTimeout(150);
    const clap=await probe(page);
    check('tapping the hand claps the hair off',clap.hairsShown===0&&clap.hairsCore===0&&clap.airborne>0,{shown:clap.hairsShown,core:clap.hairsCore,airborne:clap.airborne});
    snd=await sounds(page);check('sound: the clap startles a meow out of her',snd.played.at(-1)==='meow-startle',snd.played);
    await page.screenshot({path:`${out}/clap-real.png`});
    check('with-the-grain page: no page errors',!errors.length,errors);
    await ctx.close();
  }
  // real input against the grain: the fur stands up and she looks back; the space key strokes her with the grain
  {
    const {ctx,page,errors}=await open('','android1x');
    const l=(await probe(page)).layout;
    for(let i=0;i<2;i++)await drag(page,l,0.12,0.9,0.12,0.15,16);
    await page.waitForTimeout(400);
    const pr=await probe(page);
    check('real drag against the grain: fur stands up and she looks back',pr.look&&pr.head==='look'&&pr.backMess>0.25,{look:pr.look,state:pr.state,mess:pr.backMess});
    const ask=await sounds(page);check('sound: looking back at you comes with a questioning 喵？, just once',ask.played.filter(n=>n==='meow-ask').length===1,ask.played);
    await page.screenshot({path:`${out}/against-real.png`});
    await page.keyboard.press('Space');await page.waitForTimeout(700);
    const k=await probe(page);
    check('space key strokes her with the grain',k.backMess<pr.backMess,{before:pr.backMess,after:k.backMess});
    check('against-the-grain page: no page errors',!errors.length,errors);
    await ctx.close();
  }
  // haptics: with the sound switched off, a purring cat under a moving finger still buzzes, long enough to feel (>= 25 ms each)
  {
    const ctx=await browser.newContext(SIZES.android1x),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{window.__vib=[];navigator.vibrate=p=>{window.__vib.push(p);return true;};});
    await page.goto(url(''),{waitUntil:'domcontentloaded',timeout:60000});
    await page.waitForFunction(()=>window.__lumao&&window.__lumao.ready,null,{polling:100,timeout:60000});
    await page.click('#sound');
    const l=(await probe(page)).layout;
    for(let i=0;i<8&&!(await probe(page)).happy;i++)await drag(page,l,0.12+(i%3)*0.06,0.12,0.12+(i%3)*0.06,0.9,12);
    // keep the finger down and moving while she purrs
    const a=await toCss(page,0.15,0.2),b=await toCss(page,0.15,0.85);await page.mouse.move(a.X,a.Y);await page.mouse.down();
    for(let k=0;k<60;k++){const f=(k%20)/20;await page.mouse.move(a.X+(b.X-a.X)*f,a.Y+(b.Y-a.Y)*f);await page.waitForTimeout(30);}
    await page.mouse.up();
    const vib=await page.evaluate(()=>window.__vib);const purrs=vib.filter(p=>Array.isArray(p)&&p.length>=5);
    check('haptics: sound off, purring under the finger still buzzes',purrs.length>=1,{calls:vib.length,purrs:purrs.length});
    check('haptics: every buzz is at least 25 ms',vib.every(p=>(Array.isArray(p)?p.filter((_,i)=>i%2===0):[p]).every(ms=>ms>=25)),vib.slice(0,4));
    await page.mouse.click(l.hand.x+l.hand.w*0.5,l.hand.y+l.hand.h*0.6);await page.waitForTimeout(100);
    const after=await page.evaluate(()=>window.__vib);
    check('haptics: clapping the hair off buzzes',after.length>vib.length,{before:vib.length,after:after.length});
    const quiet=await sounds(page);check('sound off: not a single meow or hiss plays',quiet.played.length===0,quiet.played);
    check('haptics page: no page errors',!errors.length,errors);await ctx.close();
  }
  // the pose buttons switch her; asleep, gentle real strokes wake her through half-awake; one stroke against the grain wakes her at once
  {
    const {ctx,page,errors}=await open('','iphone1x');
    await page.click('#poses button[data-pose="sleep"]');
    await page.waitForFunction(()=>window.__lumao.ready&&window.__lumao.probe().pose==='sleep',null,{polling:100,timeout:30000});
    let pr=await probe(page);const l=pr.layout;
    check('pose button: 睡着 switches to the sleeping cat, asleep',pr.pose==='sleep'&&pr.state==='sleep'&&pr.head==='base'&&pr.hint,[pr.pose,pr.state,pr.head]);
    const seen=new Set();
    for(let i=0;i<2;i++){await drag(page,l,0.12+i*0.06,0.12,0.12+i*0.06,0.9,18);seen.add((await probe(page)).state);}
    pr=await probe(page);
    check('asleep: two gentle strokes and she is still asleep',pr.state==='sleep',[pr.state,pr.sleep]);
    for(let i=0;i<10&&['sleep','drowsy'].includes((await probe(page)).state);i++){await drag(page,l,0.1+(i%3)*0.06,0.12,0.1+(i%3)*0.06,0.9,18);const q=await probe(page);seen.add(q.state);if(q.state==='drowsy')await page.screenshot({path:`${out}/sleep-drowsy-real.png`});}
    pr=await probe(page);
    const wk=await sounds(page);check('sound: woken gently she gives a soft meow (and no purr-meow while asleep)',wk.played.includes('meow-wake')&&!wk.played.includes('meow-startle'),wk.played);
    check('asleep: more gentle strokes wake her, through half-awake',seen.has('drowsy')&&!['sleep','drowsy'].includes(pr.state)&&pr.sleep<0.15,{seen:[...seen],state:pr.state,sleep:pr.sleep});
    await page.screenshot({path:`${out}/sleep-awake-real.png`});
    check('sleep page: no page errors',!errors.length,errors);
    await ctx.close();
  }
  {
    const {ctx,page,errors}=await open('?pose=sleep','android1x');const l=(await probe(page)).layout;
    await drag(page,l,0.12,0.9,0.12,0.15,16);await page.waitForTimeout(300);
    const pr=await probe(page);
    check('asleep: one stroke against the grain wakes her at once',pr.sleep<0.15&&!['sleep','drowsy'].includes(pr.state),[pr.state,pr.sleep]);
    const rw=await sounds(page);check('sound: woken rudely she gives a startled meow',rw.played.includes('meow-startle'),rw.played);
    check('rude-wake page: no page errors',!errors.length,errors);await ctx.close();
  }
  // on her back the belly is a trap: real non-stop strokes get her purring, then the warning, then the grab
  {
    const {ctx,page,errors}=await open('?pose=belly','iphone1x');const l=(await probe(page)).layout;const seen=new Set();let warnShot=false;
    for(let i=0;i<30&&(await probe(page)).bites===0;i++){await drag(page,l,0.1+(i%3)*0.06,0.12,0.1+(i%3)*0.06,0.9,12);const q=await probe(page);seen.add(q.state);if(q.happy)seen.add('purred');
      if(q.state==='warn'&&!warnShot){warnShot=true;await page.screenshot({path:`${out}/belly-warn-real.png`});}}
    const pr=await probe(page);
    check('belly: purrs first, warns, then grabs',seen.has('purred')&&seen.has('warn')&&pr.bites>=1,{seen:[...seen],bites:pr.bites});
    const bs=(await sounds(page)).played,hi=bs.indexOf('hiss'),bi=bs.indexOf('meow-bite');
    check('sound: when she gets angry she hisses, before the bite meow',hi>=0&&bi>hi,bs);
    await page.screenshot({path:`${out}/belly-after-real.png`});
    check('belly page: no page errors',!errors.length,errors);await ctx.close();
  }
  // ---------- the other cats ----------
  // every cat in every pose: her own pictures load, the whole cat is inside the phone viewport, nothing outside is fetched
  for(const c of CATS.slice(1))for(const pose of ['stand','belly','sleep']){
    const {ctx,page,errors,stray}=await open(`?cat=${c}&pose=${pose}&view=hero`,'iphone');const pr=await probe(page),l=pr.layout,tag=`${c}/${pose}`;
    check(`${tag}: reports the cat and pose it was asked for`,pr.cat===c&&pr.pose===pose,[pr.cat,pr.pose]);
    check(`${tag}: whole cat inside the viewport, clear of the hand and its label`,inside(l.cat,l.VW,l.VH,4)&&!overlap(l.hand,l.cat)&&!overlap(l.label,l.cat),l.cat);
    const catb=await box(page,'#cat');check(`${tag}: picker button clear of her`,catb&&!overlap(catb,l.cat),{catb,cat:l.cat});
    await page.waitForTimeout(150);await page.screenshot({path:`${out}/cat-${c}-${pose}.png`});
    check(`${tag}: no page errors`,!errors.length,errors);check(`${tag}: no outside requests`,!stray.length,stray);await ctx.close();
  }
  // the picker: opens from the button, shows every cat with a face that loaded, picking one swaps the cat and keeps the pose and the hair on your hand; the choice survives a reload
  {
    const {ctx,page,errors}=await open('?pose=sleep','iphone1x');
    await page.click('#cat');await page.waitForTimeout(250);
    const sheet=await page.evaluate(()=>{const s=document.getElementById('cats'),bs=[...document.querySelectorAll('#catlist button')];const r=document.getElementById('catlist').getBoundingClientRect();
      return{open:!s.hidden,n:bs.length,faces:bs.filter(b=>{const i=b.querySelector('img');return i.complete&&i.naturalWidth>0;}).length,pressed:bs.filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.dataset.cat),
        fits:r.left>=0&&r.right<=innerWidth+0.5&&r.top>=0&&r.bottom<=innerHeight+0.5,small:bs.filter(b=>{const q=b.getBoundingClientRect();return q.width<44||q.height<44;}).length};});
    check('picker: opens with all the cats, every face loaded, the current one marked',sheet.open&&sheet.n===CATS.length&&sheet.faces===CATS.length&&sheet.pressed.join()==='xiaoju',sheet);
    check('picker: the sheet fits the phone and every card is a big enough target',sheet.fits&&sheet.small===0,sheet);
    await page.screenshot({path:`${out}/picker.png`});
    await page.click('#catlist button[data-cat="sanhua"]');
    await page.waitForFunction(()=>window.__lumao.ready&&window.__lumao.probe().cat==='sanhua',null,{polling:100,timeout:30000});
    const pr=await probe(page),lab=await page.evaluate(()=>({btn:document.querySelector('#cat span').textContent,closed:document.getElementById('cats').hidden,aria:document.getElementById('fx').getAttribute('aria-label').slice(0,12)}));
    check('picker: picking 三花 swaps the cat, keeps the pose (asleep), closes the sheet and renames the button',pr.cat==='sanhua'&&pr.pose==='sleep'&&pr.state==='sleep'&&lab.closed&&lab.btn==='三花'&&lab.aria.includes('三花'),{pr:[pr.cat,pr.pose,pr.state],lab});
    await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__lumao&&window.__lumao.ready,null,{polling:100,timeout:30000});
    const again=await probe(page);check('picker: the choice is remembered after a reload',again.cat==='sanhua',again.cat);
    await page.click('#cat');await page.keyboard.press('Escape');await page.waitForTimeout(100);
    check('picker: Escape closes it',await page.evaluate(()=>document.getElementById('cats').hidden),null);
    check('picker page: no page errors',!errors.length,errors);await ctx.close();
  }
  // picking again while a cat is still loading: the later choice wins (2026-12-08 patrol; it used to be dropped without a word).
  // 三花's files are held back 1.5 s so the second tap always lands while she is on her way.
  {
    const slow=async page=>page.route('**/assets/cats/sanhua/**',async r=>{await new Promise(ok=>setTimeout(ok,1500));r.continue().catch(()=>{});});
    const pick=async(page,c)=>{await page.click('#cat');await page.waitForTimeout(120);await page.click(`#catlist button[data-cat="${c}"]`);};
    const settle=async page=>{await page.waitForTimeout(2600);await page.waitForFunction(()=>window.__lumao.ready,null,{polling:100,timeout:30000});
      return page.evaluate(()=>{const p=window.__lumao.probe();return{cat:p.cat,pose:p.pose,btn:document.querySelector('#cat span').textContent,
        marked:[...document.querySelectorAll('#catlist button[aria-pressed="true"]')].map(b=>b.dataset.cat).join(),poseMarked:[...document.querySelectorAll('#poses button[aria-pressed="true"]')].map(b=>b.dataset.pose).join()};});};
    let {ctx,page,errors}=await open('?cat=xiaoju','iphone1x');await slow(page);
    await pick(page,'sanhua');await page.waitForTimeout(150);await pick(page,'heimao');
    const a=await settle(page);
    check('picker: 三花 then 黑猫 while 三花 is still loading ends on 黑猫',a.cat==='heimao'&&a.btn==='黑猫'&&a.marked==='heimao',a);
    await page.screenshot({path:`${out}/picker-second-choice.png`});
    check('second-choice page: no page errors',!errors.length,errors);await ctx.close();
    ({ctx,page,errors}=await open('?cat=xiaoju','iphone1x'));await slow(page);
    await pick(page,'sanhua');await page.waitForTimeout(150);await pick(page,'xiaoju');
    const b=await settle(page);
    check('picker: 三花 then back to 小橘 while 三花 is still loading stays on 小橘',b.cat==='xiaoju'&&b.btn==='小橘'&&b.marked==='xiaoju',b);
    await ctx.close();
    ({ctx,page,errors}=await open('?cat=xiaoju','iphone1x'));await slow(page);
    await pick(page,'sanhua');await page.waitForTimeout(150);await page.click('#poses button[data-pose="sleep"]');
    const c=await settle(page);
    check('picker: 三花 then 「睡着」 while she is still loading ends on 三花 asleep',c.cat==='sanhua'&&c.pose==='sleep'&&c.btn==='三花'&&c.poseMarked==='sleep',c);
    check('second-choice pages: no page errors',!errors.length,errors);await ctx.close();
  }
  // 三花 has a temper: the same real strokes with the grain that only make 小橘 purr get a purr first and then a hiss out of her
  {
    const {ctx,page,errors}=await open('?cat=sanhua','iphone1x');const l=(await probe(page)).layout;const seen=[];
    for(let i=0;i<16&&!seen.includes('warn');i++){await drag(page,l,0.1+(i%3)*0.06,0.12,0.1+(i%3)*0.06,0.9,14);const p=await probe(page);if(seen.at(-1)!==p.state)seen.push(p.state);
      if(p.state==='warn')await page.screenshot({path:`${out}/sanhua-warn-real.png`});}
    const snd=await sounds(page);
    check('三花: real strokes with the grain make her purr first, then she has had enough',seen.includes('happy')&&seen.includes('warn')&&seen.indexOf('happy')<seen.indexOf('warn'),seen);
    check('三花: the warning comes with the hiss',snd.played.includes('hiss'),snd.played);
    check('三花 page: no page errors',!errors.length,errors);await ctx.close();
  }
  // loose hair is the colour of the fur under the finger: dark off the black cat, never the first cat's orange
  {
    const {ctx,page,errors}=await open('?cat=heimao','iphone1x');const l=(await probe(page)).layout;
    for(let i=0;i<4;i++)await drag(page,l,0.1+(i%3)*0.06,0.12,0.1+(i%3)*0.06,0.9,14);
    const cols=await page.evaluate(()=>window.__lumao.hairColours());
    const lum=cols.map(c=>{const m=c.match(/\d+/g);return m&&m.length>=3?(+m[0]+ +m[1]+ +m[2])/3:parseInt(c.slice(1,3),16)*0.33+parseInt(c.slice(3,5),16)*0.33+parseInt(c.slice(5,7),16)*0.33;});
    check('黑猫: the hair that comes off is dark',cols.length>=5&&lum.filter(v=>v<110).length>=cols.length*0.8,{n:cols.length,sample:cols.slice(0,5)});
    await page.waitForTimeout(600);await page.screenshot({path:`${out}/heimao-hair.png`});
    check('黑猫 page: no page errors',!errors.length,errors);await ctx.close();
  }
  for(const [q,ok] of [['cat=sanhua&view=warn',p=>p.state==='warn'&&p.head==='warn'],['cat=sanhua&view=bite',p=>p.state==='bite'&&p.head==='bite'],['cat=budou&view=furry',p=>p.handLevel>=3],
    ['cat=lanmao&view=smooth',p=>p.state==='happy'&&p.head==='purr'],['cat=nainiu&pose=belly&view=bite',p=>p.state==='bite'&&p.head==='bite'],['cat=lihua&view=ruffle',p=>p.look&&(p.head==='look'||p.head==='warn')],['cat=heimao&pose=sleep&view=awake',p=>p.sleep<0.15]]){
    const {ctx,page,errors}=await open('?'+q,'iphone');const pr=await probe(page);
    check(`view ${q}: reached`,ok(pr),{state:pr.state,head:pr.head,look:pr.look,hand:pr.handLevel});
    await page.waitForTimeout(200);await page.screenshot({path:`${out}/view-${q.replace(/[&=]/g,'-')}.png`});check(`view ${q}: no page errors`,!errors.length,errors);await ctx.close();
  }
  // fixed views report the state they were asked for
  const want={hero:p=>p.state==='idle'&&p.head==='base',smooth:p=>p.state==='happy'&&p.head==='purr'&&p.backShine>0.6,rump:p=>p.butt>20&&p.arch>10,ruffle:p=>p.look&&p.head==='look'&&p.backMess>0.25,
    warn:p=>p.state==='warn'&&p.head==='warn'&&p.crouch>5,bite:p=>p.state==='bite'&&p.head==='bite',
    furry:p=>p.handLevel>=3,clap:p=>p.hairsShown===0&&p.airborne>0};
  want['sleep:hero']=p=>p.state==='sleep'&&p.head==='base';want['sleep:drowsy']=p=>p.state==='drowsy'&&p.head==='drowsy';
  want['sleep:awake']=p=>!['sleep','drowsy'].includes(p.state)&&p.sleep<0.15;want['sleep:ruffle']=p=>p.look&&p.head==='look';
  want['belly:warn']=p=>p.state==='warn'&&p.head==='warn';want['belly:bite']=p=>p.state==='bite'&&p.head==='bite';
  for(const key of Object.keys(want)){
    const [pose,v]=key.includes(':')?key.split(':'):['stand',key];
    const {ctx,page,errors}=await open(`?pose=${pose}&view=${v}`,'iphone');const pr=await probe(page);
    check(`view ${key}: reached`,pr.view===v&&pr.pose===pose&&want[key](pr),{state:pr.state,look:pr.look,mess:pr.backMess,shine:pr.backShine,hand:pr.handLevel,shown:pr.hairsShown,air:pr.airborne});
    await page.waitForTimeout(200);await page.screenshot({path:`${out}/view-${pose}-${v}.png`});
    check(`view ${key}: no page errors`,!errors.length,errors);await ctx.close();
  }
  await browser.close();
  report.failed=failed;fs.writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2));
  console.log(failed?`${failed} check(s) failed`:'all checks passed');process.exit(failed?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
