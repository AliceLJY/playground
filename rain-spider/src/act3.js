// Rain Spider, act three: the rooftop. Laundry hangs on the poles, lit from behind by the city glow, and the spider hides
// behind one piece. Tap the piece it is behind and a slipper goes through the cloth into it; six finds and it is done.
// Each round has a clock: find it before it runs out or it bursts out and costs a life. A wrong piece wastes the throw
// and pushes the clock on, and it is startled into another piece, so tapping at random does not narrow it down. What gives it away gets harder: first its shadow shows through the cloth (legs and all),
// then the other pieces cast shadows too (a hanger, a pot, a bucket) and only its shadow has legs, and last there is no
// shadow at all: its piece hangs still while the wind moves the others, and a few leg tips show under the hem.
// No DOM and no drawing; runs in Node for tests.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SpiderAct3=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';

const CFG={
  finds:6,
  cloths:[4,4,5,5,5,5],            // how many pieces hang in each round
  tell:['shadow','shadow','legs','legs','still','still'],
  window:[5.6,5.2,5.2,4.8,4.8,4.4], // seconds to find it before it bursts out
  missCost:1.5,                    // seconds a wrong piece takes off the clock
  cooldown:0.45, flight:0.3,
  move:0.9,                        // seconds between a find and the next round (the light flickers while it moves)
  lungeTime:0.8, biteAt:0.42, overAfter:1.6,
  decoys:['hanger','pot','bucket','broom']
};

function rng(seed){let s=(seed>>>0)||1;return function(){s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}

function create(seed,opts){
  const o=opts||{},rand=rng(seed==null?1:seed);
  const s={seed:seed==null?1:seed,rand,t:0,phase:'move',phaseT:CFG.move*0.6,over:false,
    round:0,finds:0,lives:o.lives==null?3:o.lives,maxCloths:o.maxCloths||9,
    n:CFG.cloths[0],at:-1,prev:-1,shadows:[],still:-1,clock:0,
    cool:0,slippers:[],nextId:1,events:[],throws:0,hits:0,misses:0,bites:0,timeouts:0,wrongs:[]};
  return s;
}

// a new hiding place: never the piece it just left
function hide(s,keepClock){
  const r=Math.min(s.round,CFG.finds-1);
  s.n=Math.min(CFG.cloths[r],s.maxCloths);
  let at;do{at=Math.floor(s.rand()*s.n);}while(at===s.prev&&s.n>1);
  s.at=at;s.prev=at;s.wrongs=[];
  const tell=CFG.tell[r];
  // what shows through each piece: 'spider', a decoy shape, or nothing
  s.shadows=Array.from({length:s.n},()=>null);
  if(tell==='shadow')s.shadows[at]='spider';
  else if(tell==='legs'){
    s.shadows[at]='spider';
    const others=[...Array(s.n).keys()].filter(i=>i!==at);
    const k=Math.min(others.length,2+Math.floor(s.rand()*2));
    for(let j=0;j<k;j++){const i=others.splice(Math.floor(s.rand()*others.length),1)[0];s.shadows[i]=CFG.decoys[Math.floor(s.rand()*CFG.decoys.length)];}
  }
  s.still=tell==='still'?at:-1;
  if(!keepClock)s.clock=CFG.window[r];
  s.phase='hide';s.phaseT=0;
  s.events.push({type:'hide',round:s.round,n:s.n,tell,moved:!!keepClock});
}

function tell(s){return CFG.tell[Math.min(s.round,CFG.finds-1)];}

// throw at piece i; the slipper lands after `flight` seconds
function throwAt(s,i){
  if(s.over||s.cool>0||s.phase!=='hide'||i<0||i>=s.n)return null;
  s.cool=CFG.cooldown;s.throws++;
  const sl={id:s.nextId++,i,t:0,dur:CFG.flight,done:false};
  s.slippers.push(sl);s.events.push({type:'throw',id:sl.id,i});
  return sl;
}

function resolve(s,sl){
  sl.done=true;
  if(s.phase!=='hide'){s.events.push({type:'late',i:sl.i});return;}
  if(sl.i===s.at){
    s.hits++;s.finds++;s.events.push({type:'hit',i:sl.i,finds:s.finds});
    if(s.finds>=CFG.finds){s.phase='won';s.phaseT=0;s.events.push({type:'won'});return;}
    s.round++;s.phase='move';s.phaseT=0;s.events.push({type:'move'});
  }else{
    s.misses++;s.clock=Math.max(0,s.clock-CFG.missCost);s.events.push({type:'miss',i:sl.i});
    // startled: it shifts to another piece behind the line, the clock keeps running
    if(s.clock>0)hide(s,true);
  }
}

function step(s,dt){
  if(dt<=0||s.over)return s;
  s.t+=dt;s.phaseT+=dt;s.cool=Math.max(0,s.cool-dt);
  if(s.phase==='move'){if(s.phaseT>=CFG.move)hide(s);}
  else if(s.phase==='hide'){
    s.clock-=dt;
    if(s.clock<=0){s.timeouts++;s.phase='lunge';s.phaseT=0;s.events.push({type:'lunge',i:s.at});}
  }else if(s.phase==='lunge'){
    if(s.phaseT>=CFG.biteAt&&!s.bit){s.bit=true;s.lives--;s.bites++;s.events.push({type:'bite',lives:s.lives});}
    if(s.phaseT>=CFG.lungeTime){s.bit=false;
      if(s.lives<=0){s.phase='lost';s.phaseT=0;s.events.push({type:'lost'});}
      else{s.phase='move';s.phaseT=0;s.events.push({type:'move'});}}
  }else if(s.phase==='won'||s.phase==='lost'){
    if(s.phaseT>=CFG.overAfter)s.over=true;
  }
  for(const sl of s.slippers){if(sl.done)continue;sl.t+=dt;if(sl.t>=sl.dur)resolve(s,sl);}
  s.slippers=s.slippers.filter(sl=>!sl.done);
  return s;
}

function drainEvents(s){const e=s.events;s.events=[];return e;}
function snapshot(s){return {act:3,t:+s.t.toFixed(3),phase:s.phase,over:s.over,round:s.round,finds:s.finds,lives:s.lives,n:s.n,at:s.at,
  tell:tell(s),clock:+s.clock.toFixed(2),throws:s.throws,hits:s.hits,misses:s.misses,bites:s.bites,flying:s.slippers.length};}

return {CFG,create,throwAt,step,tell,drainEvents,snapshot,rng};
});
