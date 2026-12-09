// Autopilots for the rules: shared by the tests and by tuning runs (node tests/sim.cjs prints a table).
const C=require('../src/core.js');
const VIEW={cx:540,hy:962,f:1300,camH:C.CFG.camH,w:1080,h:1920};
const ORIGIN={x:640,y:1960};

function gauss(rand){let u=0,v=0;while(u===0)u=rand();while(v===0)v=rand();return Math.sqrt(-2*Math.log(u))*Math.cos(6.283*v);}

// level: 'idle' never throws; 'precise' taps the body centre as fast as the arm allows;
// 'human' taps about twice a second with aim error and a reaction delay; 'sloppy' is a worse human.
function play(seed,level,maxT){
  const s=C.create(seed,VIEW),aim=C.rng(seed*7919+13),dt=1/60;
  const p={idle:null,precise:{rate:0,err:0,lag:0},human:{rate:0.5,err:0.75,lag:0.25},sloppy:{rate:0.7,err:1.25,lag:0.35}}[level];
  let next=0,seen=[];
  const log={bites:0,hits:0,dodges:0,misses:0,steps:0,lunges:0};
  while(s.t<(maxT||240)&&!s.over){
    if(p){
      // the human sees where the spider was `lag` seconds ago
      seen.push({t:s.t,b:C.spiderScreen(s)});while(seen.length>1&&seen[0].t<s.t-p.lag)seen.shift();
      if(s.t>=next&&s.cool<=0&&(s.phase==='play'||s.phase==='lunge')){
        const b=seen[0].b;
        C.throwAt(s,b.bx+gauss(aim)*p.err*b.rx,b.by+gauss(aim)*p.err*b.ry,ORIGIN.x,ORIGIN.y);
        next=s.t+p.rate*(0.7+0.6*aim());
      }
    }
    C.step(s,dt);
    for(const e of C.drainEvents(s)){if(e.type==='bite')log.bites++;else if(e.type==='hit')log.hits++;else if(e.type==='dodge')log.dodges++;else if(e.type==='miss')log.misses++;else if(e.type==='step')log.steps++;else if(e.type==='lunge')log.lunges++;}
  }
  return {seed,level,won:s.phase==='won',lost:s.phase==='lost',t:+s.t.toFixed(1),throws:s.throws,...log,state:s};
}

module.exports={VIEW,ORIGIN,play,gauss};

if(require.main===module){
  for(const level of ['idle','precise','human','sloppy']){
    const runs=[];for(let seed=1;seed<=40;seed++)runs.push(play(seed,level));
    const won=runs.filter(r=>r.won),lost=runs.filter(r=>r.lost);
    const avg=(a,k)=>a.length?(a.reduce((x,r)=>x+r[k],0)/a.length).toFixed(1):'-';
    console.log(level.padEnd(8),'won',String(won.length).padStart(2),'lost',String(lost.length).padStart(2),
      'avg t(won)',avg(won,'t'),'avg t(lost)',avg(lost,'t'),'bites',avg(runs,'bites'),'acc',
      (runs.reduce((x,r)=>x+r.hits,0)/Math.max(1,runs.reduce((x,r)=>x+r.throws,0))).toFixed(2),'dodges',avg(runs,'dodges'));
  }
}
