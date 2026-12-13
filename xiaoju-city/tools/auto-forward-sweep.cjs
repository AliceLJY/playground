// NODE_PATH="$(npm root -g)" node tools/auto-forward-sweep.cjs <source-or-built-url> [core.js=src/core.js]
// Reads the real map's colliders from the page, then rides 400 one-minute rounds in Node with nothing pressed (auto-forward on,
// navigation off): 40 starts on each road, 5 headings each. Fails when the bike falls, reaches the river or stands still more than
// the version of 2026-12-13 allows. Pass another core.js (e.g. from `git show <rev>:./src/core.js`) to compare. Takes a few minutes.
const {chromium}=require('playwright'),path=require('node:path');
const [base,core='src/core.js']=process.argv.slice(2);if(!base)throw Error('URL required');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']}),page=await browser.newPage();
 await page.goto(base);await page.waitForFunction(()=>window.__ride?.ready,null,{polling:100});const obs=await page.evaluate(()=>__ride.obstacles);await browser.close();
 const C=require(path.resolve(core)),r={colliders:obs.length,rounds:0,falls:0,river:0,standstills:0,worstStill:0,cardsOpened:0,km:0};
 for(const road of C.ROADS)for(let i=0;i<40;i++)for(const turn of [0,.5,-.5,1.57,Math.PI]){
  const p=C.at(road,(road.end||road.length||C.END)*i/40),heading=C.wrap(p.heading+turn);
  if(C.isWater(p.x,p.z)||C.sweep(p.x,p.z,p.x,p.z,heading,obs,C.groundY(p.x,p.z)))continue;
  const s=C.create();C.start(s);Object.assign(s,{x:p.x,z:p.z,y:C.groundY(p.x,p.z),heading,encountered:true,assist:false,cruising:true,speed:0});
  r.rounds++;let still=0,worst=0;
  for(let k=0;k<3600;k++){
   const before=s.collisions;C.step(s,{},1/60,obs);
   if(s.collisions>before){if(s.crash.water){r.river++;break;}r.falls++;}
   if(s.phase!=='ride'&&s.phase!=='crash'){r.cardsOpened++;break;}
   if(s.phase==='ride'&&s.speed<.3)worst=Math.max(worst,still+=1/60);else if(s.phase==='ride'&&s.speed>1.5)still=0;
  }
  if(worst>3.5)r.standstills++;r.worstStill=Math.max(r.worstStill,+worst.toFixed(1));r.km+=s.distance/1000;
 }
 r.km=+r.km.toFixed(1);console.log(JSON.stringify(r));
 const checks=[['the sample is real',r.rounds>=300&&r.colliders>=300],['at most 10 falls',r.falls<=10],['never rides into the river',r.river===0],['never stands still over 3.5 s',r.standstills===0],['covers at least 140 km',r.km>=140]];
 for(const [n,ok] of checks)console.log(`${ok?'PASS':'FAIL'} ${n}`);process.exit(checks.every(c=>c[1])?0:1);
})().catch(e=>{console.error(e);process.exit(1);});
