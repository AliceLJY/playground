// Portrait demo film for 碎碎平安 · 闯关版, run by hand (not part of CI). Needs Playwright, Google Chrome and ffmpeg on the machine.
//   python3 -m http.server 8813 --bind 127.0.0.1        (in the repository root)
//   NODE_PATH="$(npm root -g)" node tools/record.cjs <video-only.mp4> <events.json> [--endcard <dir with endcard.html>] [--base URL] [--no-address]
// --no-address: leave out the where-to-play card after the final card (the Douyin cut carries no address at all; Alice 2026-12-19).
//   Pair it with an end card whose config has no 「试玩」 row. The other platforms get the address as a strip on top instead.
// The page clock (performance.now, Date.now, requestAnimationFrame, setTimeout, CSS animations) is taken over before load; every
// video frame advances it by exactly 1/30 s and is screenshot at device pixels (540×960 CSS × 2 = 1080×1920).
// The precise bot from tools/autoplay.cjs picks each move from the real rules; the move is then made with real mouse events on
// the page (tap, swipe, hold), and a fading ring shows where the finger lands. To keep the film short, frames are only written
// at the start of a level or boss phase and near its end; the clock still runs in between, so each level is one real run cut.
// Route: start card (types a worry) → levels 1, 2, 3 (tap, swipe, hold) with power picks → level picker → 6 (年终总结大本子)
// → 11 (春运大箱子, three phases) → pick → 12 (the worry slip) → final card → where-to-play card → signature end card.
const {chromium}=require('playwright');
const {spawn}=require('child_process');
const fs=require('fs'),path=require('path');

const args=process.argv.slice(2),flag=(n,d)=>{const i=args.indexOf('--'+n);return i>=0?args[i+1]:d;};
const [out,evOut]=args;
if(!out||!evOut){console.error('usage: record.cjs <video.mp4> <events.json> [--endcard dir] [--base url]');process.exit(2);}
const base=flag('base','http://127.0.0.1:8813/suisui-levels/'),endDir=flag('endcard',null),noAddress=args.includes('--no-address'),FPS=30,FRAME=1000/FPS,W=540,H=960,DPR=2;
const WORRY='催进度';

// the bot's move picker, lifted from autoplay.cjs so the film plays by the same rules the timing tables were tuned with
const src=fs.readFileSync(path.join(__dirname,'autoplay.cjs'),'utf8');
const botSrc=src.slice(src.indexOf('const BOTS='),src.indexOf('function playLevel'));

