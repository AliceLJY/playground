// Browser acceptance for 三花不想洗澡, run by hand (not part of CI). Needs a Playwright install; uses its bundled Chromium.
//   python3 -m http.server 8973 --bind 127.0.0.1            (inside sanhua-bath/)
//   NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <output-dir> [page-url]
// page-url defaults to http://127.0.0.1:8973/index.html; online it is https://aliceljy.github.io/playground/sanhua-bath/
// Writes screenshots and report.json into <output-dir>; exits 1 when any check fails. Read the screenshots: green here only
// means the page runs, lays out and reacts to real drags; whether the bath feels good still needs a person.
const {chromium}=require('playwright');
const fs=require('fs');
const out=process.argv[2]||'check-out',base=process.argv[3]||'http://127.0.0.1:8973/index.html';
const page0=new URL(base),dir=page0.pathname.replace(/[^/]*$/,'');
const rel=u=>{const x=new URL(u);return x.origin===page0.origin&&x.pathname.startsWith(dir)?x.pathname.slice(dir.length):null;};
fs.mkdirSync(out,{recursive:true});
const SIZES={iphone:{viewport:{width:390,height:664},deviceScaleFactor:1,hasTouch:true,isMobile:true},
  android:{viewport:{width:412,height:700},deviceScaleFactor:1,hasTouch:true,isMobile:true},
  desktop:{viewport:{width:1280,height:720},deviceScaleFactor:1}};
