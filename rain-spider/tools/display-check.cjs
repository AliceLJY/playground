// Display checks for the text strips (the rule card, "you missed ..." and the rooftop lines): how the lines break,
// that the words fit the device, and that the strip keeps off the way-forward arrow and its label.
// Part of browser-check.cjs; on its own: NODE_PATH="$(npm root -g)" node tools/display-check.cjs <base-url>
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
async function run(b,base,check){
  const open=async(opts,q)=>{const v=await b.newPage(Object.assign({deviceScaleFactor:1},opts));await v.goto(base+q);await v.waitForFunction(()=>window.__PLAYTEST__&&window.__PLAYTEST__.ready,null,{polling:100,timeout:30000});await v.waitForTimeout(150);return v;};
  // put a line on the corridor strip and read back where it was drawn and how it broke
  const show=async(v,text)=>{await v.evaluate(t=>__rainSpider.showLine(t),text);await v.waitForFunction(t=>{const s=__rainSpider.strip();return s&&s.lines.join('')===t;},text,{polling:30,timeout:3000});return v.evaluate(()=>__rainSpider.strip());};

  // 22: no line starts with a comma or a full stop, none ends with an opening bracket, and the last line is not a stub
  {const bad=[];let n=0;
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
  {const rows=[];
    for(const [o,want,not] of [[DESK,'鼠标','手指'],[PHONE,'手指','鼠标'],[FOLD,'手指','鼠标']]){
      const v=await open(o,'?view=c-first'),said=await v.evaluate(()=>__rainSpider.screenText())||'';
      rows.push({vp:tag(o),ok:said.includes(want)&&!said.includes(not),said});await v.close();}
    check('23 the opening rule card speaks of the mouse (not a finger) on a computer, and of a finger (not the mouse) on a phone and a foldable',rows.every(r=>r.ok),rows.filter(r=>!r.ok).length?rows.filter(r=>!r.ok):rows.map(r=>r.vp));}
}
module.exports={run,badBreak};
if(require.main===module){
  const {chromium}=require('playwright');
  const base=(process.argv[2]||'http://127.0.0.1:8765/rain-spider/').replace(/\/?$/,'/');
  const results=[];const check=(name,ok,info)=>{results.push(!!ok);console.log((ok?'PASS ':'FAIL ')+name+(info!=null?'  '+JSON.stringify(info):''));};
  (async()=>{const b=await chromium.launch();await run(b,base,check);await b.close();process.exit(results.every(Boolean)?0:1);})().catch(e=>{console.error(e);process.exit(2);});
}