function takeOverClock(){
  let vnow=0,queue=[],nextId=1,timers=[];const wall=Date.now();
  performance.now=()=>vnow;Date.now=()=>wall+vnow;
  window.requestAnimationFrame=cb=>{const id=nextId++;queue.push({id,cb});return id;};
  window.cancelAnimationFrame=id=>{queue=queue.filter(q=>q.id!==id);};
  window.setTimeout=(cb,ms)=>{const id=nextId++;timers.push({id,cb,at:vnow+(ms||0)});return id;};
  window.clearTimeout=id=>{timers=timers.filter(t=>t.id!==id);};
  const seen=new WeakMap();
  window.__rec={get now(){return vnow;},
    step(ms){
      vnow+=ms;
      const due=timers.filter(t=>t.at<=vnow);timers=timers.filter(t=>t.at>vnow);for(const t of due){try{t.cb();}catch(e){console.error(e);}}
      const q=queue;queue=[];for(const {cb} of q){try{cb(vnow);}catch(e){console.error(e);}}
      for(const a of document.getAnimations()){if(!seen.has(a)){seen.set(a,vnow);a.pause();}a.currentTime=vnow-seen.get(a);}
    },
    touch(x,y,hold){ // a ring where the finger lands; a held finger keeps its ring until it lifts
      if(!document.getElementById('rec-touch-style')){const st=document.createElement('style');st.id='rec-touch-style';
        st.textContent='.rec-touch{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;border:4px solid #fff;background:#ffffff55;box-shadow:0 0 0 2px #2b2340;pointer-events:none;z-index:99;animation:rec-touch .5s ease-out forwards}.rec-touch.held{animation:none;opacity:.9}@keyframes rec-touch{from{transform:scale(.55);opacity:1}to{transform:scale(1.25);opacity:0}}';
        document.head.appendChild(st);}
      const d=document.createElement('div');d.className='rec-touch'+(hold?' held':'');d.style.left=x+'px';d.style.top=y+'px';document.body.appendChild(d);
      if(!hold)window.setTimeout(()=>d.remove(),600);return d;
    },
    move(x,y){const d=document.querySelector('.rec-touch.held');if(d){d.style.left=x+'px';d.style.top=y+'px';}},
    lift(){const d=document.querySelector('.rec-touch.held');if(d){d.classList.remove('held');window.setTimeout(()=>d.remove(),600);}}
  };
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const ctx=await browser.newContext({viewport:{width:W,height:H},deviceScaleFactor:DPR});
  await ctx.addInitScript(takeOverClock);
  await ctx.addInitScript(()=>{try{localStorage.clear();localStorage.setItem('suisui-run.muted','1');}catch(e){}});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().startsWith('Failed to load resource'))errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});   // a local server has no favicon; anything else missing is an error
  await page.goto(base+'?seed=3');
  for(let i=0;i<300&&!await page.evaluate(()=>!!(window.__PLAYTEST__&&window.__PLAYTEST__.ready));i++){await page.evaluate(ms=>window.__rec.step(ms),FRAME);await page.waitForTimeout(10);}
  await page.evaluate(s=>{(new Function(s))();},`const C=window.SuiRun;${botSrc};const r=C.rng(11);
    window.__demo={
      look(){const st=__PLAYTEST__.state(),sheet=document.getElementById('sheet').className;if(!st)return{sheet};
        const L=st.L,need=C.phaseNeed(st);let frac;
        if(L.phases)frac=need&&need.count?st.phaseCount/need.count:0;
        else if(L.boss)frac=st.boss?1-Math.max(0,st.boss.hp)/st.boss.max:1;
        else frac=st.broken/L.goal;
        return{sheet,n:st.n,t:st.t,done:st.done,phase:st.phase,frac};},
      move(){const st=__PLAYTEST__.state();if(!st||st.done)return null;const a=plan(st,BOTS.precise,r);if(!a)return null;
        const S=(x,y)=>__PLAYTEST__.screen(x,y);
        if(a.type==='swipe')return{type:'swipe',from:S(...a.path[0]),to:S(...a.path[1])};
        if(a.type==='hold')return{type:'hold',at:S(a.x,a.y),sec:a.dur};
        let x=a.x,y=a.y;if(a.target&&a.target.vy){x+=a.target.vx*0.12;y+=a.target.vy*0.16;}
        return{type:'tap',at:S(x,y),same:!!a.target&&a.target===window.__lastT,set:(window.__lastT=a.target,0)};}
    };`);

  const ff=spawn('ffmpeg',['-y','-hide_banner','-loglevel','error','-f','image2pipe','-framerate',String(FPS),'-c:v','mjpeg','-i','-',
    '-vf','scale=1080:1920:in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=limited:flags=accurate_rnd+full_chroma_int,format=yuv420p,'+
      'setparams=range=limited:colorspace=bt709:color_primaries=bt709:color_trc=bt709',
    '-c:v','libx264','-preset','slow','-crf','18','-r',String(FPS),out],{stdio:['pipe','inherit','inherit']});
  const done=new Promise((res,rej)=>ff.on('close',c=>c===0?res():rej(new Error('ffmpeg exited '+c))));
  let frames=0,raw=0,rec=true;const marks=[],sections=[];
  const t=()=>+(frames/FPS).toFixed(3),mark=(name,extra)=>{if(rec)marks.push({t:t(),name,...extra});},section=kind=>sections.push({t:t(),kind});
  const write=async jpg=>{if(!ff.stdin.write(jpg))await new Promise(r=>ff.stdin.once('drain',r));frames++;};
  // one frame: write it if this stretch is kept, then advance the page clock by 1/30 s
  const frame=async()=>{if(rec)await write(await page.screenshot({type:'jpeg',quality:92}));await page.evaluate(ms=>window.__rec.step(ms),FRAME);raw++;};
  const hold=async sec=>{for(let i=0;i<Math.round(sec*FPS);i++)await frame();};
  const press=async(x,y)=>{await page.evaluate(([x,y])=>window.__rec.touch(x,y),[x,y]);await page.mouse.click(x,y);};
  const button=async(sel,pause=0.4)=>{const l=page.locator(sel).first();await l.scrollIntoViewIfNeeded();const b=await l.boundingBox();await hold(pause);await press(b.x+b.width/2,b.y+b.height/2);mark('button');};
  const look=()=>page.evaluate(()=>window.__demo.look());

  // play the level that is on screen until it is done; keep the opening, each boss phase's opening, and the run-in to the end
  const play=async({head=4.5,phaseHead=3,tail=0.86})=>{
    let s=await look();
    while(s.sheet.includes('on')){await frame();s=await look();}   // the picked power stays lit for a moment before the level starts
    const n=s.n;section('level'+n);let phase=s.phase,phaseAt=s.t,cut=false;
    const keep=s=>s.done||s.t<head||(s.phase!==undefined&&s.phase>0&&s.t-phaseAt<phaseHead)||s.frac>=tail;
    let wait=1.1;   // let the level's opening line be read before the first move (a move makes it go away)
    while(true){
      s=await look();if(s.sheet.includes('on'))break;
      if(s.phase!==phase){phase=s.phase;phaseAt=s.t;}
      const k=keep(s),resume=!rec&&k&&cut;if(rec&&!k)cut=true;rec=k;if(resume)mark('cut');
      if(s.done){await frame();continue;}
      if(wait>0){wait-=1/FPS;await frame();continue;}
      const m=await page.evaluate(()=>window.__demo.move());
      if(!m){await frame();continue;}
      if(m.type==='tap'){await press(m.at[0],m.at[1]);mark('tap');wait=m.same?0.16:0.26;}
      else if(m.type==='swipe'){const [a,b]=[m.from,m.to];await page.evaluate(([x,y])=>window.__rec.touch(x,y,true),a);await page.mouse.move(a[0],a[1]);await page.mouse.down();mark('swipe');
        for(let k2=1;k2<=9;k2++){await frame();const x=a[0]+(b[0]-a[0])*k2/9,y=a[1]+(b[1]-a[1])*k2/9;await page.mouse.move(x,y);await page.evaluate(([x,y])=>window.__rec.move(x,y),[x,y]);}
        await page.mouse.up();await page.evaluate(()=>window.__rec.lift());wait=0.3;}
      else{const [x,y]=m.at;await page.evaluate(([x,y])=>window.__rec.touch(x,y,true),[x,y]);await page.mouse.move(x,y);await page.mouse.down();mark('hold');
        await hold(m.sec);await page.mouse.up();await page.evaluate(()=>window.__rec.lift());mark('blast');wait=0.35;}
      if(raw>FPS*400)throw new Error('level '+n+' ran too long');
    }
    rec=true;mark('clear',{level:n});
  };

  // paced for a film of about one minute with the end card (Alice 2026-12-19: 「速度要快一些……压缩到1分钟」)
  section('title');await hold(0.9);
  {const b=await page.locator('#worry').boundingBox();await press(b.x+b.width/2,b.y+b.height/2);await hold(0.2);
   for(const ch of WORRY){await page.keyboard.type(ch);mark('key');await hold(0.2);}await hold(0.4);}
  await button('[data-act=go1]',0.15);
  await play({head:2.8,tail:0.94});await hold(0.9);await button('.pw',0.35);          // 1 · tap → first power
  await play({head:2.8,tail:0.94});await hold(0.8);await button('.pw',0.3);           // 2 · swipe
  await play({head:3,tail:0.94});await hold(0.7);await button('[data-act=levels]',0.25);await hold(0.6);
  await button('[data-lv="6"]',0.3);await play({head:3.4,tail:0.93});await hold(0.7);   // 6 · the big 年终总结 book, powers given on the way in
  await button('[data-act=levels]',0.25);await hold(0.5);await button('[data-lv="11"]',0.3);
  await play({head:2.2,phaseHead:2.2,tail:2});await hold(0.8);await button('.pw',0.3);  // 11 · locks, zipper, blast
  await play({head:2.4,phaseHead:2.2,tail:0.96});section('final');await hold(1.8);
  if(!noAddress){
  // where to play it: a card over the last frame, plain address only (no QR code, Alice 2026-11-11)
  await page.evaluate(()=>{const d=document.createElement('div');d.id='rec-play';
    d.innerHTML='<div><p>手机浏览器打开就能玩</p><b>aliceljy.github.io</b><b>/playground/suisui-levels</b><small>腊八到除夕 · 十二关 · 砸碎你的烦心事</small></div>';
    const st=document.createElement('style');st.textContent='#rec-play{position:fixed;inset:0;z-index:98;display:grid;place-items:center;background:#2b274799;animation:rec-in .35s ease-out both}'+
      '#rec-play div{background:#fffaf3;border:4px solid #2b2747;border-radius:22px;box-shadow:0 8px 0 #2b2747;padding:26px 24px;width:86%;text-align:center;font-family:inherit}'+
      '#rec-play p{margin:0 0 14px;font-size:27px;font-weight:900;color:#d8403a}#rec-play b{display:block;font-size:25px;font-weight:900;color:#2b2747;line-height:1.35}'+
      '#rec-play small{display:block;margin-top:16px;font-size:17px;font-weight:700;color:#6b6585}@keyframes rec-in{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}';
    document.head.appendChild(st);document.body.appendChild(d);});
  section('play-here');mark('play-here');await hold(2.6);       // 12 · the worry slip, then 「碎碎平安」
  }else await hold(0.8);

  if(endDir){
    section('endcard');mark('endcard');
    const ep=await (await browser.newContext({viewport:{width:1080,height:1920},deviceScaleFactor:1})).newPage();
    await ep.goto('file://'+path.resolve(endDir)+'/endcard.html');await ep.waitForFunction(()=>window.__ready,null,{polling:100});
    const dur=await ep.evaluate(()=>window.__duration());
    for(let i=0;i<Math.round(dur*FPS);i++){await ep.evaluate(x=>window.__seek(x),i/FPS);await write(await ep.screenshot({type:'jpeg',quality:92}));}
  }
  ff.stdin.end();await done;await browser.close();
  fs.writeFileSync(evOut,JSON.stringify({seconds:+(frames/FPS).toFixed(3),fps:FPS,marks,sections},null,1));
  console.log(JSON.stringify({out,frames,seconds:+(frames/FPS).toFixed(2),pageSeconds:+(raw/FPS).toFixed(1),errors},null,1));
  if(errors.length)process.exit(1);
})().catch(e=>{console.error(e);process.exit(1);});
