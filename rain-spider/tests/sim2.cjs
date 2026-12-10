// Autopilots for act two (node tests/sim2.cjs prints a table).
// naive: taps where the body is now; lead: taps where it will be when the slipper lands (from its last-frame velocity);
// human / sloppy: lead with aim error, reaction delay and a slower tapping rate.
const A=require('../src/act2.js');
const {gauss}=require('./sim.cjs');

function play(seed,level,opts){
  const o=opts||{},s=A.create(seed,{X:o.X||0.62,lives:o.lives==null?3:o.lives}),aim=A.rng(seed*104729+7),dt=1/60;
  const p={idle:null,naive:{rate:0,err:0.15,lag:0,lead:0},lead:{rate:0,err:0.15,lag:0,lead:1},
    human:{rate:0.55,err:0.7,lag:0.22,lead:0.75},sloppy:{rate:0.75,err:1.15,lag:0.32,lead:0.4}}[level];
  const hist=[];let next=0;
  const log={bites:0,hits:0,misses:0,drops:0};
  while(s.t<(o.maxT||200)&&!s.over){
    const b=A.body(s);hist.push({t:s.t,bx:b.bx,by:b.by,rx:b.rx,ry:b.ry});while(hist.length>2&&hist[0].t<s.t-(p?p.lag:0)-1/30)hist.shift();
    if(p&&s.t>=next&&s.cool<=0&&A.hittable(s)&&s.phase!=='lunge'){
      const cur=hist[Math.max(0,hist.length-1-Math.round((p.lag||0)*60))]||hist[0],prev=hist[Math.max(0,hist.indexOf(cur)-2)]||cur;
      const vx=(cur.bx-prev.bx)/Math.max(1/60,cur.t-prev.t),vy=(cur.by-prev.by)/Math.max(1/60,cur.t-prev.t);
      const ahead=A.CFG.flight+(p.lag||0);
      A.throwAt(s,cur.bx+vx*ahead*p.lead+gauss(aim)*p.err*cur.rx,cur.by+vy*ahead*p.lead+gauss(aim)*p.err*cur.ry);
      next=s.t+p.rate*(0.7+0.6*aim());
    }
    A.step(s,dt);
    for(const e of A.drainEvents(s)){if(e.type==='bite')log.bites++;else if(e.type==='hit')log.hits++;else if(e.type==='miss')log.misses++;else if(e.type==='drop')log.drops++;}
  }
  return {seed,level,won:s.phase==='won',lost:s.phase==='lost',t:+s.t.toFixed(1),throws:s.throws,...log,state:s};
}
module.exports={play};

if(require.main===module){
  for(const level of ['idle','naive','lead','human','sloppy']){
    const rs=[];for(let seed=1;seed<=40;seed++)rs.push(play(seed,level));
    const won=rs.filter(r=>r.won);const avg=(a,k)=>a.length?(a.reduce((x,r)=>x+r[k],0)/a.length).toFixed(1):'-';
    console.log(level.padEnd(7),'won',String(won.length).padStart(2),'t(won)',avg(won,'t'),'t(all)',avg(rs,'t'),'bites',avg(rs,'bites'),
      'acc',(rs.reduce((x,r)=>x+r.hits,0)/Math.max(1,rs.reduce((x,r)=>x+r.throws,0))).toFixed(2),'drops',avg(rs,'drops'));
  }
}
