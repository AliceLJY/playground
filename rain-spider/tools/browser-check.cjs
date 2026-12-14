// Browser check: real taps and keys through the whole story on a phone-sized page (the arcade loop, both fights), then the
// plain fights path, a short phone and frame time. Usage: NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <base-url> <out-dir>
const {chromium}=require('playwright');
const base=(process.argv[2]||'http://127.0.0.1:8765/rain-spider/').replace(/\/?$/,'/'),out=process.argv[3]||'/tmp/rain-spider-check';
require('fs').mkdirSync(out,{recursive:true});
const results=[];const check=(name,ok,info)=>{results.push({name,ok:!!ok,info});console.log((ok?'PASS ':'FAIL ')+name+(info!=null?'  '+JSON.stringify(info).slice(0,240):''));};
(async()=>{
  const b=await chromium.launch();
  const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
  const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/vibrate/.test(m.text()))errs.push(m.text());});
  const bad=[];p.on('response',r=>{if(r.status()>=400)bad.push(r.status()+' '+r.url());});
  const snap=()=>p.evaluate(()=>__PLAYTEST__.snapshot());
  const ready=async()=>p.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100,timeout:30000});
  const idle=()=>p.waitForFunction(()=>{const s=__PLAYTEST__.snapshot();return s&&s.mode==='corridor'&&!s.trans&&!__rainSpider.switching;},null,{polling:100,timeout:8000});
  const tapBack=async()=>{const r=await p.evaluate(()=>__rainSpider.backButton());await p.touchscreen.tap((r.x0+r.x1)/2,(r.y0+r.y1)/2);};
  const tapAhead=async()=>{await p.evaluate(()=>__rainSpider.lookAt(0.5));await p.waitForTimeout(80);const h=(await p.evaluate(()=>__rainSpider.hotspots()))[0];await p.touchscreen.tap(h.x,h.y);};
  // one call, with a finger (taps) or the keyboard; waits until the next stretch is standing
  const call=async(dir,how)=>{const d0=(await snap()).decisions;
    if(how==='key')await p.keyboard.press(dir==='back'?'s':'w');else if(dir==='back')await tapBack();else await tapAhead();
    await p.waitForFunction(n=>{const s=__PLAYTEST__.snapshot();return !s||s.mode!=='corridor'||(s.decisions>n&&!s.trans);},d0,{polling:50,timeout:6000});return snap();};

  await p.goto(base);await ready();
  check('1 page loads without errors or failed requests',errs.length===0&&bad.length===0,{errs,bad});
  const pool=await p.evaluate(()=>__rainSpider.pool());
  check('1b all fifteen odd things are in play (the five cut from edited stills loaded)',pool.length===15,pool);
  await p.screenshot({path:out+'/1-cover.png'});
  await p.tap('#start');await p.waitForTimeout(1200);
  let s=await snap();let said=await p.evaluate(()=>__rainSpider.screenText());
  check('2 start puts you on the first stretch of the arcade, plain, with the rule on screen',s.mode==='corridor'&&s.count===0&&s.start&&s.anomaly===null&&/回头/.test(said||'')&&/往前/.test(said||''),{s,said});
  await p.screenshot({path:out+'/2-first.png'});
  const l0=(await snap()).look;
  await p.evaluate(()=>{const c=document.getElementById('game');const ev=(t,x)=>c.dispatchEvent(new PointerEvent(t,{clientX:x,clientY:400,pointerType:'touch',bubbles:true}));ev('pointerdown',300);ev('pointermove',200);ev('pointermove',100);window.dispatchEvent(new PointerEvent('pointerup',{clientX:100,clientY:400,pointerType:'touch'}));});
  await p.waitForTimeout(100);const l1=(await snap()).look;
  check('3 dragging a finger across the screen turns the view',Math.abs(l1-l0)>0.02,{l0,l1});
  s=await call('back','tap');said=await p.evaluate(()=>__rainSpider.screenText());let big=await p.evaluate(()=>__rainSpider.flash());
  check('4 tapping turn-back on a plain stretch is wrong: still at the start, a big word says so, and the screen says nothing had changed',s.count===0&&s.mistakes===1&&/什么都没变/.test(said||'')&&/看走眼/.test(big||''),{s,said,big});
  await p.screenshot({path:out+'/3-wrong.png'});
  s=await call('forward','tap');big=await p.evaluate(()=>__rainSpider.flash());
  check('5 tapping the arrow on a plain stretch counts one right call and shows the count of right calls big',s.count===1&&s.mistakes===1&&big==='走对 1 段',{s,big});
  // walk on: turn back at anything odd; the first odd one is walked past on purpose to see the reset
  let missed=null,shot=false,guard=0;
  while(guard++<40){s=await snap();if(s.mode!=='corridor')break;
    if(s.anomaly&&!missed){missed=s.anomaly;await p.evaluate(id=>__rainSpider.faceOdd(id),missed);await p.waitForTimeout(150);await p.screenshot({path:out+'/4-odd-'+missed+'.png'});
      s=await call('forward','key');said=await p.evaluate(()=>__rainSpider.screenText());
      check('6 walking on past something odd sends you back to the start and names what you missed',s.count===0&&s.mistakes===2&&said&&said.includes(await p.evaluate(id=>SpiderCorridor.BY_ID[id].name,missed)),{missed,said});
      continue;}
    if(s.anomaly&&!shot){shot=true;const c0=s.count;s=await call('back','tap');check('7 turning back at something odd counts as right',s.count===c0+1||s.mode!=='corridor',s);continue;}
    s=await call(s.anomaly?'back':'forward',guard%2?'key':'tap');
  }
  await p.waitForFunction(()=>{const s=__PLAYTEST__.snapshot();return s&&s.act===1&&!__rainSpider.switching;},null,{polling:100,timeout:9000}).catch(()=>{});
  s=await snap();
  check('8 six right calls in a row take you out to the street fight, with three lives after mistakes',s.act===1&&s.lives===3&&s.phase==='play',s);
  await p.waitForTimeout(800);await p.screenshot({path:out+'/5-fight1.png'});
  const tapBody=async()=>{const q=await p.evaluate(()=>__rainSpider.spiderScreen());await p.touchscreen.tap(q.bx,q.by);};
  for(let i=0;i<90;i++){const q=await snap();if(!q||q.act!==1||q.over||q.phase==='won')break;await tapBody();await p.waitForTimeout(470);}
  await p.waitForFunction(()=>{const s=__PLAYTEST__.snapshot();return s&&s.act===2&&!__rainSpider.switching;},null,{polling:100,timeout:9000}).catch(()=>{});
  s=await snap();
  check('9 winning the street fight goes on to the balcony with the lives carried over',s.act===2&&s.hp===16&&s.lives>=1,s);
  const tapLead=async()=>{const a=await p.evaluate(()=>__rainSpider.spiderScreen());await p.waitForTimeout(80);const c=await p.evaluate(()=>__rainSpider.spiderScreen());
    const k=0.36/0.08;await p.touchscreen.tap(Math.max(2,Math.min(387,c.bx+(c.bx-a.bx)*k)),Math.max(60,c.by+(c.by-a.by)*k));};
  for(let i=0;i<140;i++){const q=await snap();if(q.over||q.phase==='won'||q.phase==='lost')break;await tapLead();await p.waitForTimeout(380);}
  const livesAfter2=(await snap()).lives;
  await p.waitForFunction(()=>{const s=__PLAYTEST__.snapshot();return s&&s.act===3&&!__rainSpider.switching;},null,{polling:100,timeout:9000}).catch(()=>{});
  s=await snap();
  check('10 the thread snaps and the rooftop act starts with the lives carried over',s.act===3&&s.lives===livesAfter2&&s.finds===0,{s,livesAfter2});
  // the rooftop: one wrong piece on purpose, then the right one each round, with real taps on the laundry
  const tapCloth=async i=>{const c=(await p.evaluate(()=>__rainSpider.cloths()))[i];await p.touchscreen.tap(c.x,c.top+c.h*0.5);};
  await p.waitForFunction(()=>__PLAYTEST__.snapshot().phase==='hide',null,{polling:50,timeout:5000});
  await p.waitForTimeout(600);await p.screenshot({path:out+'/6-roof.png'});
  s=await snap();const at0=s.at;await tapCloth((s.at+1)%s.n);await p.waitForTimeout(450);
  s=await snap();let said3=await p.evaluate(()=>__rainSpider.msg3());
  check('10b a wrong piece of laundry is a miss: the clock drops, it moves to another piece, the screen says so',s.misses===1&&s.at!==at0&&/换了一件/.test(said3||''),{s,said3});
  // each find sends it out across the roof: tap it wherever it pops up; on the first dash also tap the sky once
  let whiff=null;
  for(let i=0;i<900;i++){const q=await snap();if(q.act!==3||q.over||q.phase==='won'||q.phase==='lost')break;
    if(q.phase==='hide'&&q.flying===0){await tapCloth(q.at);await p.waitForTimeout(500);}
    else if(q.phase==='dash'){
      const ps=await p.evaluate(()=>__rainSpider.popScreen());
      // the first time it shows, tap the sky on the far side instead: that must be a whiff, not a swat
      if(!whiff&&ps&&ps.showing>=0){const b0=await snap();await p.touchscreen.tap(ps.x<195?360:30,150);await p.waitForTimeout(30);const b1=await snap();whiff={before:b0,after:b1,pop:ps};continue;}
      if(ps&&ps.showing>=0){await p.touchscreen.tap(ps.x,ps.y);await p.waitForTimeout(40);}else await p.waitForTimeout(25);}
    else await p.waitForTimeout(120);}
  const roof=await p.evaluate(()=>({swings:__rainSpider.st3.swings,swatHits:__rainSpider.st3.swatHits,escapes:__rainSpider.st3.escapes,phase:__rainSpider.st3.phase,need:SpiderAct3.CFG.dash.need}));
  check('10d after each find it pops up elsewhere on the roof: a tap on the sky is a whiff, tapping it where it shows counts, and every dash is swatted through to win',
    whiff&&whiff.after.swings===whiff.before.swings+1&&whiff.after.dash&&whiff.after.dash.got===whiff.before.dash.got&&roof.phase==='won'&&roof.swatHits===roof.need.reduce((a,b)=>a+b,0),{whiff,roof});
  await p.waitForFunction(()=>getComputedStyle(document.getElementById('end')).opacity==='1',null,{polling:100,timeout:9000}).catch(()=>{});
  const endText=await p.evaluate(()=>document.getElementById('end').innerText);
  await p.screenshot({path:out+'/7-end.png'});
  check('10c six finds on the rooftop win, and the end card counts the misses in the arcade and on the roof',/揪出来了/.test(endText)&&/廊下看走眼 2 次/.test(endText)&&/天台扑空 1 次/.test(endText)&&/漏拍 \d+ 次/.test(endText),{endText});
  await p.tap('#again');await p.waitForTimeout(1200);s=await snap();
  check('11 again starts the arcade over: first stretch, no mistakes, three lives',s.mode==='corridor'&&s.count===0&&s.mistakes===0&&s.lives===3,s);
  // a clean walk: keyboard only, never a wrong call, earns the red tincture
  guard=0;while(guard++<20){s=await snap();if(s.mode!=='corridor')break;await call(s.anomaly?'back':'forward','key');}
  await p.waitForFunction(()=>{const s=__PLAYTEST__.snapshot();return s&&s.act===1&&!__rainSpider.switching;},null,{polling:100,timeout:9000}).catch(()=>{});
  s=await snap();
  check('12 six right calls without a single miss bring a fourth life into the street fight',s.act===1&&s.lives===4,s);

  // every odd thing shows where it is, and the ones cut from edited stills change nothing outside their patch
  {const v=await b.newPage({viewport:{width:390,height:664},deviceScaleFactor:1});
    const grab=async q=>{await v.goto(base+q);await v.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100});await v.waitForTimeout(700);
      return v.evaluate(()=>{const c=document.getElementById('game'),g=c.getContext('2d'),d=g.getImageData(0,0,c.width,c.height).data;return {w:c.width,h:c.height,d:Array.from(d)};});};
    const ids=await v.evaluate(()=>0).then(()=>p.evaluate(()=>SpiderCorridor.ANOMALIES.map(a=>({id:a.id,at:a.at,kind:a.kind}))));
    const odd=await p.evaluate(()=>__rainSpider.odd());const rows=[];let okAll=true;
    for(const a of ids){
      const look=a.at[0];const A=await grab('?view=c-plain&look='+look),B=await grab('?view=c-'+a.id+'&look='+look);
      const geo=await v.evaluate(()=>({look:__PLAYTEST__.snapshot().look,pw:__rainSpider.plate.pw,ph:__rainSpider.plate.ph,oy:__rainSpider.plate.oy,fwd:__rainSpider.forwardPill(),hs:__rainSpider.hotspots()[0],back:__rainSpider.backButton()}));
      const sx=u=>195-geo.look*geo.pw+u*geo.pw,sy=v=>geo.oy+v*geo.ph;
      const ax=sx(a.at[0]),ay=sy(a.at[1]);let near=0,all=0,outside=0;
      const box=odd[a.id]?[sx(odd[a.id][0])-6,sy(odd[a.id][1])-6,sx(odd[a.id][2])+6,sy(odd[a.id][3])+6]:null;
      const skip=(x,y)=>y<70||y>=geo.back.y0-4||(geo.fwd&&x>=geo.fwd.x0-4&&x<=geo.fwd.x1+4&&y>=geo.fwd.y0-4&&y<=geo.fwd.y1+4)||(Math.abs(x-geo.hs.x)<22&&Math.abs(y-geo.hs.y)<22);
      for(let y=0;y<A.h;y++)for(let x=0;x<A.w;x++){const i=(y*A.w+x)*4,df=Math.max(Math.abs(A.d[i]-B.d[i]),Math.abs(A.d[i+1]-B.d[i+1]),Math.abs(A.d[i+2]-B.d[i+2]));
        if(df<=40||skip(x,y))continue;all++;if(Math.hypot(x-ax,y-ay)<95)near++;if(box&&!(x>=box[0]&&x<=box[2]&&y>=box[1]&&y<=box[3]))outside++;}
      const up=a.id==='rainup'?await v.evaluate(()=>__rainSpider.rainMotion()):null;
      const ok=(a.id==='rainup'?up.dir===-1&&up.dy<0:near>=100)&&(!box||outside<40);okAll=okAll&&ok;rows.push({id:a.id,near,all,outside:box?outside:'-',up,ok});
    }
    check('13 each odd thing visibly changes the frame where it is; patches change nothing outside their box (phone, fixed views)',okAll,rows.filter(r=>!r.ok).length?rows.filter(r=>!r.ok):rows.map(r=>r.id+':'+(r.up?'dy'+r.up.dy:r.near)+(r.outside!=='-'?'/out'+r.outside:'')));
    await v.close();}

  // the start must not need a look round: on a phone, from where you stand, everything the first three calls can bring shows up
  {const v=await b.newPage({viewport:{width:390,height:664},deviceScaleFactor:1});
    const grab=async q=>{await v.goto(base+q);await v.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100});await v.waitForTimeout(700);
      return v.evaluate(()=>{const c=document.getElementById('game'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return {w:c.width,d:Array.from(d),bk:__rainSpider.backButton()};});};
    const A=await grab('?view=c-plain&look=0.5');const early=await p.evaluate(()=>SpiderCorridor.ANOMALIES.filter(a=>a.tier<=2).map(a=>a.id));const rows=[];
    for(const id of early){const B=await grab('?view=c-'+id+'&look=0.5');let n=0;
      for(let y=70;y<A.bk.y0-4;y++)for(let x=0;x<A.w;x++){const i=(y*A.w+x)*4;if(Math.max(Math.abs(A.d[i]-B.d[i]),Math.abs(A.d[i+1]-B.d[i+1]),Math.abs(A.d[i+2]-B.d[i+2]))>40)n++;}
      rows.push({id,n});}
    check('13c on a phone without turning, every odd thing the first three calls can bring changes at least 150 px in view',rows.every(r=>r.n>=150),rows);
    await v.close();}

  // the rooftop on a phone: every shadow looks leggy, and the one tell, a twitch of its legs, really shows.
  // What shows through the cloth is compared drawn vs hidden (?ghost=0), and a twitch with its leg up vs down (?lift=0).
  {const v=await b.newPage({viewport:{width:390,height:664},deviceScaleFactor:1});
    const grab=async q=>{await v.goto(base+q);await v.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100});await v.waitForTimeout(500);
      return v.evaluate(()=>{const c=document.getElementById('game'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return {w:c.width,d:Array.from(d),cl:__rainSpider.cloths(),at:__rainSpider.st3.at,sh:__rainSpider.st3.shadows.slice()};});};
    const count=(A,B,x0,y0,x1,y1)=>{let n=0;for(let y=Math.max(0,Math.round(y0));y<Math.round(y1);y++)for(let x=Math.max(0,Math.round(x0));x<Math.min(A.w,Math.round(x1));x++){const i=(y*A.w+x)*4;if(Math.max(Math.abs(A.d[i]-B.d[i]),Math.abs(A.d[i+1]-B.d[i+1]),Math.abs(A.d[i+2]-B.d[i+2]))>25)n++;}return n;};
    const per=(A,B)=>A.cl.map((c,i)=>({i,hide:i===A.at,sh:A.sh[i],inside:count(A,B,c.x-c.sw/2,c.top,c.x+c.sw/2,c.top+c.h*1.1)}));
    const rows={};
    for(const view of ['a3few','a3all','a3curled'])rows[view]=per(await grab('?view='+view),await grab('?view='+view+'&ghost=0'));
    const hid=v=>rows[v].find(r=>r.hide),others=v=>rows[v].filter(r=>!r.hide),med=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)];
    const fewDecoys=others('a3few').filter(r=>r.inside>=150).length,fewBlank=others('a3few').filter(r=>r.inside<20).length;
    const ok=hid('a3few').inside>=200&&fewDecoys>=1&&fewDecoys<=2&&fewDecoys+fewBlank===others('a3few').length
      &&rows.a3all.every(r=>r.inside>=150)
      &&rows.a3curled.every(r=>r.inside>=120)&&hid('a3curled').inside<=1.5*med(others('a3curled').map(r=>r.inside))&&hid('a3curled').inside>=0.6*med(others('a3curled').map(r=>r.inside));
    check('13d on a phone the rooftop shadows all look leggy: one or two beside it in the first round, one behind every piece later, and curled up its shadow is about the size of the others (not the biggest, not the smallest by far)',ok,rows);
    const tw=per(await grab('?view=a3twitch'),await grab('?view=a3twitch&lift=0'));
    check('13e on a phone a twitch shows: mid-twitch only its piece changes, by at least 60 px',tw.find(r=>r.hide).inside>=60&&tw.filter(r=>!r.hide).every(r=>r.inside<5),tw);
    await v.close();}

  // the dash on a phone and a desktop: every place it can pop up is on screen, below the top bar, big enough to hit, and the
  // pop-up really is drawn there (?pop=0 leaves it out); on a phone the laundry does not hang over any of them
  {const rows=[];let ok=true;
    for(const [vw,vh,name] of [[390,844,'phone'],[1280,800,'desktop']]){
      const v=await b.newPage({viewport:{width:vw,height:vh},deviceScaleFactor:1});
      const grab=async q=>{await v.goto(base+q);await v.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100});await v.waitForTimeout(400);
        return v.evaluate(()=>{const c=document.getElementById('game'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return {w:c.width,h:c.height,d:Array.from(d),tg:__rainSpider.popTargets(),cl:__rainSpider.cloths()};});};
      for(let i=0;i<6;i++){const A=await grab('?view=a3pop'+i),B=await grab('?view=a3pop'+i+'&pop=0'),t=A.tg[i];let n=0;
        for(let y=Math.max(0,t.y-t.r);y<Math.min(A.h,t.y+t.r);y++)for(let x=Math.max(0,t.x-t.r);x<Math.min(A.w,t.x+t.r);x++){if(Math.hypot(x-t.x,y-t.y)>t.r)continue;const k=(y*A.w+x)*4;if(Math.max(Math.abs(A.d[k]-B.d[k]),Math.abs(A.d[k+1]-B.d[k+1]),Math.abs(A.d[k+2]-B.d[k+2]))>30)n++;}
        const covered=A.cl.some(c=>t.x>c.x-c.w/2&&t.x<c.x+c.w/2&&t.y>c.top&&t.y<c.top+c.h);
        const r={view:name,i,kind:t.kind,x:t.x,y:t.y,r:t.r,drawn:n,covered,ok:t.x>=0&&t.x<=vw&&t.y>=70&&t.y<=vh&&t.r>=42&&n>=600&&(name!=='phone'||!covered)};
        ok=ok&&r.ok;rows.push(r);}
      await v.close();}
    check('13f in the dash, every place it pops up is on screen below the top bar, at least 42 px to hit, really drawn, and on a phone clear of the laundry (phone, desktop)',ok,rows.filter(r=>!r.ok).length?rows.filter(r=>!r.ok):rows.map(r=>r.view[0]+r.i+':'+r.drawn));}

  // on a phone, a foldable and a desktop, every odd thing sits on screen, clear of the title band, the turn-back button and the arrow
  {const bad=[];
    for(const vp of [{width:390,height:664},{width:800,height:870},{width:1440,height:900}]){
      const v=await b.newPage({viewport:vp,deviceScaleFactor:1});
      for(const a of await p.evaluate(()=>SpiderCorridor.ANOMALIES.map(x=>({id:x.id,at:x.at})))){
        if(a.id==='mirror'||a.id==='rainup')continue;
        await v.goto(base+'?view=c-'+a.id);await v.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100});await v.waitForTimeout(150);
        const r=await v.evaluate(at=>{const P=__rainSpider.plate,l=__PLAYTEST__.snapshot().look,x=innerWidth/2-l*P.pw+at[0]*P.pw,y=P.oy+at[1]*P.ph,bk=__rainSpider.backButton(),fw=__rainSpider.forwardPill(),hs=__rainSpider.hotspots()[0];
          const inR=(q,m)=>q&&x>=q.x0-m&&x<=q.x1+m&&y>=q.y0-m&&y<=q.y1+m;
          return {x:Math.round(x),y:Math.round(y),on:x>=12&&x<=innerWidth-12&&y>=80&&y<=innerHeight-8,underBack:inR(bk,12),underPill:inR(fw,6),underArrow:Math.abs(x-hs.x)<20&&Math.abs(y-hs.y)<22};},a.at);
        if(!r.on||r.underBack||r.underPill||r.underArrow)bad.push(Object.assign({vp:vp.width+'x'+vp.height,id:a.id},r));
      }
      await v.close();
    }
    check('13b on phone, foldable and desktop each odd thing is on screen in its fixed view and not under the title, the button or the arrow',bad.length===0,bad);}

  // the text strips: line breaks, words that fit the device, and keeping off the way-forward arrow (tools/display-check.cjs)
  await require('./display-check.cjs').run(b,base,check);

  // the plain path: no exploring, straight into the two fights
  await p.goto(base);await ready();await p.tap('#skip');await p.waitForTimeout(600);s=await snap();
  check('14 skip starts the street fight straight away',s.act===1&&s.phase==='play'&&!s.over,s);
  await p.touchscreen.tap(195,60);await p.waitForTimeout(500);s=await snap();
  check('15 a tap in the sky throws but does not hit',s.throws===1&&s.hits===0,s);
  await p.waitForFunction(()=>__PLAYTEST__.snapshot().lives<3,null,{polling:100,timeout:45000});
  check('16 an unanswered spider lunges and costs a life',(await snap()).lives===2,await snap());
  await p.waitForFunction(()=>__PLAYTEST__.snapshot().phase==='play',null,{polling:100,timeout:5000});
  for(let i=0;i<90;i++){const q=await snap();if(q.act!==1||q.over||q.phase==='won')break;await tapBody();await p.waitForTimeout(470);}
  await p.waitForFunction(()=>getComputedStyle(document.getElementById('actcard')).opacity!=='0',null,{polling:100,timeout:6000}).catch(()=>{});
  const card=await p.evaluate(()=>document.getElementById('actcard').innerText);
  check('17 on the plain path, winning act one shows the act-two card',/第二幕/.test(card),{card});
  await p.goto(base);await ready();await p.tap('#start2');await p.waitForTimeout(500);s=await snap();
  check('18 the cover link starts straight into act two',s&&s.act===2&&!s.over,s);
  await p.goto(base);await ready();await p.tap('#start3');await p.waitForTimeout(500);s=await snap();
  check('18b the cover link starts straight into act three on the rooftop, four pieces on a phone',s&&s.act===3&&!s.over&&(await p.evaluate(()=>__rainSpider.st3.maxCloths))===4,s);
  const ft=await p.evaluate(()=>new Promise(res=>{const ts=[];let n=0;function f(t){ts.push(t);if(++n<120)requestAnimationFrame(f);else{const d=ts.slice(1).map((x,i)=>x-ts[i]).sort((a,b)=>a-b);res({median:d[d.length>>1],p95:d[Math.floor(d.length*0.95)]});}}requestAnimationFrame(f);}));
  check('19 frame time median under 20 ms on this machine (headless, no GPU)',ft.median<20,ft);
  const q=await b.newPage({viewport:{width:390,height:664},deviceScaleFactor:1,hasTouch:true,isMobile:true});
  await q.goto(base);await q.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100,timeout:30000});
  const vis=await q.evaluate(()=>['start','skip','start2','start3'].map(id=>{const r=document.getElementById(id).getBoundingClientRect(),c=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    return {id,inside:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,onTop:c&&c.id===id,h:Math.round(r.height)};}));
  check('20 on a 390x664 phone all cover buttons are fully visible, on top and at least 44 px tall',vis.every(v=>v.inside&&v.onTop&&v.h>=44),vis);
  await q.close();
  check('21 no page errors during play',errs.length===0,errs);
  await b.close();
  require('fs').writeFileSync(out+'/report.json',JSON.stringify(results,null,1));
  process.exit(results.every(r=>r.ok)?0:1);
})().catch(e=>{console.error(e);process.exit(2);});
