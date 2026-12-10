// Rain Spider, act three: the rooftop. Laundry hangs on the poles, lit from behind by the city glow, and the spider hides
// behind one piece. Tap the piece it is behind and a slipper goes through the cloth into it; six finds and it is done.
// Each round has a clock: find it before it runs out or it bursts out and costs a life. A wrong piece wastes the throw
// and pushes the clock on, and it is startled into another piece, so tapping at random does not narrow it down.
// Its shadow is never the only leggy thing up there: a spider plant, a sock rack with its pegs, a broken umbrella all cast
// shadows that look like legs. The wind moves each piece and what is behind it together; the one tell that holds is that
// its legs move by themselves now and then (a twitch). It gets harder: first one or two leggy shadows beside it and it
// twitches often, then every piece has one, then it pulls its legs in so its shape blends in and it twitches less.
// No DOM and no drawing; runs in Node for tests.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SpiderAct3=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';

const CFG={
  finds:6,
  cloths:[4,4,5,5,5,5],            // how many pieces hang in each round
  tell:['few','all','all','curled','curled','curled'],
  window:[5.0,4.8,4.6,4.4,4.3,4.2], // seconds to find it before it bursts out
  // seconds between two twitches of its legs, by stage; the first comes 0.3 s plus up to the short gap after it hides.
  // Even the slowest schedule twitches twice with 0.6 s left to react and throw (a test holds this).
  twitchGap:{few:[0.9,1.5],all:[1.1,1.8],curled:[1.2,1.9]},
  twitchDur:0.35,                  // a leg lifts and goes back down
  missCost:1.5,                    // seconds a wrong piece takes off the clock
  cooldown:0.45, flight:0.3,
  move:0.9,                        // seconds between a find and the next round (the light flickers while it moves)
  lungeTime:0.8, biteAt:0.42, overAfter:1.6,
  decoys:['plant','rack','brolly']  // leggy things on a Guangzhou rooftop: 吊兰, 八爪晾袜架, 破伞骨
};

function rng(seed){let s=(seed>>>0)||1;return function(){s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}

function create(seed,opts){
  const o=opts||{},rand=rng(seed==null?1:seed);
  const s={seed:seed==null?1:seed,rand,t:0,phase:'move',phaseT:CFG.move*0.6,over:false,
    round:0,finds:0,lives:o.lives==null?3:o.lives,maxCloths:o.maxCloths||9,
    n:CFG.cloths[0],at:-1,prev:-1,shadows:[],clock:0,nextTwitch:0,twitch:null,twitches:0,
    cool:0,slippers:[],nextId:1,events:[],throws:0,hits:0,misses:0,bites:0,timeouts:0,wrongs:[]};
  return s;
}

// a new hiding place: never the piece it just left. A fresh round sets out new shadows; a move after a wrong tap only
// swaps it with whatever was behind the piece it goes to, so the other shadows stay where they were.
function hide(s,moved){
  const r=Math.min(s.round,CFG.finds-1),tell=CFG.tell[r],from=s.at;
  if(!moved)s.n=Math.min(CFG.cloths[r],s.maxCloths);
  let at;do{at=Math.floor(s.rand()*s.n);}while(at===s.prev&&s.n>1);
  s.at=at;s.prev=at;
  if(moved&&from>=0){const was=s.shadows[at];s.shadows[from]=was&&was!=='spider'?was:null;s.shadows[at]='spider';}
  else{
    // what shows through each piece: 'spider', a leggy decoy, or nothing
    s.shadows=Array.from({length:s.n},()=>null);s.shadows[at]='spider';
    const others=[...Array(s.n).keys()].filter(i=>i!==at);
    const k=tell==='few'?Math.min(others.length,1+Math.floor(s.rand()*2)):others.length;
    for(let j=0;j<k;j++){const i=others.splice(Math.floor(s.rand()*others.length),1)[0];s.shadows[i]=CFG.decoys[Math.floor(s.rand()*CFG.decoys.length)];}
    s.twitches=0;s.clock=CFG.window[r];
  }
  const g=CFG.twitchGap[tell];s.nextTwitch=s.t+0.3+s.rand()*g[0];s.twitch=null;
  s.phase='hide';s.phaseT=0;
  s.events.push({type:'hide',round:s.round,n:s.n,tell,moved:!!moved});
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
    // its legs move by themselves now and then: the only tell that holds
    if(s.t>=s.nextTwitch){const g=CFG.twitchGap[tell(s)];s.twitch={t:s.t,leg:Math.floor(s.rand()*8)};s.twitches++;
      s.nextTwitch=s.t+g[0]+s.rand()*(g[1]-g[0]);s.events.push({type:'twitch',i:s.at,leg:s.twitch.leg});}
    if(s.twitch&&s.t-s.twitch.t>=CFG.twitchDur)s.twitch=null;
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
  tell:tell(s),clock:+s.clock.toFixed(2),twitches:s.twitches,throws:s.throws,hits:s.hits,misses:s.misses,bites:s.bites,flying:s.slippers.length};}

return {CFG,create,throwAt,step,tell,drainEvents,snapshot,rng};
});
