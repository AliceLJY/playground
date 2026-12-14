// Display checks for the text strips (the rule card, "you missed ..." and the rooftop lines): how the lines break,
// that the words fit the device, and that the strip keeps off the way-forward arrow and its label.
// Part of browser-check.cjs; on its own: NODE_PATH="$(npm root -g)" node tools/display-check.cjs <base-url> [items, e.g. 24,26]
const NO_START='，。、；：！？）》」』',NO_END='（《「『';
const PHONE={viewport:{width:390,height:664},hasTouch:true,isMobile:true},TALL={viewport:{width:390,height:844},hasTouch:true,isMobile:true};
const FOLD={viewport:{width:800,height:870},hasTouch:true,isMobile:true},DESK={viewport:{width:1280,height:720}};
const tag=o=>o.viewport.width+'x'+o.viewport.height;
// what is wrong with the way a text broke into lines, or null
function badBreak(text,lines){
  if(!lines||lines.join('')!==text)return 'text lost';
  for(const l of lines){if(NO_START.includes([...l][0]))return 'line starts with "'+[...l][0]+'"';if(NO_END.includes([...l].pop()))return 'line ends with "'+[...l].pop()+'"';}
  const last=[...lines[lines.length-1]].length;
  if(lines.length>1&&last<5)return 'last line is only '+last+' characters';
  return null;
}
// only: item numbers to run (all when left out), for quick turns while working on one of them
async function run(b,base,check,only){
  const want=n=>!only||!only.length||only.includes(n);
  const open=async(opts,q)=>{const v=await b.newPage(Object.assign({deviceScaleFactor:1},opts));await v.goto(base+q);await v.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100,timeout:30000});await v.waitForTimeout(150);return v;};
  // put a line on the corridor strip and read back where it was drawn and how it broke
  const show=async(v,text)=>{await v.evaluate(t=>__rainSpider.showLine(t),text);await v.waitForFunction(t=>{const s=__rainSpider.strip();return s&&s.lines.join('')===t;},text,{polling:30,timeout:3000});return v.evaluate(()=>__rainSpider.strip());};

  // 22: no line starts with a comma or a full stop, none ends with an opening bracket, and the last line is not a stub
  if(want(22)){const bad=[];let n=0;
    for(const o of [PHONE,TALL,FOLD,DESK]){
      const v=await open(o,'?view=c-first');
      const texts=await v.evaluate(()=>[__rainSpider.screenText(),SpiderCorridor.wrongText(null)].concat(SpiderCorridor.ANOMALIES.map(a=>SpiderCorridor.wrongText(a.id))));
      for(const t of texts){const s=await show(v,t),why=badBreak(t,s.lines);n++;if(why)bad.push({vp:tag(o),why,lines:s.lines});}
      await v.close();}
    // the rooftop strip breaks its lines the same way: the rule you get on arriving, and what it says when it gets you
    for(const o of [PHONE,DESK]){
      const v=await open(o,'');await v.click('#start3');await v.waitForFunction(()=>__rainSpider.strip3(),null,{polling:50,timeout:5000});
      let s=await v.evaluate(()=>({text:__rainSpider.msg3(),lines:__rainSpider.strip3().lines})),why=badBreak(s.text,s.lines);n++;if(why)bad.push({vp:tag(o),why,lines:s.lines});
      await v.goto(base+'?view=a3lunge');await v.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready&&__rainSpider.strip3(),null,{polling:100,timeout:30000});
      s=await v.evaluate(()=>({text:__rainSpider.msg3(),lines:__rainSpider.strip3().lines}));why=badBreak(s.text,s.lines);n++;if(why)bad.push({vp:tag(o),why,lines:s.lines});
      await v.close();}
    check('22 on phone, foldable and desktop no line of the rule card, the seventeen corridor lines or the rooftop lines starts with a comma or full stop, ends with an opening bracket, or leaves a stub as its last line',bad.length===0,bad.length?bad:n+' texts');}

  // 23: the rule card says how to look round in the words of the device: a mouse or keys on a computer, a finger on a phone
  if(want(23)){const rows=[];
    for(const [o,want,not] of [[DESK,'鼠标','手指'],[PHONE,'手指','鼠标'],[FOLD,'手指','鼠标']]){
      const v=await open(o,'?view=c-first'),said=await v.evaluate(()=>__rainSpider.screenText())||'';
      rows.push({vp:tag(o),ok:said.includes(want)&&!said.includes(not),said});await v.close();}
    check('23 the opening rule card speaks of the mouse (not a finger) on a computer, and of a finger (not the mouse) on a phone and a foldable',rows.every(r=>r.ok),rows.filter(r=>!r.ok).length?rows.filter(r=>!r.ok):rows.map(r=>r.vp));}

  // 24: the strip never lies on the way-forward label or its arrow, stays on screen and off the turn-back button, on
  // computers down to a short 1280x600 window, a foldable and phones. Three lengths: the rule card, the longest
  // "you missed ..." line and the one line after a right call. One exception, written down rather than hidden: on a
  // short phone (390x664) the four-line rule card has 106 px between the arrow and the button and needs 104 plus gaps,
  // so it may cover up to 6 px of the arrow's stem (what it covered before the rule text was reworded); the label stays clear.
  if(want(24)){const bad=[],seen=[];const cut=(a,b)=>Math.min(a.x1,b.x1)>Math.max(a.x0,b.x0)?Math.max(0,Math.round(Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0))):0;
    const SHORT={viewport:{width:1280,height:600}},LAPTOP={viewport:{width:1366,height:650}},WIDE={viewport:{width:1440,height:900}};
    for(const o of [DESK,WIDE,LAPTOP,SHORT,FOLD,TALL,PHONE]){
      const v=await open(o,'?view=c-first');
      const texts=await v.evaluate(()=>[['rule',__rainSpider.screenText()],['missed',SpiderCorridor.ANOMALIES.map(a=>SpiderCorridor.wrongText(a.id)).sort((a,b)=>b.length-a.length)[0]],['right',SpiderCorridor.rightText({count:1,need:6})]]);
      for(const [kind,t] of texts){
        const s=await show(v,t),g=await v.evaluate(()=>({pill:__rainSpider.forwardPill(),hs:__rainSpider.hotspots()[0],back:__rainSpider.backButton(),W:innerWidth,H:innerHeight}));
        const label={x0:g.pill.x0+8,x1:g.pill.x1-8,y0:g.pill.y0+10,y1:g.pill.y1-10},arrow={x0:g.hs.x-15,x1:g.hs.x+15,y0:g.hs.y-16,y1:g.hs.y+16};
        const r={vp:tag(o),kind,lines:s.lines.length,y:[Math.round(s.y0),Math.round(s.y1)],onLabel:cut(s,label),onArrow:cut(s,arrow),onButton:cut(s,g.back),on:s.x0>=0&&s.x1<=g.W&&s.y0>=70&&s.y1<=g.H-6};
        // at 16:9 and 16:10 the one line after a right call stays above the button row: the slipper and the eyes lie in that row
        r.row=!(kind==='right'&&(o===DESK||o===WIDE))||s.y1<=g.back.y0-8;
        const stem=o===PHONE&&kind==='rule'?6:0;
        r.ok=r.onLabel===0&&r.onArrow<=stem&&r.onButton===0&&r.on&&r.row;seen.push(r);if(!r.ok)bad.push(r);}
      await v.close();}
    check('24 the text strip keeps off the way-forward label and arrow, the turn-back button and the screen edge on computers (down to 1280x600), a foldable and phones; on a short phone the rule card may cover at most 6 px of the arrow stem',bad.length===0,bad.length?bad:seen.map(r=>r.vp+' '+r.kind+':'+r.lines+'@'+r.y[0]+(r.onArrow?' stem'+r.onArrow:'')));}

  // 25: a desktop window flatter than 16:9 must not crop the odd things away. In 1366x650, 1280x600 and 1536x730 each of the
  // thirteen placed ones, faced the way its fixed view faces it, sits on screen clear of the title, the hearts, the sound
  // button, the turn-back button and the arrow; and each changes about as much of the frame as it does at 1280x720 (changed
  // pixels outside the HUD, scaled by the picture's area, at least 60%; for the rain only its direction). The framings that were
  // signed off do not move: at 1280x720, 1440x900 and on a 390x664 phone the picture is laid out exactly as before.
  if(want(25)){const FLAT=[{viewport:{width:1366,height:650}},{viewport:{width:1280,height:600}},{viewport:{width:1536,height:730}}],WIDE={viewport:{width:1440,height:900}};
    const frame=v=>v.evaluate(()=>{const c=document.getElementById('game'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s='';for(let i=0;i<d.length;i+=0x8000)s+=String.fromCharCode.apply(null,d.subarray(i,i+0x8000));return btoa(s);}).then(x=>Buffer.from(x,'base64'));
    const go=async(v,q)=>{await v.goto(base+q);await v.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100,timeout:30000});await v.waitForTimeout(450);};
    const measure=async o=>{const v=await b.newPage(Object.assign({deviceScaleFactor:1},o)),W=o.viewport.width,H=o.viewport.height,plain={},rows=[];
      await go(v,'?view=c-plain');const ids=await v.evaluate(()=>SpiderCorridor.ANOMALIES.map(a=>({id:a.id,at:a.at})));
      for(const a of ids){
        await go(v,'?view=c-'+a.id);
        const g=await v.evaluate(()=>({look:__PLAYTEST__.snapshot().look,P:{pw:__rainSpider.plate.pw,ph:__rainSpider.plate.ph,oy:__rainSpider.plate.oy},bk:__rainSpider.backButton(),fw:__rainSpider.forwardPill(),hs:__rainSpider.hotspots()[0]}));
        const B=await frame(v),dir=a.id==='rainup'?(await v.evaluate(()=>__rainSpider.rainMotion())).dir:null,key=String(g.look);if(!plain[key]){await go(v,'?view=c-plain&look='+a.at[0]);plain[key]=await frame(v);}
        const A=plain[key],x=W/2-g.look*g.P.pw+a.at[0]*g.P.pw,y=g.P.oy+a.at[1]*g.P.ph;
        const hud=(px,py)=>(Math.abs(px-W/2)<=140&&py<70)||(px<90&&py<36)||(px>W-60&&py<60)||(px>=g.bk.x0-12&&px<=g.bk.x1+12&&py>=g.bk.y0-12&&py<=g.bk.y1+12)||(g.fw&&px>=g.fw.x0-6&&px<=g.fw.x1+6&&py>=g.fw.y0-6&&py<=g.fw.y1+6)||(Math.abs(px-g.hs.x)<20&&Math.abs(py-g.hs.y)<22);
        let n=0;for(let py=0;py<H;py++)for(let px=0;px<W;px++){const i=(py*W+px)*4;if(Math.max(Math.abs(A[i]-B[i]),Math.abs(A[i+1]-B[i+1]),Math.abs(A[i+2]-B[i+2]))>40&&!hud(px,py))n++;}
        const global=a.id==='mirror'||a.id==='rainup';
        rows.push({id:a.id,x:Math.round(x),y:Math.round(y),n,ph:g.P.ph,P:g.P,dir,placed:global||(x>=12&&x<=W-12&&y>=56&&y<=H-8&&!hud(x,y))});}
      await v.close();return rows;};
    const ref=await measure(DESK),bad=[],seen=[];
    for(const o of FLAT){const rows=await measure(o);
      rows.forEach((r,i)=>{const share=r.n/(ref[i].n*Math.pow(r.ph/ref[i].ph,2)),ok=r.placed&&(r.id==='rainup'?r.dir===-1:share>=0.6);
        seen.push(tag(o)+' '+r.id+':'+Math.round(share*100)+'%');if(!ok)bad.push({vp:tag(o),id:r.id,x:r.x,y:r.y,placed:r.placed,share:Math.round(share*100)+'%'});});}
    // the signed-off framings: the same picture size and offset as the layout always gave them
    const pins=[];
    for(const [o,zoom] of [[DESK,1.15],[WIDE,1.15],[PHONE,1]]){const v=await open(o,'?view=c-plain'),W=o.viewport.width,H=o.viewport.height;
      const P=await v.evaluate(()=>({pw:__rainSpider.plate.pw,ph:__rainSpider.plate.ph,oy:__rainSpider.plate.oy}));await v.close();
      const ph=Math.max(W*9/16,H)*zoom,oy=Math.min(0,Math.max(H-ph,H/2-0.49*ph));
      pins.push({vp:tag(o),ok:Math.abs(P.ph-ph)<0.01&&Math.abs(P.pw-ph*16/9)<0.01&&Math.abs(P.oy-oy)<0.01,P});}
    check('25 in desktop windows flatter than 16:9 (1366x650, 1280x600, 1536x730) each odd thing is on screen clear of the HUD and shows at least 60% of what it shows at 1280x720; the framing at 1280x720, 1440x900 and on a 390x664 phone is unchanged',bad.length===0&&pins.every(q=>q.ok),bad.length||!pins.every(q=>q.ok)?{bad,pins:pins.filter(q=>!q.ok)}:seen.length+' views, least '+seen.map(x=>+x.split(':')[1].slice(0,-1)).sort((a,b)=>a-b)[0]+'%');}

  // 26: the one line after a right call lies over the next stretch, which may be an odd one, so it must hide none of it.
  // On two phones and a foldable, standing where the stretch puts you (not turned): for each placed odd thing, the pixels
  // it changes (odd view against plain view, outside the HUD) that fall under the strip, at most 1% of them. And once you
  // start to turn, the line goes: after a real right call and a real drag it is off the screen within half a second.
  if(want(26)){const bad=[],seen=[];
    const frame=v=>v.evaluate(()=>{const c=document.getElementById('game'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let s='';for(let i=0;i<d.length;i+=0x8000)s+=String.fromCharCode.apply(null,d.subarray(i,i+0x8000));return btoa(s);}).then(x=>Buffer.from(x,'base64'));
    for(const o of [PHONE,TALL,FOLD]){const W=o.viewport.width,H=o.viewport.height,v=await open(o,'?view=c-plain&look=0.5');await v.waitForTimeout(300);
      const A=await frame(v),ids=await v.evaluate(()=>SpiderCorridor.ANOMALIES.filter(a=>a.id!=='mirror'&&a.id!=='rainup').map(a=>a.id)),line=await v.evaluate(()=>SpiderCorridor.rightText({count:2,need:6}));
      for(const id of ids){await v.goto(base+'?view=c-'+id+'&look=0.5');await v.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100,timeout:30000});await v.waitForTimeout(450);
        const B=await frame(v),s=await show(v,line),g=await v.evaluate(()=>({bk:__rainSpider.backButton(),fw:__rainSpider.forwardPill(),hs:__rainSpider.hotspots()[0]}));
        const hud=(px,py)=>py<70||(px>=g.bk.x0-4&&px<=g.bk.x1+4&&py>=g.bk.y0-4&&py<=g.bk.y1+4)||(g.fw&&px>=g.fw.x0-4&&px<=g.fw.x1+4&&py>=g.fw.y0-4&&py<=g.fw.y1+4)||(Math.abs(px-g.hs.x)<22&&Math.abs(py-g.hs.y)<22);
        let n=0,under=0;for(let py=0;py<H;py++)for(let px=0;px<W;px++){const i=(py*W+px)*4;if(Math.max(Math.abs(A[i]-B[i]),Math.abs(A[i+1]-B[i+1]),Math.abs(A[i+2]-B[i+2]))<=40||hud(px,py))continue;n++;if(px>=s.x0-4&&px<=s.x1+4&&py>=s.y0-4&&py<=s.y1+4)under++;}
        seen.push(tag(o)+' '+id+':'+under+'/'+n);if(under>Math.max(3,n*0.01))bad.push({vp:tag(o),id,under,of:n,strip:[s.x0,s.y0,s.x1,s.y1].map(Math.round)});}
      await v.close();}
    // a real right call, then a real drag: the line is on screen before the drag and gone soon after
    const v=await open(PHONE,'');await v.tap('#start');await v.waitForTimeout(1200);
    const h=(await v.evaluate(()=>__rainSpider.hotspots()))[0];await v.touchscreen.tap(h.x,h.y);
    await v.waitForFunction(()=>{const q=__PLAYTEST__.snapshot();return q.decisions===1&&!q.trans;},null,{polling:50,timeout:6000});await v.waitForTimeout(150);
    const before=await v.evaluate(()=>__rainSpider.strip()&&__rainSpider.strip().lines.join(''));
    await v.evaluate(()=>{const c=document.getElementById('game');const ev=(t,x)=>c.dispatchEvent(new PointerEvent(t,{clientX:x,clientY:300,pointerType:'touch',bubbles:true}));ev('pointerdown',300);ev('pointermove',240);ev('pointermove',180);window.dispatchEvent(new PointerEvent('pointerup',{clientX:180,clientY:300,pointerType:'touch'}));});
    await v.waitForTimeout(500);const after=await v.evaluate(()=>({strip:__rainSpider.strip()&&__rainSpider.strip().lines.join(''),look:__PLAYTEST__.snapshot().look}));await v.close();
    const turned=!!before&&after.look!==0.5&&!after.strip;
    check('26 on phones and a foldable the line after a right call hides none of the next stretch: standing still it lies on at most 1% of what any odd thing changes, and it goes within half a second of starting to turn',bad.length===0&&turned,bad.length||!turned?{bad,turn:{before,after}}:seen.length+' views, most under the strip '+seen.map(x=>+x.split(':')[1].split('/')[0]).sort((a,b)=>b-a)[0]+' px');}

  // 27: the four things a first-time player could not tell from the screen are now said on it, on a phone and a computer.
  // a, b: the opening card says this stretch is the plain one and walking on counts as the first, and that every later
  // stretch is compared with this one. c: after a right call the big word counts right calls ("走对 N 段"), and the line
  // below speaks of the stretch behind you. d: a wrong call says it costs no life; the first right call of a clean run
  // says what a clean run earns, in a third line under the big word that sits between the ceiling tube and the floor,
  // clear of the three odd things that stretch can bring; after a mistake that line is not shown again.
  if(want(27)){const rows=[];
    for(const o of [PHONE,DESK]){const r={vp:tag(o)},v=await open(o,''),key=o===DESK;
      const act=async dir=>{const d0=(await v.evaluate(()=>__PLAYTEST__.snapshot())).decisions;
        if(key)await v.keyboard.press(dir==='back'?'s':'w');else if(dir==='back'){const q=await v.evaluate(()=>__rainSpider.backButton());await v.touchscreen.tap((q.x0+q.x1)/2,(q.y0+q.y1)/2);}else{const h=(await v.evaluate(()=>__rainSpider.hotspots()))[0];await v.touchscreen.tap(h.x,h.y);}
        await v.waitForFunction(n=>{const q=__PLAYTEST__.snapshot();return q.decisions>n&&!q.trans;},d0,{polling:50,timeout:6000});await v.waitForTimeout(120);
        return v.evaluate(()=>({flash:__rainSpider.flashLines&&__rainSpider.flashLines(),strip:__rainSpider.strip()&&__rainSpider.strip().lines.join(''),P:{ph:__rainSpider.plate.ph,oy:__rainSpider.plate.oy},H:innerHeight,tier:SpiderCorridor.tierCap(__PLAYTEST__.snapshot().count)}));};
      if(key)await v.click('#start');else await v.tap('#start');await v.waitForTimeout(1200);
      const card=await v.evaluate(()=>__rainSpider.screenText())||'';
      r.a=card.includes('眼前这段是原样，往前走就算第 1 段');r.b=card.includes('记住它现在的样子，后面每一段都拿它来比')&&!card.includes('本来的样子');r.rule=/回头/.test(card)&&/往前/.test(card);
      const first=await act('forward'),f=first.flash||{lines:[]};
      r.c=f.lines[0]==='走对 1 段'&&f.lines[1]==='还差 5 段到街口'&&(first.strip||'').includes('刚才那段没看走眼');
      r.bonus=f.lines[2]==='一次都没看走眼，到街口多一条命';
      // that third line sits below the tube and above the floor things, and only the three plain-sight ones can be on this stretch
      r.clear=first.tier===1&&f.y0>first.P.oy+0.19*first.P.ph&&f.y1<first.P.oy+0.64*first.P.ph;
      // now a mistake: walk on if this stretch is odd, turn back if it is plain
      const odd=await v.evaluate(()=>__PLAYTEST__.snapshot().anomaly),wrong=await act(odd?'forward':'back');
      r.d=(wrong.strip||'').includes('看走眼不扣命，只是从头再数')&&wrong.flash&&wrong.flash.lines[0]==='看走眼了';
      const again=await act('forward');r.once=again.flash&&again.flash.lines[0]==='走对 1 段'&&!again.flash.lines[2];
      r.ok=r.a&&r.b&&r.rule&&r.c&&r.bonus&&r.clear&&r.d&&r.once;if(!r.ok)Object.assign(r,{card,first,wrong:wrong.strip,again:again.flash});rows.push(r);await v.close();}
    check('27 on a phone and a computer the screen says: this first stretch is the plain one and walking on is stretch 1; every stretch is compared with it; the big word counts right calls; a wrong call costs no life; and, once, on the first right call of a clean run, what a clean run earns',rows.every(r=>r.ok),rows.every(r=>r.ok)?rows.map(r=>r.vp):rows.filter(r=>!r.ok));}
}
module.exports={run,badBreak};
if(require.main===module){
  const {chromium}=require('playwright');
  const base=(process.argv[2]||'http://127.0.0.1:8765/rain-spider/').replace(/\/?$/,'/');
  const results=[];const check=(name,ok,info)=>{results.push(!!ok);console.log((ok?'PASS ':'FAIL ')+name+(info!=null?'  '+JSON.stringify(info):''));};
  (async()=>{const b=await chromium.launch();await run(b,base,check,(process.argv[3]||'').split(',').filter(Boolean).map(Number));await b.close();process.exit(results.every(Boolean)?0:1);})().catch(e=>{console.error(e);process.exit(2);});
}
