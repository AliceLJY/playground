#!/usr/bin/env node
// Bot players for 碎碎平安 · 闯关版. Plays the real rules in src/core.js and reports how long each level takes.
// Two bots (AGENTS.md 2): "precise" (fast, leads moving targets) and "sloppy" (slow, noisy aim, lets go early).
// Usage: node tools/autoplay.cjs [--seeds 20] [--json out.json] [--powers none|preset]
'use strict';
const C=require('../src/core.js');

const BOTS={
  // think = time to pick and reach a new target; mash = time between taps on the same target (a big thing or a pile)
  precise:{think:[0.22,0.04],mash:[0.14,0.02],aim:4,lead:1,early:0,lazy:0,weak:0.8},
  sloppy: {think:[0.48,0.14],mash:[0.21,0.05],aim:11,lead:0.3,early:0.45,lazy:0.3,weak:0.4},
};

function gauss(r){let u=0,v=0;while(!u)u=r();while(!v)v=r();return Math.sqrt(-2*Math.log(u))*Math.cos(6.283185*v);}

function liveItems(st){return st.items.filter(it=>st.t>=(it.appearAt||0));}

function plan(st,bot,r){
  const S=st.S,K=C.KINDS,items=liveItems(st);
  if(!items.length)return null;
  const need=C.phaseNeed(st);
  const boss=st.boss&&st.items.includes(st.boss)?st.boss:null;
  if(boss){
    if(need&&need.need==='locks'){const l=items.find(i=>i.part);if(l)return{type:'tap',t:items.length,target:l,x:l.x,y:l.y,dur:0.1};}
    if(need&&need.need==='swipe')return{type:'swipe',path:[[boss.x-boss.r,boss.y+10],[boss.x+boss.r,boss.y-10]],dur:0.3};
    if(need&&need.need==='hold')return{type:'hold',x:boss.x,y:boss.y,c:1,dur:S.chargeMs/1000+0.32};
    if(boss.weak&&r()<bot.weak)return{type:'tap',x:boss.weak.x,y:boss.weak.y,dur:0.1,weak:true};
    return{type:'tap',target:boss,x:boss.x+(r()-0.5)*boss.r*0.5,y:boss.y+(r()-0.5)*boss.r*0.5,dur:0.1};
  }
  const val=(it,d)=>K[it.kind].armor?0:Math.min(d,it.hp)/it.max+(d>=it.hp?0.6:0);
  let best=null,bv=-1;
  const tapT=0.1;
  for(const it of items){const v=val(it,S.tapDmg)/tapT;if(v>bv){bv=v;best={type:'tap',target:it,x:it.x,y:it.y,dur:tapT};}}
  if(bot.lazy&&bv>0&&r()<bot.lazy)return best;
  // swipes through pairs
  const swT=0.3;
  for(let i=0;i<items.length&&i<16;i++)for(let j=i+1;j<items.length&&j<16;j++){
    const a=items[i],b=items[j],dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1,ux=dx/l,uy=dy/l;
    const path=[[a.x-ux*30,a.y-uy*30],[b.x+ux*30,b.y+uy*30]];
    let n=0,v=0;const hit=[];
    for(const it of items){const d=segDist(it.x,it.y,path[0][0],path[0][1],path[1][0],path[1][1]);if(d<it.r+S.swipeW/2){n++;hit.push(it);}}
    const mult=n>=3?2:1;for(const it of hit)v+=val(it,S.swipeDmg*mult);
    v/=swT;if(v>bv){bv=v;best={type:'swipe',path,dur:swT};}
  }
  // full holds on each thing
  const hT=S.chargeMs/1000+0.32;
  for(const c of items){let v=0;for(const it of items){if(Math.hypot(it.x-c.x,it.y-c.y)<S.blastR+it.r)v+=Math.min(S.blastDmg,it.hp)/it.max+(S.blastDmg>=it.hp?0.6:0);}
    v/=hT;if(v>bv){bv=v;best={type:'hold',x:c.x,y:c.y,c:1,dur:hT};}}
  if(best.type==='tap'&&best.target)best.target=best.target;
  return best;
}
function segDist(px,py,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;let t=l?((px-ax)*dx+(py-ay)*dy)/l:0;t=Math.max(0,Math.min(1,t));return Math.hypot(px-ax-t*dx,py-ay-t*dy);}

