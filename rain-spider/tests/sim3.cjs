// Autopilots for act three (node tests/sim3.cjs prints a table). A player watches the laundry. There are two ways to
// spot which piece it is behind: catch a twitch of its legs (each twitch is noticed with probability `notice` for the
// stage), or make out its shape among the leggy decoys (`shape`: chance per second, low once every piece has a leggy
// shadow and it pulls its legs in). Before either, a player may mistake a decoy for it (`fa`: chance per second, a
// throw at a wrong piece: the 看走眼 of this act). `guessAt` is how much clock must be left before they give up looking
// and tap one at random (Infinity = guess straight away, 0 = never guess). These perception numbers are an assumption,
// not a measurement; her own play on a phone is what settles the difficulty.
const K=require('../src/act3.js');
const P=(notice,shape,react,guessAt,fa)=>({notice,shape,react,guessAt,fa});
const LEVELS={
  idle:    null,
  perfect: P({few:1,all:1,curled:1},{few:40,all:40,curled:40},0.25,0,0),
  // looking at the right piece when it twitches is near certain, catching it out of the corner of the eye maybe a third
  // of the time; spread over four or five pieces that comes to about these
  person:  P({few:0.7,all:0.5,curled:0.35},{few:0.35,all:0.1,curled:0.03},0.3,1.2,0.04),
  hasty:   P({few:0.7,all:0.5,curled:0.35},{few:0.35,all:0.1,curled:0.03},0.3,Infinity,0.04),
  stubborn:P({few:0.7,all:0.5,curled:0.35},{few:0.35,all:0.1,curled:0.03},0.3,0,0.04),
  shaky:   P({few:0.55,all:0.38,curled:0.26},{few:0.25,all:0.07,curled:0.02},0.4,1.2,0.06),
  spam:    P({few:0,all:0,curled:0},{few:0,all:0,curled:0},0.0,Infinity,0)
};
function play(seed,level,maxT,lives){
  const s=K.create(seed,{lives:lives==null?3:lives}),r=K.rng(seed*31+7),p=LEVELS[level],dt=1/60;
  let seeAt=Infinity,lastRound=-1,lastAt=-1,nextGuess=0;
  const wrong=()=>{const o=[...Array(s.n).keys()].filter(i=>i!==s.at);return o[Math.floor(r()*o.length)];};
  while(!s.over&&s.t<(maxT||200)){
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
    K.step(s,dt);
    for(const e of K.drainEvents(s))if(p&&e.type==='twitch'&&r()<p.notice[K.tell(s)])seeAt=Math.min(seeAt,s.t+p.react);
  }
  return {seed,level,won:s.phase==='won',lost:s.phase==='lost',t:+s.t.toFixed(1),bites:s.bites,misses:s.misses,finds:s.finds,throws:s.throws,state:s};
}
module.exports={play,LEVELS};
if(require.main===module){
  for(const lv of Object.keys(LEVELS)){const runs=[];for(let seed=1;seed<=200;seed++)runs.push(play(seed,lv));
    const won=runs.filter(x=>x.won),avg=(a,k)=>a.length?(a.reduce((x,y)=>x+y[k],0)/a.length).toFixed(1):'-';
    const by=n=>{let w=0;for(let seed=1;seed<=200;seed++)w+=play(seed,lv,200,n).won;return w;};
    console.log(lv.padEnd(9),'won',String(won.length).padStart(3),'/200  t(won)',avg(won,'t'),' bites',avg(runs,'bites'),' misses',avg(runs,'misses'),'  with 2/4 lives',by(2),'/',by(4));}
}
