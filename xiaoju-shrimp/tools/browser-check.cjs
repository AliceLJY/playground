// Browser acceptance for spec 7 and 8.7–8.8: every fixed view reports the state it was asked for, no page errors,
// cells at least 40 CSS px on phones, and a real tap moves the cat. Read every screenshot afterwards.
// Usage: NODE_PATH="$(npm root -g)" node tools/browser-check.cjs <out-dir> [page-url]
const {chromium}=require('playwright'),path=require('path'),fs=require('fs');
const OUT=process.argv[2]||'/tmp/sneak-shots',BASE=(process.argv[3]||'http://127.0.0.1:8811/xiaoju-shrimp/').replace(/\/?$/,'/');fs.mkdirSync(OUT,{recursive:true});
(async()=>{
  const b=await chromium.launch();const out=[];
  for(const [vw,vh,tag] of [[390,664,'phone'],[320,568,'small'],[1280,800,'desk']]){
    for(const v of ['start','hiss','table','exit','clear',null,'L2:start','L2:heard','L2:hug','L2:exit','L2:clear','L2:','L3:start','L3:warn','L3:stop','L3:exit','L3:clear','L3:']){
      const p=await b.newPage({viewport:{width:vw,height:vh},deviceScaleFactor:1});const errs=[];
      p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
      const lvn=v&&/^L\d:/.test(v)?+v[1]:1,lv2=lvn>1,vv=lv2?v.slice(3)||null:v;
      await p.goto(BASE+'?'+(lv2?'level='+lvn+'&':'')+(vv?'view='+vv:''));
      await p.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100});
      await p.waitForTimeout(300);
      const snap=await p.evaluate(()=>window.__PLAYTEST__.snapshot());
      // a fixed view other than the result card must not have a card over it (2026-11-06: a stale win card from an earlier seed covered ?view=heard)
      const cardUp=await p.evaluate(()=>!document.getElementById('card').hidden);
      if(vv&&vv!=='clear'&&cardUp){console.error('FAIL card left over the view',v);process.exitCode=1;}
      const f=path.join(OUT,`${tag}-${(v||'entry').replace(':','-')||'entry'}.png`);await p.screenshot({path:f});
      out.push({tag,v,ok:vv?snap.view===vv&&snap.level===lvn:true,cell:snap.cell,phase:snap.phase,under:snap.under,errs});
      await p.close();
    }
  }
  // playtest 3: picking a level on the start card starts it straight away, and the floor legend is on screen
  {const p=await b.newPage({viewport:{width:390,height:664}});
   await p.goto(BASE);await p.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100});
   await p.click('#cardbox [data-lv="1"]');await p.waitForTimeout(400);
   const r=await p.evaluate(()=>({card:!document.getElementById('card').hidden,s:window.__PLAYTEST__.snapshot(),legend:document.getElementById('legend').textContent}));
   if(r.card||r.s.level!==2||r.s.paused||r.s.tick<1){console.error('FAIL playtest 3: choosing level 2 did not start it at once',JSON.stringify(r));process.exitCode=1;}
   if(!/地毯/.test(r.legend)||!/听得见/.test(r.legend)){console.error('FAIL playtest 3: level 2 legend missing',r.legend);process.exitCode=1;}
   await p.screenshot({path:path.join(OUT,'phone-L2-picked.png')});await p.close();}
  // each level's opening line is still on screen 2.5 s in while the cat has not moved (it used to be replaced within a second)
  for(const [lv,want] of [[0,/出口/],[1,/玩具响/],[2,/先去叼虾/]]){
    const p=await b.newPage({viewport:{width:390,height:664}});
    await p.goto(BASE);await p.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100});
    await p.click(`#cardbox [data-lv="${lv}"]`);await p.waitForTimeout(2500);
    const m=await p.evaluate(()=>{const e=document.getElementById('msg'),r=e.getBoundingClientRect();return{text:e.textContent,on:r.top>=0&&r.bottom<=innerHeight};});
    await p.screenshot({path:path.join(OUT,`phone-L${lv+1}-opening-2_5s.png`)});
    if(!want.test(m.text)||!m.on){console.error(`FAIL opening line: level ${lv+1} at 2.5 s shows`,JSON.stringify(m));process.exitCode=1;}
    else console.log(`level ${lv+1} opening line still on screen at 2.5 s: ${m.text}`);
    await p.close();
  }
  // real input: tap a cell on the phone layout and see the cat move
  const p=await b.newPage({viewport:{width:390,height:664}});
  await p.goto(BASE);await p.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100});
  await p.click('#cardbox [data-lv="0"]');
  const box=await p.evaluate(()=>{const c=document.getElementById('board').getBoundingClientRect();const s=window.__PLAYTEST__.snapshot();return {x:c.left,y:c.top,w:c.width,h:c.height,cell:s.cell};});
  const ox=(box.w-box.cell*7)/2,oy=(box.h-box.cell*9)/2;
  const t0=Date.now();await p.mouse.click(box.x+ox+3.5*box.cell,box.y+oy+8.5*box.cell);
  await p.waitForFunction(()=>window.__PLAYTEST__.snapshot().catOcc!==56,null,{polling:10,timeout:3000});
  const lat=Date.now()-t0;
  const hint=await p.evaluate(()=>document.getElementById('msg').textContent);
  if(!/出口/.test(hint)){console.error('FAIL playtest 1: the hint line does not name the exit:',hint);process.exitCode=1;}
  await p.waitForTimeout(1500);const s2=await p.evaluate(()=>window.__PLAYTEST__.snapshot());
  await p.screenshot({path:path.join(OUT,'phone-tapped.png')});
  out.push({tap:'(3,8)',catAt:s2.cat,msUntilOccChanged:lat});
  console.log(JSON.stringify(out,null,0).replace(/},{/g,'},\n{'));
  const bad=out.filter(o=>o.v!==undefined&&(!o.ok||o.errs.length||(o.tag!=='desk'&&o.cell<40)));
  if(bad.length||out[out.length-1].catAt===56){console.error('FAIL',JSON.stringify(bad));process.exitCode=1;}else console.log('browser check OK');
  await b.close();
})();