const VIEWS=['dusty','wet','foam','rinse','fluffy','done','hiss','shake','annoyed','sneeze'];
const report={base,checks:[]};let failed=0;
const check=(name,pass,detail)=>{report.checks.push({name,pass:!!pass,detail});if(!pass)failed++;console.log(pass?'ok  ':'FAIL',name,detail==null?'':JSON.stringify(detail));};
const url=q=>base.replace(/[?#].*$/,'')+q;
const overlap=(a,b)=>!!(a&&b&&a.x<b.x+b.w-1&&b.x<a.x+a.w-1&&a.y<b.y+b.h-1&&b.y<a.y+a.h-1);
(async()=>{
  const browser=await chromium.launch();report.browser=browser.version();
  async function open(query,size){
    const ctx=await browser.newContext(SIZES[size]),page=await ctx.newPage(),errors=[],stray=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&!/vibrate/.test(m.text()))errors.push(m.text());});
    page.on('request',r=>{const u=r.url();if(u.startsWith('data:'))return;const p=rel(u);if(p==null||!/^(|index\.html|src\/(core|game|cats\/\w+)\.js(\?v=\w+)?|assets\/\w+\/[\w-]+\.webp(\?v=\w+)?|assets\/sfx\/[\w-]+\.mp3)$/.test(p))stray.push(u);});
    await page.goto(url(query),{waitUntil:'domcontentloaded',timeout:60000});
    await page.waitForFunction(()=>window.__bath&&window.__bath.ready,null,{polling:100,timeout:30000});
    return{ctx,page,errors,stray};
  }
  const probe=p=>p.evaluate(()=>window.__bath.probe());
  const boxes=p=>p.evaluate(()=>{const r=id=>{const e=document.getElementById(id);if(!e||e.hidden||getComputedStyle(e).display==='none')return null;const b=e.getBoundingClientRect();return{x:b.x,y:b.y,w:b.width,h:b.height};};
    return{mood:r('mood'),swap:r('swap'),sound:r('sound'),tools:r('tools'),hint:r('hint'),end:r('end')};});
  // a drag along a path given in picture units, the way a finger would (touch: the tool acts 36 px above the finger)
  async function drag(page,pts,touch,ms=900){
    const css=await page.evaluate(([pts,touch])=>pts.map(([x,y])=>{const [cx,cy]=window.__bath.picToCss(x,y);return[cx,cy+(touch?36:0)];}),[pts,touch]);
    await page.mouse.move(css[0][0],css[0][1]);await page.mouse.down();
    const steps=Math.max(8,Math.round(ms/16));
    for(let i=1;i<=steps;i++){const f=i/steps*(css.length-1),a=Math.floor(f),b=Math.min(css.length-1,a+1),t=f-a;
      await page.mouse.move(css[a][0]+(css[b][0]-css[a][0])*t,css[a][1]+(css[b][1]-css[a][1])*t);await page.waitForTimeout(16);}
    await page.mouse.up();
  }
  for(const size of Object.keys(SIZES)){
    const touch=!!SIZES[size].hasTouch;
    // ---- layout on every view ----
    for(const v of VIEWS){
      const {ctx,page,errors,stray}=await open('?view='+v,size);
      await page.waitForFunction(()=>window.__bath.viewDone,null,{polling:100,timeout:40000});await page.waitForTimeout(120);
      await page.screenshot({path:`${out}/${size}-${v}.png`});
      const pr=await probe(page),b=await boxes(page),L=pr.layout,vw=L.VW,vh=L.VH;
      const [cx,cy,cw,ch]=L.cat,[tx,ty,tw,th]=L.tub;
      const catTop=cy+ch*0.035;
      const ok=catTop>=0&&cx>=-1&&cx+cw<=vw+1&&tx>=-1&&tx+tw<=vw+1;
      const ui=[b.mood,b.swap,b.sound,b.tools,b.hint,b.end].filter(Boolean);let clash=null;
      for(let i=0;i<ui.length;i++)for(let j=i+1;j<ui.length;j++)if(overlap(ui[i],ui[j]))clash=[i,j];
      const tubCovered=b.tools&&b.tools.y<ty+th*0.55;
      check(`${size} ${v}: cat and tub on screen, ui boxes apart, no errors`,ok&&!clash&&!errors.length&&!stray.length&&!tubCovered,{cat:L.cat.map(Math.round),tub:L.tub.map(Math.round),clash,errors,stray,tubCovered});
      const want={dusty:p=>p.step===0&&p.expr==='calm',wet:p=>p.progress[0]>=0.5,foam:p=>p.step===2&&p.progress[1]>=0.85&&p.stepSel===1,rinse:p=>p.step===2&&p.progress[2]>0.4,fluffy:p=>p.step===3&&p.progress[3]>0.4,
        done:p=>p.done&&p.endShown,hiss:p=>p.expr==='hiss'&&p.hisses===1,shake:p=>p.shakes===1&&p.shakeT>0,annoyed:p=>p.expr==='annoyed',sneeze:p=>p.sneezes===1&&p.shiverT>0&&p.expr==='annoyed'&&p.shakes===0};
      check(`${size} ${v}: reached its moment`,want[v](pr),{step:pr.step,progress:pr.progress.map(x=>+x.toFixed(2)),expr:pr.expr,hisses:pr.hisses,shakes:pr.shakes});
      await ctx.close();
    }
    // ---- real drags ----
    {
      const {ctx,page,errors}=await open('',size);
      // first visit: the picker, every card on screen and apart, then pick 三花
      await page.waitForTimeout(400);
      const pk=await page.evaluate(()=>{const g=[...document.querySelectorAll('#pickGrid button')].map(b=>{const r=b.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,img:b.querySelector('img').naturalWidth};});return{open:!document.getElementById('pick').hidden,cards:g,vw:innerWidth,vh:innerHeight};});
      let pclash=false;for(let i=0;i<pk.cards.length;i++)for(let j=i+1;j<pk.cards.length;j++)if(overlap(pk.cards[i],pk.cards[j]))pclash=true;
      const pin=pk.cards.every(c=>c.x>=0&&c.y>=0&&c.x+c.w<=pk.vw&&c.y+c.h<=pk.vh&&c.w>=44&&c.h>=44&&c.img>0);
      check(`${size}: the cat picker opens first, ${pk.cards.length} cards on screen, apart, pictures loaded`,pk.open&&pk.cards.length>=2&&!pclash&&pin,{n:pk.cards.length,pclash,pin});
      const first=await page.evaluate(()=>({cur:document.querySelectorAll('#pickGrid button.cur').length,hint:!document.getElementById('hint').hidden}));
      check(`${size}: first visit, no card is marked as the current cat and the hint bar is not showing through the picker`,first.cur===0&&!first.hint,first);
      await page.screenshot({path:`${out}/${size}-picker.png`});
      await page.click('#pickGrid button[data-cat="sanhua"]');await page.waitForFunction(()=>!window.__bath.probe().picking,null,{polling:100,timeout:10000});
      const p0=await probe(page);
      await page.keyboard.press('2');
      check(`${size}: a locked step cannot be picked`,(await probe(page)).stepSel===0);
      // zigzag down her chest with the shower
      const zig=[];for(let r=0;r<6;r++){const y=0.39+r*0.05;zig.push([r%2?0.66:0.34,y],[r%2?0.34:0.66,y]);}
      await drag(page,zig,touch,2400);
      const p1=await probe(page);
      check(`${size}: dragging the shower over her wets her`,p1.progress[0]>p0.progress[0]+0.2,{before:p0.progress[0],after:+p1.progress[0].toFixed(2)});
      await page.screenshot({path:`${out}/${size}-drag-wet.png`});
      // water on her face → hiss
      const h=await page.evaluate(()=>window.__bath.head);
      await drag(page,[[h.cx-0.04,h.cy],[h.cx+0.04,h.cy]],touch,300);
      const p2=await probe(page);
      check(`${size}: shower on the face makes her hiss once`,p2.hisses===1,{hisses:p2.hisses,expr:p2.expr});
      // sponge on dry fur makes no foam and says why
      await page.evaluate(()=>window.__PLAYTEST__.reset());
      await page.evaluate(()=>{window.__bath.autoplay(true);window.__PLAYTEST__.step(70000);window.__bath.autoplay(false);});
      await page.waitForTimeout(400);
      let p3=await probe(page);
      if(!p3.done){await page.evaluate(()=>{window.__bath.autoplay(true);window.__PLAYTEST__.step(70000);window.__bath.autoplay(false);});await page.waitForTimeout(400);p3=await probe(page);}
      await page.waitForTimeout(1800);p3=await probe(page);
      check(`${size}: autoplay finishes the bath and the end card shows`,p3.done&&p3.endShown,{step:p3.step,progress:p3.progress.map(x=>+x.toFixed(2)),seconds:p3.seconds});
      await page.screenshot({path:`${out}/${size}-end.png`});
      await page.click('#again');await page.waitForTimeout(150);
      const p4=await probe(page);
      check(`${size}: 再洗一次 starts clean`,!p4.done&&!p4.endShown&&p4.step===0&&p4.hisses===0&&p4.shakes===0&&p4.progress[0]===0,{p4:{step:p4.step,hisses:p4.hisses,progress:p4.progress}});
      // not started yet (nothing wet): picking another cat swaps at once, no question asked
      await page.click('#swap');await page.waitForTimeout(150);await page.click('#pickGrid button[data-cat="lihua"]');
      // the new cat's pictures load over the network on the live site, so wait for the swap (or the question) instead of a fixed 500ms
      await page.waitForFunction(()=>{const a=document.getElementById('pickAsk');return (a&&!a.hidden)||(window.__bath.probe().cat==='lihua'&&!window.__bath.probe().picking);},null,{polling:100,timeout:15000}).catch(()=>{});
      const fresh=await page.evaluate(()=>({cat:window.__bath.probe().cat,picking:window.__bath.probe().picking,ask:!document.getElementById('pickAsk')||document.getElementById('pickAsk').hidden}));
      check(`${size}: before the bath starts, picking another cat swaps without asking`,fresh.cat==='lihua'&&!fresh.picking&&fresh.ask,fresh);
      await page.click('#swap');await page.waitForTimeout(150);await page.click('#pickGrid button[data-cat="sanhua"]');await page.waitForFunction(()=>window.__bath.probe().cat==='sanhua'&&!window.__bath.probe().picking,null,{polling:100,timeout:10000});
      // mid-bath: 换猫 then 「继续洗三花」 keeps the progress; the same cat card does too
      await drag(page,zig.slice(0,4),touch,800);
      const pm=await probe(page);
      await page.click('#swap');await page.waitForTimeout(150);
      const back=await page.evaluate(()=>{const b=document.getElementById('pickBack');return{shown:!b.hidden,text:b.textContent};});
      await page.waitForTimeout(250);
      const mark=await page.evaluate(()=>{const c=[...document.querySelectorAll('#pickGrid button.cur')],o=document.querySelector('#pickGrid button:not(.cur)');
        return{cur:c.map(b=>b.dataset.cat).join(),colour:c[0]?getComputedStyle(c[0]).borderTopColor:'',other:getComputedStyle(o).borderTopColor,aria:c[0]?c[0].getAttribute('aria-current'):null,hint:!document.getElementById('hint').hidden};});
      check(`${size}: the picker outlines the current cat in orange, and the hint bar stays hidden behind it`,mark.cur==='sanhua'&&mark.colour==='rgb(224, 123, 57)'&&mark.other!==mark.colour&&mark.aria==='true'&&!mark.hint,mark);
      await page.click('#pickBack');await page.waitForTimeout(150);
      const pb=await probe(page);
      await page.click('#swap');await page.waitForTimeout(150);await page.click('#pickGrid button[data-cat="sanhua"]');await page.waitForTimeout(200);
      const pc=await probe(page);
      check(`${size}: mid-bath, the picker offers 继续洗三花 and both ways back keep her progress`,back.shown&&back.text==='继续洗三花'&&!pb.picking&&pb.progress[0]===pm.progress[0]&&pc.progress[0]===pm.progress[0]&&pm.progress[0]>0,{back,before:pm.progress[0],after:pb.progress[0],sameCard:pc.progress[0]});
      // getting cold: soaked, then 25 s of game time behind the open picker (no sneeze), then left alone (sneeze, sound, buzz)
      {
        await page.evaluate(()=>{window.__PLAYTEST__.reset();window.__bath.autoplay(true);window.__PLAYTEST__.step(15000);window.__bath.autoplay(false);});
        const s0=await probe(page);
        await page.click('#swap');await page.waitForTimeout(150);
        await page.evaluate(()=>window.__PLAYTEST__.step(25000));const s1=await probe(page);
        await page.click('#pickBack');await page.waitForTimeout(1800);   // real frames: the 「泡泡搓好啦」 line runs out
        await page.evaluate(()=>{for(let i=0;i<50&&window.__bath.probe().sneezes<1;i++)window.__PLAYTEST__.step(500);});await page.waitForTimeout(250);const s2=await probe(page);
        await page.screenshot({path:`${out}/${size}-sneeze-live.png`});
        const buzz=s2.haptics.some(h=>JSON.stringify(h)==='[20,420,70]');
        check(`${size}: soaked and left alone she sneezes, but not while the picker is open`,s0.step>=1&&s1.picking&&s1.sneezes===0&&!s2.picking&&s2.sneezes>=1&&s2.sounds.includes('sneeze')&&buzz&&/喷嚏/.test(s2.hint),{step:s0.step,picking:s1.picking,behindPicker:s1.sneezes,after:s2.sneezes,sound:s2.sounds.includes('sneeze'),buzz,hint:s2.hint});
      }
      // 换猫 → 小橘: she gets a complaint, not a hiss, when the shower hits her face
      await page.click('#swap');await page.waitForTimeout(150);
      if(await page.$('#pickGrid button[data-cat="xiaoju"]')){
        // mid-bath, another cat: asked once first; 「再想想」 keeps everything, 「确认」 swaps
        const before=await probe(page);
        await page.click('#pickGrid button[data-cat="xiaoju"]');await page.waitForTimeout(200);
        const ask=await page.evaluate(()=>{const a=document.getElementById('pickAsk');if(!a||a.hidden)return null;const r=a.querySelector('.box').getBoundingClientRect(),bs=[...a.querySelectorAll('button')].map(b=>{const q=b.getBoundingClientRect();return{t:b.textContent,h:q.height,in:q.left>=0&&q.right<=innerWidth&&q.top>=0&&q.bottom<=innerHeight};});
          return{text:document.getElementById('pickAskTxt').textContent,buttons:bs,fits:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,cat:window.__bath.probe().cat};});
        check(`${size}: mid-bath, picking another cat asks first`,!!ask&&/换成小橘/.test(ask.text)&&/进度会清掉/.test(ask.text)&&ask.cat===before.cat&&ask.fits&&ask.buttons.length===2&&ask.buttons.every(b=>b.h>=44&&b.in)&&ask.buttons.map(b=>b.t).join()==='再想想,确认',ask);
        await page.screenshot({path:`${out}/${size}-swap-ask.png`});
        if(ask){await page.click('#pickNo');await page.waitForTimeout(150);}
        const kept=await page.evaluate(()=>({p:window.__bath.probe(),ask:document.getElementById('pickAsk')?document.getElementById('pickAsk').hidden:true}));
        check(`${size}: 「再想想」 keeps the cat and her progress, the picker stays open`,kept.p.cat===before.cat&&kept.p.picking&&kept.ask&&kept.p.progress[0]===before.progress[0]&&kept.p.step===before.step,{cat:kept.p.cat,picking:kept.p.picking,step:kept.p.step});
        await page.click('#pickGrid button[data-cat="xiaoju"]');await page.waitForTimeout(200);if(ask)await page.click('#pickYes');
        await page.waitForFunction(()=>window.__bath.probe().cat==='xiaoju'&&!window.__bath.probe().picking,null,{polling:100,timeout:10000});
        const hx=await page.evaluate(()=>window.__bath.head);
        await drag(page,[[hx.cx-0.04,hx.cy],[hx.cx+0.04,hx.cy]],touch,300);
        const p5=await probe(page);
        check(`${size}: 换猫 to 小橘; water on her face gets 「喵呜」, no hiss`,p5.cat==='xiaoju'&&p5.hisses===0&&p5.complaints>=1&&/^小橘/.test(await page.textContent('#moodName')),{cat:p5.cat,hisses:p5.hisses,complaints:p5.complaints});
      }
      check(`${size}: no errors during play`,!errors.length,errors);
      await ctx.close();
    }
  }
  // every cat: her own done and face-spray moments (iPhone size)
  const cats=await (async()=>{const {ctx,page}=await open('?view=dusty','iphone');const l=await page.evaluate(()=>window.BathCatList.filter(c=>window.BathCats[c.id]).map(c=>({id:c.id,hissy:c.hissy})));await ctx.close();return l;})();
  for(const cat of cats)for(const v of ['done','hiss','fluffy','sneeze']){
    const {ctx,page,errors,stray}=await open(`?cat=${cat.id}&view=${v}`,'iphone');
    await page.waitForFunction(()=>window.__bath.viewDone,null,{polling:100,timeout:40000});await page.waitForTimeout(120);
    await page.screenshot({path:`${out}/cat-${cat.id}-${v}.png`});
    const pr=await probe(page);
    const ok=pr.cat===cat.id&&(v==='sneeze'?pr.sneezes===1&&pr.expr==='annoyed':v==='done'?pr.done&&pr.endShown:v==='fluffy'?pr.step===3&&pr.progress[3]>0.4:cat.hissy?pr.expr==='hiss'&&pr.hisses===1:pr.hisses===0&&pr.complaints===1&&pr.expr==='shock');
    check(`cat ${cat.id} ${v}: reached, no errors`,ok&&!errors.length&&!stray.length,{cat:pr.cat,expr:pr.expr,hisses:pr.hisses,complaints:pr.complaints,errors,stray});
    await ctx.close();
  }
  // ---- 2026-12-08 patrol: three things a visitor could see ----
  // opening with ?cat= : while her pictures are still on their way, the patience label and the tab title must already be hers
  {
    const ctx=await browser.newContext(SIZES.iphone),page=await ctx.newPage();
    await page.route('**/*.webp*',async r=>{await new Promise(ok=>setTimeout(ok,1200));r.continue().catch(()=>{});});
    await page.goto(url('?cat=nainiu'),{waitUntil:'domcontentloaded',timeout:60000});await page.waitForTimeout(250);
    const early=await page.evaluate(()=>({ready:!!(window.__bath&&window.__bath.ready),mood:document.getElementById('moodName').textContent,title:document.title}));
    check('?cat=nainiu with slow pictures: label and title say 奶牛猫 before she has loaded',!early.ready&&early.mood==='奶牛猫的耐心'&&early.title==='奶牛猫不想洗澡',early);
    await ctx.close();
  }
  // the end card: a cat who never hisses has no 「被哈了几次」 tile (hers counts the times her face got wet); the others keep it
  for(const [id,want] of [['xiaoju','冲到她脸几次'],['sanhua','被哈了几次']]){
    const {ctx,page}=await open(`?cat=${id}&view=done`,'iphone');
    await page.waitForFunction(()=>window.__bath.viewDone&&window.__bath.probe().endShown,null,{polling:100,timeout:40000});
    const tiles=await page.evaluate(()=>[...document.querySelectorAll('#end li')].map(li=>li.textContent.replace(/^[\d分秒]+/,'')));
    check(`${id} end card: the middle tile reads 「${want}」`,tiles.length===3&&tiles[1]===want&&(id!=='xiaoju'||!tiles.includes('被哈了几次')),tiles);
    await ctx.close();
  }
  // the picker: no temper line leaves a single character alone on its last line, at the phone widths people really have
  for(const w of [360,375,390,412,500]){
    const ctx=await browser.newContext({viewport:{width:w,height:760},deviceScaleFactor:1,hasTouch:true,isMobile:true}),page=await ctx.newPage();
    await page.goto(url(''),{waitUntil:'domcontentloaded',timeout:60000});await page.waitForFunction(()=>window.__bath&&window.__bath.ready,null,{polling:100,timeout:30000});await page.waitForTimeout(200);
    const lone=await page.evaluate(()=>[...document.querySelectorAll('#pickGrid span')].map(sp=>{const t=sp.firstChild,r=document.createRange(),tops=[];
      for(let i=0;i<t.length;i++){r.setStart(t,i);r.setEnd(t,i+1);tops.push(Math.round(r.getBoundingClientRect().top));}
      return{text:sp.textContent,lines:new Set(tops).size,last:tops.filter(v=>v===tops[tops.length-1]).length,fits:sp.scrollWidth<=sp.clientWidth+1};}));
    const bad=lone.filter(o=>(o.lines>1&&o.last<2)||!o.fits).map(o=>o.text);
    check(`picker at ${w}px: no temper line drops one character onto its own line`,lone.length>=9&&!bad.length,{wrapped:lone.filter(o=>o.lines>1).length,bad});
    if(w===375)await page.screenshot({path:`${out}/picker-375.png`});
    await ctx.close();
  }
  report.failed=failed;fs.writeFileSync(`${out}/report.json`,JSON.stringify(report,null,1));
  console.log(failed?`${failed} failed`:'all passed');await browser.close();process.exit(failed?1:0);
})();