function playLevel(n,botName,seed,pw,limit=240){
  const bot=BOTS[botName],r=C.rng(seed*7919+n),st=C.newLevel(n,{seed:seed*31+n,pw});
  const step=0.02;let learnedAt=null,last=null;
  while(!st.done&&st.t<limit){
    const a=plan(st,bot,r);
    if(!a){C.tick(st,step);continue;}
    const same=a.type==='tap'&&a.target&&a.target.id===last&&!a.target.vy;
    const T=same?bot.mash:bot.think;
    const think=Math.max(0.08,T[0]+gauss(r)*T[1]);
    last=a.type==='tap'&&a.target?a.target.id:null;
    for(let t=0;t<think;t+=step)C.tick(st,step);
    if(a.target&&!st.items.includes(a.target)&&a.target!==st.boss)continue;
    // lead moving targets by the action time
    if(a.type==='tap'&&a.target&&a.target.vy){a.x+=a.target.vx*a.dur*bot.lead;a.y+=a.target.vy*(a.dur+0.05)*bot.lead;}
    const jx=gauss(r)*bot.aim,jy=gauss(r)*bot.aim;
    for(let t=0;t<a.dur;t+=step)C.tick(st,step);
    if(a.type==='tap')C.tap(st,a.x+jx,a.y+jy);
    else if(a.type==='swipe')C.swipe(st,a.path.map(p=>[p[0]+jx,p[1]+jy]),{x:1200,y:0});
    else{let c=a.c;if(bot.early&&r()<bot.early)c=0.5+r()*0.4;C.hold(st,a.x+jx,a.y+jy,c);}
    for(const e of C.drain(st))if(e.type==='learned'&&learnedAt==null)learnedAt=st.t;
  }
  return{t:st.t,done:st.done,stats:st.stats,learnedAt};
}

function pct(a,p){const s=a.slice().sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*(s.length-1)+0.5))];}

function runAll({seeds=20,powers='preset'}={}){
  const out=[];
  for(const L of C.LEVELS){
    const pw=powers==='none'?{}:C.presetPowers(L.id).pw;
    const row={id:L.id,title:L.title};
    for(const b of Object.keys(BOTS)){
      const ts=[],undone=[];for(let s=1;s<=seeds;s++){const res=playLevel(L.id,b,s,pw);ts.push(res.t);if(!res.done)undone.push(s);}
      row[b]={p10:+pct(ts,0.1).toFixed(1),med:+pct(ts,0.5).toFixed(1),p90:+pct(ts,0.9).toFixed(1),undone:undone.length};
    }
    out.push(row);
  }
  return out;
}

if(require.main===module){
  const args=process.argv.slice(2),get=(k,d)=>{const i=args.indexOf(k);return i>=0?args[i+1]:d;};
  const seeds=+get('--seeds',20),powers=get('--powers','preset');
  const res=runAll({seeds,powers});
  console.log(`powers=${powers} seeds=${seeds}  (seconds: p10 / median / p90)`);
  for(const r of res)console.log(String(r.id).padStart(2),r.title.padEnd(16,'　'),'precise',`${r.precise.p10}/${r.precise.med}/${r.precise.p90}`.padEnd(16),'sloppy',`${r.sloppy.p10}/${r.sloppy.med}/${r.sloppy.p90}`,r.precise.undone+r.sloppy.undone?' UNDONE':'');
  const j=get('--json');if(j)require('fs').writeFileSync(j,JSON.stringify(res,null,1));
}
module.exports={BOTS,playLevel,runAll,plan};
