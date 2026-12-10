// Browser check: real taps through the whole story on a phone-sized page (exploring, both fights), then the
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
  const idle=()=>p.waitForFunction(()=>{const s=__PLAYTEST__.snapshot();return s&&s.mode==='explore'&&!s.trans&&!__rainSpider.switching;},null,{polling:100,timeout:8000});
  // face a hotspot, then tap it the way a finger would
  const tapSpot=async id=>{await idle().catch(()=>{});await p.evaluate(i=>__rainSpider.face(i),id);await p.waitForTimeout(120);
    const h=(await p.evaluate(()=>__rainSpider.hotspots())).find(x=>x.id===id);if(!h)return false;
    await p.touchscreen.tap(h.x,h.kind==='item'?h.y-h.h*0.45:h.y);await p.waitForTimeout(150);return true;};
  const walk=async to=>{await tapSpot(to);await p.waitForTimeout(250);await idle().catch(()=>{});return (await snap()).node;};

  await p.goto(base);await ready();
  check('1 page loads without errors or failed requests',errs.length===0&&bad.length===0,{errs,bad});
  await p.screenshot({path:out+'/1-cover.png'});
  await p.tap('#start');await p.waitForTimeout(1200);
  let s=await snap();const hs=await p.evaluate(()=>__rainSpider.hotspots());
  check('2 start puts you in the arcade, exploring, with three ways to go',s.mode==='explore'&&s.node==='arcade'&&hs.filter(h=>h.kind==='exit').length===3,{s,hs});
  await p.screenshot({path:out+'/2-arcade.png'});
  // a drag turns the head
  const l0=(await snap()).look;await p.touchscreen.tap(1,1).catch(()=>{});
  await p.evaluate(()=>{const c=document.getElementById('game');const ev=(t,x)=>c.dispatchEvent(new PointerEvent(t,{clientX:x,clientY:400,pointerType:'touch',bubbles:true}));ev('pointerdown',300);ev('pointermove',200);ev('pointermove',100);window.dispatchEvent(new PointerEvent('pointerup',{clientX:100,clientY:400,pointerType:'touch'}));});
  await p.waitForTimeout(100);const l1=(await snap()).look;
  check('3 dragging a finger across the screen turns the view',Math.abs(l1-l0)>0.02,{l0,l1});
  const n1=await walk('corner');s=await snap();
  check('4 empty-handed at the street corner: it shows itself in the fog and no fight starts',n1==='corner'&&s.flags.scared&&s.mode==='explore',s);
  await p.waitForTimeout(600);await p.screenshot({path:out+'/3-corner-scare.png'});
  await p.waitForTimeout(6000);const said=await p.evaluate(()=>__rainSpider.screenText());
  check('4b six seconds after the scare the screen still says where to find slippers',/横巷/.test(said||'')&&/鞋摊|拖鞋/.test(said||''),{said});
  await p.screenshot({path:out+'/3b-corner-guide.png'});
  await p.keyboard.press('s');await p.waitForTimeout(700);await idle();
  check('5 S goes back the way you came',(await snap()).node==='arcade',await snap());
  await walk('alley');await tapSpot('bag');s=await snap();
  check('6 the bag of slippers lies by the shoe stall in the alley and can be picked up',s.node==='alley'&&s.items.includes('bag'),s);
  await p.screenshot({path:out+'/4-alley.png'});
  await walk('yard');await tapSpot('torch');await tapSpot('tank');s=await snap();
  check('7 the torch on the courtyard window sill can be picked up',s.node==='yard'&&s.items.includes('torch'),s);
  await p.screenshot({path:out+'/5-yard.png'});
  await walk('alley');await walk('arcade');await walk('stairs');
  await tapSpot('balcony');await p.waitForTimeout(300);s=await snap();
  check('8 the stairs gate is locked before the street fight',s.node==='stairs'&&!s.flags.gateOpen,s);
  await tapSpot('tincture');s=await snap();
  check('9 the red tincture adds a life',s.items.includes('tincture')&&s.lives===4,s);
  await p.screenshot({path:out+'/6-stairs.png'});
  await walk('arcade');await tapSpot('corner');
  await p.waitForFunction(()=>{const s=__PLAYTEST__.snapshot();return s&&s.act===1&&!__rainSpider.switching;},null,{polling:100,timeout:9000});
  s=await snap();
  check('10 with the slippers, the corner starts the street fight with the lives you have',s.act===1&&s.lives===4&&s.phase==='play',s);
  await p.waitForTimeout(800);await p.screenshot({path:out+'/7-fight1.png'});
  const tapBody=async()=>{const q=await p.evaluate(()=>__rainSpider.spiderScreen());await p.touchscreen.tap(q.bx,q.by);};
  for(let i=0;i<90;i++){const q=await snap();if(!q||q.act!==1||q.over||q.phase==='won')break;await tapBody();await p.waitForTimeout(470);}
  await p.waitForFunction(()=>{const s=__PLAYTEST__.snapshot();return s&&s.mode==='explore'&&!__rainSpider.switching;},null,{polling:100,timeout:9000}).catch(()=>{});
  s=await snap();
  check('11 winning the street fight puts you back on the corner with the gate open',s.mode==='explore'&&s.node==='corner'&&s.flags.act1Won&&s.flags.gateOpen,s);
  await walk('arcade');await walk('stairs');await tapSpot('balcony');
  await p.waitForFunction(()=>{const s=__PLAYTEST__.snapshot();return s&&s.act===2&&!__rainSpider.switching;},null,{polling:100,timeout:9000}).catch(()=>{});
  s=await snap();
  check('12 the balcony starts the second fight with the lives carried over',s.act===2&&s.hp===16&&s.lives>=1,s);
  const tapLead=async()=>{const a=await p.evaluate(()=>__rainSpider.spiderScreen());await p.waitForTimeout(80);const c=await p.evaluate(()=>__rainSpider.spiderScreen());
    const k=0.36/0.08;await p.touchscreen.tap(Math.max(2,Math.min(387,c.bx+(c.bx-a.bx)*k)),Math.max(60,c.by+(c.by-a.by)*k));};
  for(let i=0;i<140;i++){const q=await snap();if(q.over||q.phase==='won'||q.phase==='lost')break;await tapLead();await p.waitForTimeout(380);}
  await p.waitForFunction(()=>getComputedStyle(document.getElementById('end')).opacity==='1',null,{polling:100,timeout:9000}).catch(()=>{});
  const endText=await p.evaluate(()=>document.getElementById('end').innerText);
  await p.screenshot({path:out+'/8-end.png'});
  check('13 the thread snaps and the end card counts the things found',/蛛丝断了/.test(endText)&&/找到 3\/3 样东西/.test(endText),{endText});
  await p.tap('#again');await p.waitForTimeout(1200);s=await snap();
  check('14 again starts the story over in the arcade, empty-handed',s.mode==='explore'&&s.node==='arcade'&&s.items.length===0&&s.lives===3,s);

  // the plain path: no exploring, straight into the two fights
  await p.goto(base);await ready();await p.tap('#skip');await p.waitForTimeout(600);s=await snap();
  check('15 skip starts the street fight straight away',s.act===1&&s.phase==='play'&&!s.over,s);
  await p.touchscreen.tap(195,60);await p.waitForTimeout(500);s=await snap();
  check('16 a tap in the sky throws but does not hit',s.throws===1&&s.hits===0,s);
  await p.waitForFunction(()=>__PLAYTEST__.snapshot().lives<3,null,{polling:100,timeout:45000});
  check('17 an unanswered spider lunges and costs a life',(await snap()).lives===2,await snap());
  await p.waitForFunction(()=>__PLAYTEST__.snapshot().phase==='play',null,{polling:100,timeout:5000});
  for(let i=0;i<90;i++){const q=await snap();if(q.act!==1||q.over||q.phase==='won')break;await tapBody();await p.waitForTimeout(470);}
  await p.waitForFunction(()=>getComputedStyle(document.getElementById('actcard')).opacity!=='0',null,{polling:100,timeout:6000}).catch(()=>{});
  const card=await p.evaluate(()=>document.getElementById('actcard').innerText);
  check('18 on the plain path, winning act one shows the act-two card',/第二幕/.test(card),{card});
  await p.goto(base);await ready();await p.tap('#start2');await p.waitForTimeout(500);s=await snap();
  check('19 the cover link starts straight into act two',s&&s.act===2&&!s.over,s);
  const ft=await p.evaluate(()=>new Promise(res=>{const ts=[];let n=0;function f(t){ts.push(t);if(++n<120)requestAnimationFrame(f);else{const d=ts.slice(1).map((x,i)=>x-ts[i]).sort((a,b)=>a-b);res({median:d[d.length>>1],p95:d[Math.floor(d.length*0.95)]});}}requestAnimationFrame(f);}));
  check('20 frame time median under 20 ms on this machine (headless, no GPU)',ft.median<20,ft);
  const q=await b.newPage({viewport:{width:390,height:664},deviceScaleFactor:1,hasTouch:true,isMobile:true});
  await q.goto(base);await q.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100,timeout:30000});
  const vis=await q.evaluate(()=>['start','skip','start2'].map(id=>{const r=document.getElementById(id).getBoundingClientRect(),c=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    return {id,inside:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,onTop:c&&c.id===id,h:Math.round(r.height)};}));
  check('21 on a 390x664 phone all cover buttons are fully visible, on top and at least 44 px tall',vis.every(v=>v.inside&&v.onTop&&v.h>=44),vis);
  await q.close();
  check('22 no page errors during play',errs.length===0,errs);
  await b.close();
  require('fs').writeFileSync(out+'/report.json',JSON.stringify(results,null,1));
  process.exit(results.every(r=>r.ok)?0:1);
})().catch(e=>{console.error(e);process.exit(2);});
