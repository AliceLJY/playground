// Autopilots for act three (node tests/sim3.cjs prints a table). A player watches the laundry; how long it takes them to
// see which piece it is behind depends on what gives it away (tau, seconds, an exponential draw per hiding). Until they
// see it they can guess: `guessAt` is how much clock must be left before they give up looking and tap one at random
// (Infinity = guess straight away, 0 = never guess). These perception times are an assumption, not a measurement.
const K=require('../src/act3.js');
const LEVELS={
  idle:    null,
  perfect: {tau:{shadow:0.01,legs:0.01,still:0.01},react:0.25,guessAt:0},
  person:  {tau:{shadow:0.5,legs:1.6,still:2.6},react:0.3,guessAt:1.2},
  hasty:   {tau:{shadow:0.5,legs:1.6,still:2.6},react:0.3,guessAt:Infinity},
  stubborn:{tau:{shadow:0.5,legs:1.6,still:2.6},react:0.3,guessAt:0},
  shaky:   {tau:{shadow:0.9,legs:2.6,still:4.2},react:0.4,guessAt:1.2},
  spam:    {tau:{shadow:1e9,legs:1e9,still:1e9},react:0.0,guessAt:Infinity}
};
function play(seed,level,maxT){
  const s=K.create(seed),r=K.rng(seed*31+7),p=LEVELS[level],dt=1/60;
  let seeAt=null,lastHide=-1,lastAt=-1,nextGuess=0;
  while(!s.over&&s.t<(maxT||200)){
    if(p&&s.phase==='hide'){
      // a new hiding place (a new round, or it moved after a wrong tap): start looking again
      if(s.at!==lastAt||lastHide!==s.round){lastAt=s.at;lastHide=s.round;const tau=p.tau[K.tell(s)];seeAt=s.t+p.react-Math.log(1-r()*0.999999)*tau;nextGuess=s.t+p.react;}
      if(s.cool<=0&&!s.slippers.length){
        if(s.t>=seeAt)K.throwAt(s,s.at);
        else if(s.clock<=p.guessAt&&s.t>=nextGuess){K.throwAt(s,Math.floor(r()*s.n));nextGuess=s.t+p.react;}
      }
    }
    K.step(s,dt);K.drainEvents(s);
  }
  return {seed,level,won:s.phase==='won',lost:s.phase==='lost',t:+s.t.toFixed(1),bites:s.bites,misses:s.misses,finds:s.finds,throws:s.throws,state:s};
}
module.exports={play,LEVELS};
if(require.main===module){
  for(const lv of Object.keys(LEVELS)){const runs=[];for(let seed=1;seed<=200;seed++)runs.push(play(seed,lv));
    const won=runs.filter(x=>x.won),avg=(a,k)=>a.length?(a.reduce((x,y)=>x+y[k],0)/a.length).toFixed(1):'-';
    console.log(lv.padEnd(9),'won',String(won.length).padStart(3),'/200  t(won)',avg(won,'t'),' bites',avg(runs,'bites'),' misses',avg(runs,'misses'));}
}
