// Autopilots for act three (node tests/sim3.cjs prints a table).
// Eyes, behind the laundry: two ways to spot which piece it is behind: catch a twitch of its legs (each twitch is
// noticed with probability `notice` for the stage), or make out its shape among the leggy decoys (`shape`: chance per
// second). Before either, a player may mistake a decoy for it (`fa`: chance per second, a throw at a wrong piece).
// `guessAt` is how much clock must be left before they give up looking and tap one at random (Infinity = guess straight
// away, 0 = never guess).
// Hands, in the dash: when it pops up somewhere on the roof, the swat lands after a reaction time drawn around `rt`
// seconds (log-normal, spread `sd`), and misses the spot with probability `aim` (then they try again 0.2 s later).
// All of these are assumptions, not measurements. She called the twitch version easy twice (12-10), so the chances of
// noticing a twitch were raised from 0.7 / 0.5 / 0.35 to the values below; the hand numbers follow the usual half a
// second or so it takes to see something pop up on a phone and put a finger on it.
const K=require('../src/act3.js');
const E=(notice,shape,react,guessAt,fa)=>({notice,shape,react,guessAt,fa});
const H=(rt,sd,aim)=>({rt,sd,aim});
const EYE={
  sharp:E({few:1,all:1,curled:1},{few:40,all:40,curled:40},0.25,0,0),
  person:E({few:0.9,all:0.75,curled:0.6},{few:0.6,all:0.25,curled:0.08},0.3,1.2,0.04),
  shaky:E({few:0.75,all:0.55,curled:0.42},{few:0.4,all:0.15,curled:0.04},0.4,1.2,0.06)
};
const HAND={fast:H(0.25,0.05,0),person:H(0.55,0.22,0.08),shaky:H(0.66,0.25,0.12),slow:H(0.95,0.2,0.05)};
const LEVELS={
  idle:    null,
  perfect: {eye:EYE.sharp,hand:HAND.fast},
  person:  {eye:EYE.person,hand:HAND.person},
  hasty:   {eye:Object.assign({},EYE.person,{guessAt:Infinity}),hand:HAND.person},
  stubborn:{eye:Object.assign({},EYE.person,{guessAt:0}),hand:HAND.person},
  shaky:   {eye:EYE.shaky,hand:HAND.shaky},
  slowhand:{eye:EYE.sharp,hand:HAND.slow},      // sees it at once, swats slowly: what "you have to be quick" is about
  spam:    {eye:E({few:0,all:0,curled:0},{few:0,all:0,curled:0},0,Infinity,0),hand:null}
};
function play(seed,level,maxT,lives){
  const s=K.create(seed,{lives:lives==null?3:lives}),r=K.rng(seed*31+7),L=LEVELS[level],dt=1/60;
  const p=L&&L.eye,h=L&&L.hand;
  let seeAt=Infinity,lastRound=-1,lastAt=-1,nextGuess=0,swatAt=Infinity,swatSpot=-1,nextSpam=0;
  const wrong=()=>{const o=[...Array(s.n).keys()].filter(i=>i!==s.at);return o[Math.floor(r()*o.length)];};
  const rtDraw=()=>{const u=Math.max(1e-6,r()),v=r(),z=Math.sqrt(-2*Math.log(u))*Math.cos(6.2832*v);return Math.max(0.18,h.rt*Math.exp(h.sd*z));};
  while(!s.over&&s.t<(maxT||300)){
    if(p&&s.phase==='hide'){
      // a new hiding place (a new round, or it moved after a wrong tap): start looking again
      if(s.at!==lastAt||lastRound!==s.round){lastAt=s.at;lastRound=s.round;nextGuess=s.t+p.react;
        const rate=p.shape[K.tell(s)];seeAt=rate>0?s.t+p.react-Math.log(1-r()*0.999999)/rate:Infinity;}
      if(s.cool<=0&&!s.slippers.length){
        if(s.t>=seeAt)K.throwAt(s,s.at);
        else if(p.fa>0&&r()<p.fa*dt)K.throwAt(s,wrong());
        else if(s.clock<=p.guessAt&&s.t>=nextGuess){K.throwAt(s,Math.floor(r()*s.n));nextGuess=s.t+p.react;}
      }
    }
    if(L&&s.phase==='dash'){
      if(!h){if(s.t>=nextSpam){nextSpam=s.t+0.2;const sh=K.showing(s);K.swat(s,sh>=0&&r()<0.04?sh:-1);}}
      else if(s.t>=swatAt&&s.cool<=0){
        // the swat lands where it was seen; if it has gone by then, it is a swat at nothing
        const aimed=r()>=h.aim;const res=K.swat(s,aimed?swatSpot:-1);
        swatAt=Infinity;if(res===false&&!aimed&&K.showing(s)===swatSpot)swatAt=s.t+0.2;
      }
    }
    K.step(s,dt);
    for(const e of K.drainEvents(s)){
      if(p&&e.type==='twitch'&&r()<p.notice[K.tell(s)])seeAt=Math.min(seeAt,s.t+p.react);
      if(h&&e.type==='pop'){swatSpot=e.spot;swatAt=s.t+rtDraw();}
    }
  }
  return {seed,level,won:s.phase==='won',lost:s.phase==='lost',t:+s.t.toFixed(1),bites:s.bites,misses:s.misses,finds:s.finds,throws:s.throws,
    swings:s.swings,swatHits:s.swatHits,escapes:s.escapes,state:s};
}
module.exports={play,LEVELS};
if(require.main===module){
  for(const lv of Object.keys(LEVELS)){const runs=[];for(let seed=1;seed<=200;seed++)runs.push(play(seed,lv));
    const won=runs.filter(x=>x.won),avg=(a,k)=>a.length?(a.reduce((x,y)=>x+y[k],0)/a.length).toFixed(1):'-';
    const by=n=>{let w=0;for(let seed=1;seed<=200;seed++)w+=play(seed,lv,300,n).won;return w;};
    console.log(lv.padEnd(9),'won',String(won.length).padStart(3),'/200  t(won)',avg(won,'t'),' bites',avg(runs,'bites'),' misses',avg(runs,'misses'),' escapes',avg(runs,'escapes'),'  with 2/4 lives',by(2),'/',by(4));}
}
