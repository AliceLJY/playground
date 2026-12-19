// NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <url-of-this-folder/> <out-dir>
// Real Chrome. Checks: buttons on screen, at least 44 px and really hit in five viewports; every level's opening
// screenshot shows that level's own line (AGENTS.md: 每关开局截图里看得到这一关自己的那句); taps, a swipe and a hold
// go through to the rules; the power card works; fixed views report what they reached; only this folder's files load.
// Passing proves it runs, not that it looks or feels right: open the screenshots and read them.
const {chromium}=require('playwright'),fs=require('node:fs');
const [base,out]=process.argv.slice(2);if(!base||!out)throw Error('URL and output directory required');fs.mkdirSync(out,{recursive:true});
const dir=new URL('.',new URL(base)).href;   // works for local root and for /playground/suisui-levels/ online
const VIEWS={p390:[390,664,true],p412:[412,700,true],p360:[360,600,true],land:[700,340,true],desk:[1280,800,false]};
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true}),errors=[],outside=[],checks=[];
  const check=(name,ok,data)=>{checks.push({name,ok:!!ok,data});console.log(`${ok?'PASS':'FAIL'} ${name}${ok||data===undefined?'':' '+JSON.stringify(data)}`);};
  const ctxFor=(w,h,touch)=>browser.newContext({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1});
  const open=async(ctx,q='')=>{const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));
    p.on('request',r=>{const u=r.url();if(!u.startsWith(dir)&&!u.startsWith('data:')&&!u.startsWith('blob:'))outside.push(u);});
    await p.goto(base+q);await p.waitForFunction(()=>window.__PLAYTEST__?.ready,null,{polling:100});await p.waitForTimeout(400);return p;};
  // sel: with a card up, only the card's own buttons count; the top bar is meant to sit blurred and covered behind it
  const buttons=(p,sel='button')=>p.evaluate(sel=>[...document.querySelectorAll(sel)].filter(e=>e.offsetParent&&getComputedStyle(e).visibility!=='hidden').map(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return{label:e.textContent.trim().slice(0,12),top:Math.round(r.top),bottom:Math.round(r.bottom),h:Math.round(r.height),w:Math.round(r.width),ok:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&r.height>=44&&r.width>=44&&!!hit&&e.contains(hit)};}),sel);
  const hint=p=>p.evaluate(()=>{const e=document.getElementById('hint'),r=e.getBoundingClientRect();return{text:e.textContent,op:+getComputedStyle(e).opacity,on:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth};});

  for(const [name,[w,h,touch]] of Object.entries(VIEWS)){
    const ctx=await ctxFor(w,h,touch);
    let p=await open(ctx,'?view=start');let b=await buttons(p,'#card button');
    check(`${name}: start card buttons on screen, >= 44 px and tappable`,b.length>=2&&b.every(x=>x.ok),b.filter(x=>!x.ok));
    await p.screenshot({path:`${out}/${name}-start.png`});
    await p.goto(base+'?level=1');await p.waitForTimeout(700);b=await buttons(p);
    check(`${name}: top bar buttons on screen, >= 44 px and tappable`,b.length===2&&b.every(x=>x.ok),b);
    const hh=await hint(p);check(`${name}: level 1 line on screen`,hh.on&&hh.op>.5,hh);
    await p.screenshot({path:`${out}/${name}-level-1.png`});
    for(const v of ['clear','finale']){await p.goto(`${base}?view=${v}`);await p.waitForTimeout(600);
      const got=await p.evaluate(()=>document.documentElement.dataset.view);check(`${name}: ?view=${v} reports it reached ${v}`,got===v,got);
      b=await buttons(p,'#card button');check(`${name}: ${v} card buttons on screen, >= 44 px and tappable`,b.length>=2&&b.every(x=>x.ok),b.filter(x=>!x.ok));
      await p.screenshot({path:`${out}/${name}-${v}.png`});}
    await ctx.close();
  }
  { // every level's opening screenshot shows its own line
    const ctx=await ctxFor(390,664,true),p=await open(ctx),seen=[];
    // nothing is written into the worry box here, so the finale's line names the stand-in slip instead of 「你写下的」
    const want=await p.evaluate(()=>SuiRun.LEVELS.map(L=>L.hint.replace('这是你写下的烦心事',`没写烦心事，就砸「${SuiRun.WORRIES[0]}」`)));
    for(let n=1;n<=12;n++){await p.goto(`${base}?level=${n}`);await p.waitForFunction(()=>window.__PLAYTEST__?.ready,null,{polling:100});await p.waitForTimeout(900);
      const hh=await hint(p),lv=await p.evaluate(()=>__PLAYTEST__.snapshot().level);seen.push(hh.text);
      await p.screenshot({path:`${out}/level-${String(n).padStart(2,'0')}-start.png`});
      check(`level ${n}: opening screenshot shows this level's own line`,lv===n&&hh.text===want[n-1]&&hh.op>.5&&hh.on,{lv,...hh,want:want[n-1]});
      const chips=await p.evaluate(()=>{const box=document.getElementById('powers').getBoundingClientRect(),r=[...document.querySelectorAll('#powers span')].map(e=>{const b=e.getBoundingClientRect();return{t:e.textContent,l:b.left,r:b.right,fit:e.scrollWidth<=e.clientWidth+1};});
        return{n:r.length,ok:r.every((c,i)=>c.fit&&c.l>=box.left-.5&&c.r<=box.right+.5&&(!i||c.l>=r[i-1].r-.5)),r};});
      check(`level ${n}: power chips sit in one row inside the bar without covering each other or cutting their text`,chips.ok,chips);}
    check('the 12 opening lines are all different',new Set(seen).size===12,seen);
    await p.evaluate(()=>localStorage.setItem('suisui-run.worry','催稿'));await p.goto(`${base}?level=12`);await p.waitForFunction(()=>window.__PLAYTEST__?.ready,null,{polling:100});await p.waitForTimeout(900);
    const hw=await hint(p),slip=await p.evaluate(()=>{const b=__PLAYTEST__.state().boss;return b&&b.text;});
    check('level 12 with a written worry: the line says it is what you wrote and the slip carries it',hw.text.startsWith('这是你写下的烦心事')&&slip==='催稿',{text:hw.text,slip});
    await ctx.close();
  }
  { // real taps clear level 1, feedback shows with sound off, the power card leads into level 2
    const ctx=await ctxFor(390,664,true),p=await open(ctx,'?level=1');
    await p.evaluate(()=>localStorage.setItem('suisui-run.muted','1'));
    let fed=false;const t0=Date.now();
    while(Date.now()-t0<120000){
      const s=await p.evaluate(()=>{const st=__PLAYTEST__.state();if(st.done)return{done:true};const it=st.items.find(i=>st.t>=(i.appearAt||0));return it?{xy:__PLAYTEST__.screen(it.x,it.y)}:{};});
      if(s.done)break;if(s.xy){await p.touchscreen.tap(s.xy[0],s.xy[1]);if(!fed){const k=await p.evaluate(()=>__PLAYTEST__.snapshot());fed=k.floats>0&&k.shake>0;}}
      await p.waitForTimeout(90);
    }
    check('a tap shows floating words and a screen shake (readable on mute)',fed);
    await p.waitForTimeout(1500);await p.screenshot({path:`${out}/level-1-clear.png`});
    const sh=await p.evaluate(()=>({sheet:__PLAYTEST__.snapshot().sheet,n:document.querySelectorAll('.pw').length}));
    check('level 1 cleared by real taps opens the power card with three choices',/clear/.test(sh.sheet)&&sh.n===3,sh);
    const b=await buttons(p,'#card button');check('power card buttons on screen, >= 44 px and tappable',b.every(x=>x.ok),b.filter(x=>!x.ok));
    await p.locator('.pw').first().tap();
    const lit=await p.evaluate(()=>({picked:document.querySelectorAll('.pw.picked').length,faded:[...document.querySelectorAll('.pw:not(.picked)')].map(e=>+getComputedStyle(e).opacity)}));
    check('the tapped power lights up and the other two fade before the next level starts',lit.picked===1&&lit.faded.length===2&&lit.faded.every(o=>o<.6),lit);
    await p.waitForTimeout(700);
    const s2=await p.evaluate(()=>__PLAYTEST__.snapshot());
    check('picking a power starts level 2 with one power and level 2\'s line',s2.level===2&&Object.keys(s2.powers).length===1&&s2.hintShown,s2);
    await ctx.close();
  }
  { // a swipe and a hold with the mouse go through the page's own gesture code
    const ctx=await ctxFor(1280,800,false),p=await open(ctx,'?level=3');await p.waitForTimeout(600);
    const c=await p.evaluate(()=>{const st=__PLAYTEST__.state(),it=st.items.find(i=>i.kind==='bigbox')||st.items[0];return __PLAYTEST__.screen(it.x,it.y);});
    await p.mouse.move(c[0],c[1]);await p.mouse.down();await p.waitForTimeout(700);await p.screenshot({path:`${out}/desk-hold-charging.png`});
    await p.waitForTimeout(900);await p.mouse.up();await p.waitForTimeout(300);
    const h=await p.evaluate(()=>__PLAYTEST__.state().stats);check('holding the mouse still sets off a blast',h.hold>=1&&h.hits+h.kills>=1,h);
    await p.goto(base+'?level=2');await p.waitForTimeout(800);
    const row=await p.evaluate(()=>{const st=__PLAYTEST__.state(),a=__PLAYTEST__.screen(10,300),b=__PLAYTEST__.screen(350,300);return[a,b,st.items.length];});
    await p.mouse.move(row[0][0],row[0][1]);await p.mouse.down();for(let k=1;k<=20;k++){await p.mouse.move(row[0][0]+(row[1][0]-row[0][0])*k/20,row[0][1]);await p.waitForTimeout(12);}await p.mouse.up();
    await p.waitForTimeout(200);await p.screenshot({path:`${out}/desk-swipe.png`});
    const s=await p.evaluate(()=>__PLAYTEST__.state().stats);check('a mouse swipe across the field is read as a swipe',s.swipe===1&&s.tap===0,s);
    const ov=await p.evaluate(()=>{const o=document.querySelector('.dust-overlay');return o&&[o.width/Math.min(2,devicePixelRatio),innerWidth];});
    check('particle overlay matches the viewport',ov&&Math.abs(ov[0]-ov[1])<2,ov);
    await ctx.close();
  }
  check('only files from this folder were requested',!outside.length,outside.slice(0,5));
  check('no page errors',!errors.length,errors);
  const failed=checks.filter(c=>!c.ok).length;console.log(`${checks.length-failed}/${checks.length} passed`);
  fs.writeFileSync(`${out}/report.json`,JSON.stringify({base,checkedAt:new Date().toISOString(),checks},null,1));
  await browser.close();process.exit(failed?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
