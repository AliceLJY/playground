// Browser check: real taps through a whole game on a phone-sized page, plus the fixed shots.
// Usage: NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <base-url> <out-dir>
const {chromium}=require('playwright');
const base=(process.argv[2]||'http://127.0.0.1:8765/rain-spider/').replace(/\/?$/,'/'),out=process.argv[3]||'/tmp/rain-spider-check';
require('fs').mkdirSync(out,{recursive:true});
const results=[];const check=(name,ok,info)=>{results.push({name,ok:!!ok,info});console.log((ok?'PASS ':'FAIL ')+name+(info!=null?'  '+JSON.stringify(info):''));};
(async()=>{
  const b=await chromium.launch();
  const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
  const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/vibrate/.test(m.text()))errs.push(m.text());});
  const bad=[];p.on('response',r=>{if(r.status()>=400)bad.push(r.status()+' '+r.url());});
  await p.goto(base);
  await p.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100,timeout:20000});
  check('1 page loads without errors or failed requests',errs.length===0&&bad.length===0,{errs,bad});
  await p.screenshot({path:out+'/1-cover.png'});
  await p.tap('#start');await p.waitForTimeout(600);
  const s0=await p.evaluate(()=>__PLAYTEST__.snapshot());
  check('2 start hides the cover and the spider walks in',s0.phase==='play'&&await p.evaluate(()=>getComputedStyle(document.getElementById('cover')).opacity!=='1'),s0);
  // tap where the body is, like a player who aims; also tap the sky once
  const tapBody=async()=>{const b=await p.evaluate(()=>__rainSpider.spiderScreen());await p.touchscreen.tap(b.bx,b.by);};
  await p.touchscreen.tap(195,60);await p.waitForTimeout(500);
  const sky=await p.evaluate(()=>__PLAYTEST__.snapshot());
  check('3 a tap in the sky throws but does not hit',sky.throws===1&&sky.hits===0,sky);
  let shot=false;
  for(let i=0;i<14;i++){await tapBody();await p.waitForTimeout(470);if(!shot&&i===3){await p.screenshot({path:out+'/2-playing.png'});shot=true;}}
  const s1=await p.evaluate(()=>__PLAYTEST__.snapshot());
  check('4 aimed taps hit the spider and push it back',s1.hits>=6&&s1.hp<20,s1);
  // now stop throwing and let it come: it must lunge and take a life
  await p.waitForFunction(()=>__PLAYTEST__.snapshot().lives<3,null,{polling:100,timeout:40000});
  await p.screenshot({path:out+'/3-bitten.png'});
  const s2=await p.evaluate(()=>__PLAYTEST__.snapshot());
  check('5 an unanswered spider lunges and costs a life',s2.lives===2,s2);
  await p.waitForFunction(()=>__PLAYTEST__.snapshot().phase==='play',null,{polling:100,timeout:5000});
  // finish it off with aimed taps
  for(let i=0;i<80;i++){const s=await p.evaluate(()=>__PLAYTEST__.snapshot());if(s.over||s.phase==='won')break;await tapBody();await p.waitForTimeout(470);}
  await p.waitForFunction(()=>getComputedStyle(document.getElementById('end')).opacity==='1',null,{polling:100,timeout:8000}).catch(()=>{});
  const s3=await p.evaluate(()=>__PLAYTEST__.snapshot());
  const endText=await p.evaluate(()=>document.getElementById('end').innerText);
  await p.screenshot({path:out+'/4-end.png'});
  check('6 enough hits win and the end card shows the numbers',s3.over&&s3.phase==='won'&&/用时/.test(endText),{s3,endText});
  await p.tap('#again');await p.waitForTimeout(500);
  const s4=await p.evaluate(()=>__PLAYTEST__.snapshot());
  check('7 again starts a fresh game',s4.hp===20&&s4.lives===3&&s4.phase==='play'&&!s4.over,s4);
  // frame time while playing
  const ft=await p.evaluate(()=>new Promise(res=>{const ts=[];let n=0;function f(t){ts.push(t);if(++n<120)requestAnimationFrame(f);else{const d=ts.slice(1).map((x,i)=>x-ts[i]).sort((a,b)=>a-b);res({median:d[d.length>>1],p95:d[Math.floor(d.length*0.95)]});}}requestAnimationFrame(f);}));
  check('8 frame time median under 20 ms on this machine (headless, no GPU)',ft.median<20,ft);
  check('9 no page errors during play',errs.length===0,errs);
  await b.close();
  require('fs').writeFileSync(out+'/report.json',JSON.stringify(results,null,1));
  process.exit(results.every(r=>r.ok)?0:1);
})().catch(e=>{console.error(e);process.exit(2);});
