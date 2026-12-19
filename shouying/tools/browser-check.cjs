// NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <url> <out-dir>
// Real Chrome with touch: every menu button is on screen and tappable in each viewport, rings are judged where they are drawn,
// the sound button works on the menus, fixed views report their state without saving a best score, and a level 1 round is played
// by real taps to the result page. Screenshots still have to be opened and read: passing here does not prove the picture is right.
const {chromium}=require('playwright'),fs=require('node:fs');
const [base,out]=process.argv.slice(2);if(!base||!out)throw Error('URL and output directory required');fs.mkdirSync(out,{recursive:true});
const VIEWS={p390:[390,664,true],p412:[412,700,true],p360:[360,600,true],land:[700,340,true],desk:[1280,800,false]};
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true}),errors=[],checks=[];
  const check=(name,ok,data)=>{checks.push({name,ok:!!ok,data});console.log(`${ok?'PASS':'FAIL'} ${name}${ok||data===undefined?'':' '+JSON.stringify(data)}`);};
  const open=async(ctx,q='')=>{const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));await p.goto(base+q);await p.waitForFunction(()=>window.__PLAYTEST__?.ready,null,{polling:100});await p.waitForTimeout(300);return p;};
  const buttons=p=>p.evaluate(()=>[...document.querySelectorAll('button')].filter(e=>e.offsetParent).map(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return{id:e.id||'level '+e.dataset.lv,top:Math.round(r.top),bottom:Math.round(r.bottom),h:innerHeight,ok:r.top>=0&&r.bottom<=innerHeight&&r.height>=44&&!!hit&&e.contains(hit)};}));
  for(const [name,[width,height,touch]] of Object.entries(VIEWS)){
    const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1});
    const p=await open(ctx);let b=await buttons(p);
    check(`${name}: title buttons on screen and tappable`,b.length===7&&b.every(x=>x.ok),b.filter(x=>!x.ok));
    const heading=await p.locator('h1').boundingBox();check(`${name}: title text on screen`,heading.y>=0,heading);
    await p.screenshot({path:`${out}/${name}-title.png`});
    const scale=await p.evaluate(()=>{const c=document.getElementById('c'),r=c.getBoundingClientRect(),d=Math.min(2,devicePixelRatio);return[c.width/d/r.width,c.height/d/r.height];});
    check(`${name}: canvas is not stretched, rings are judged where they are drawn`,scale.every(v=>Math.abs(v-1)<.01),scale);
    for(const view of ['hero','stress','over']){
      await p.goto(`${base}?view=${view}`);await p.waitForTimeout(400);await p.screenshot({path:`${out}/${name}-${view}.png`});
      const got=await p.evaluate(()=>({view:document.documentElement.dataset.view,saved:Object.keys(localStorage).filter(k=>k.startsWith('shouying.best'))}));
      check(`${name}: ?view=${view} reports its state and saves no best score`,got.view===view&&!got.saved.length,got);
      if(view==='over'){b=await buttons(p);check(`${name}: result buttons on screen and tappable`,b.length===3&&b.every(x=>x.ok),b.filter(x=>!x.ok));}
    }
    await ctx.close();
  }
  {const ctx=await browser.newContext({viewport:{width:390,height:664},hasTouch:true,isMobile:true,deviceScaleFactor:2}),p=await open(ctx),seen=[];
    for(let lv=1;lv<=5;lv++){
      if(lv>1){await p.goto(base);await p.waitForFunction(()=>window.__PLAYTEST__?.ready,null,{polling:100});}
      await p.locator(`#lvs button[data-lv="${lv}"]`).tap();await p.locator('#bStart').tap();await p.waitForTimeout(1200);
      const h=await p.evaluate(()=>{const e=document.getElementById('hint'),r=e.getBoundingClientRect();return{text:e.textContent,op:+getComputedStyle(e).opacity,on:r.top>=0&&r.bottom<=innerHeight};});
      seen.push(h.text);await p.screenshot({path:`${out}/level-${lv}-start.png`});
      check(`level ${lv}: the play screen opens with this level's own line`,h.text.startsWith(`第${lv}关`)&&h.op>.5&&h.on,h);
    }
    check('the five level lines are all different',new Set(seen).size===5,seen);await ctx.close();}
  const ctx=await browser.newContext({viewport:{width:390,height:664},hasTouch:true,isMobile:true,deviceScaleFactor:2}),p=await open(ctx);
  await p.locator('#snd').tap({timeout:2000}).catch(()=>{});
  check('sound can be switched off from the title',await p.evaluate(()=>localStorage.getItem('shouying.snd'))==='0');
  await p.locator('#bStart').tap();let shots=0,clock=0;const t0=Date.now();
  while(Date.now()-t0<150000){ // gold fireflies add 3 s each, so a good round runs past 80 s
    const s=await p.evaluate(()=>__PLAYTEST__.snapshot());clock=s.el;if(s.phase==='over')break;
    const L=s.rings.find(r=>r.st==='on'&&r.lit&&!r.ember);if(L)await p.touchscreen.tap(L.x,L.y);
    if(shots<4&&Date.now()-t0>shots*8000+3000)await p.screenshot({path:`${out}/play-${++shots}.png`});
    await p.waitForTimeout(60);
  }
  const end=await p.evaluate(()=>{const s=__PLAYTEST__.snapshot();document.getElementById('bAgain').click();return{phase:s.phase,caught:s.caught,score:s.score,after:__PLAYTEST__.snapshot().phase,best:+localStorage.getItem('shouying.best.1')};});
  console.log('played round',JSON.stringify(end),`${((Date.now()-t0)/1000).toFixed(0)} s on the wall clock, ${clock.toFixed(0)} s of game time`);
  check('a round played by real taps catches fireflies and reaches the result page',end.phase==='over'&&end.caught>=15,end);
  check('a stray tap as the round ends does not skip the result page',end.after==='over',end);
  check('the best score is saved',end.best===end.score&&end.score>0,end);
  await p.waitForTimeout(800);await p.screenshot({path:`${out}/play-end.png`});await p.evaluate(()=>document.getElementById('bAgain').click());
  check('「再来一局」 starts a fresh round',await p.evaluate(()=>{const s=__PLAYTEST__.snapshot();return s.phase==='play'&&s.score===0;}));
  check('no page errors',!errors.length,errors);
  const failed=checks.filter(c=>!c.ok).length;console.log(`${checks.length-failed}/${checks.length} passed`);
  fs.writeFileSync(`${out}/report.json`,JSON.stringify({base,checkedAt:new Date().toISOString(),checks},null,1));
  await browser.close();process.exit(failed?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
