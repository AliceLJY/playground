// 收萤 rules: lantern rings, fireflies, sparks, taps, combo and the five levels. No DOM, no drawing; runs in Node for tests.
// Units are CSS pixels of the play field the page hands in. Every number here is in SPEC.md and awaits human playtesting.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.ShouyingCore=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';
const ROUND=60;
// sp firefly speed, si spawn gap, ring ring size, drift ring drift px/s, wob zigzag, es sparks start (s), em max spark share,
// g gold share, burn seconds lost on a spark, miss seconds lost on an empty tap, base points per catch
const LEVELS=[
  {n:'初夜',d:'萤火慢，灯圈不动，红火星 10 秒后才出现。',sp:1,si:1,ring:1,drift:0,wob:1,es:10,em:.3,g:.045,burn:3,miss:0,base:100},
  {n:'晚风',d:'萤火快一些、来得更密，火星 5 秒就出现。',sp:1.25,si:.88,ring:1,drift:0,wob:1.15,es:5,em:.34,g:.04,burn:3,miss:0,base:125},
  {n:'游灯',d:'灯圈变小，还会慢慢飘；火星一开局就有，烫一下扣 4 秒。',sp:1.4,si:.82,ring:.88,drift:20,wob:1.3,es:0,em:.38,g:.035,burn:4,miss:0,base:150},
  {n:'骤雨',d:'萤火又快又绕，灯圈更小、飘得更快，金萤更少。',sp:1.6,si:.76,ring:.8,drift:32,wob:1.55,es:0,em:.42,g:.028,burn:4,miss:0,base:175},
  {n:'雷夜',d:'最快最密，圈最小；火星扣 5 秒，点空圈也扣 1 秒。',sp:1.8,si:.7,ring:.74,drift:42,wob:1.75,es:0,em:.46,g:.022,burn:5,miss:1,base:200}
];
const CFG={catchR:1.05,perfectR:.42,tapR:1.35,maxFlies:16,ringMin:38,ringMax:58,ringK:.118,idle:11,goldTime:3,step:1/120};
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
function rng(seed){let a=seed>>>0;return function(){a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
const multiplier=combo=>Math.min(9,1+Math.floor(combo/2));
function points(level,perfect,mult){const b=LEVELS[level-1].base;return(perfect?Math.round(b*1.5/10)*10:b)*mult;}
const ringBase=(W,H)=>clamp(Math.min(W,H)*CFG.ringK,CFG.ringMin,CFG.ringMax);

function create(o){
  o=o||{};
  const lv=clamp((o.level|0)||1,1,LEVELS.length),C=LEVELS[lv-1],live=o.live!==false;
  let rand=rng(o.seed||1);
  const rnd=(a,b)=>a+rand()*(b-a);
  const s={level:lv,live,phase:'play',t:ROUND,el:0,score:0,combo:0,bestCombo:0,mult:1,caught:0,burns:0,misses:0,
    spawnT:.3,lan:[],flies:[],events:[],spawned:{f:0,e:0,g:0},windows:[],entered:0,left:0,W:390,H:664,top:90,bot:590,R:46,R0:46,id:1};
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function freeSpot(self){
    let best=null,bestD=-1;const R=s.R;
    for(let i=0;i<60;i++){
      const p={x:rnd(R+12,s.W-R-12),y:rnd(s.top+R+6,s.bot-R-6)};
      let d=1e9;
      for(const l of s.lan){if(l===self||l.st==='out')continue;d=Math.min(d,dist(l,p));}
      if(self)d=Math.min(d,dist(self,p)*1.4);
      if(d>R*2.7)return p;
      if(d>bestD){bestD=d;best=p;}
    }
    return best;
  }
  function setDrift(l){const a=rnd(0,6.283),v=live?C.drift*rnd(.7,1.3):0;l.vx=Math.cos(a)*v;l.vy=Math.sin(a)*v;}
  function newLantern(){const l={id:s.id++,x:0,y:0,a:0,st:'in',age:0,lit:0,ember:0,hot:0,pulse:0,vx:0,vy:0};const p=freeSpot(null);l.x=p.x;l.y=p.y;setDrift(l);return l;}
  // drifting rings bounce off each other, so two never overlap and a tap always has one obvious target
  function keepApart(){
    const min=s.R*2.15,on=s.lan.filter(l=>l.st!=='out'),x0=s.R+8,x1=s.W-s.R-8,y0=s.top+s.R,y1=s.bot-s.R;
    for(let pass=0;pass<3;pass++)for(let i=0;i<on.length;i++)for(let j=0;j<i;j++){
      const a=on[i],b=on[j],d=dist(a,b);if(d>=min)continue;
      const nx=d?(a.x-b.x)/d:1,ny=d?(a.y-b.y)/d:0,push=(min-d)/2,rel=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
      a.x=clamp(a.x+nx*push,x0,x1);a.y=clamp(a.y+ny*push,y0,y1);b.x=clamp(b.x-nx*push,x0,x1);b.y=clamp(b.y-ny*push,y0,y1);
      if(rel<0){a.vx-=rel*nx;a.vy-=rel*ny;b.vx+=rel*nx;b.vy+=rel*ny;}
    }
  }
  const count=()=>(s.bot-s.top)>560?5:4;
  function fit(){
    while(s.lan.length<count())s.lan.push(newLantern());
    while(s.lan.length>count())s.lan.pop();
    for(const l of s.lan){if(l.y<s.top+s.R||l.y>s.bot-s.R||l.x<s.R||l.x>s.W-s.R){const p=freeSpot(l);l.x=p.x;l.y=p.y;}}
  }
  function layout(d){s.W=d.W;s.H=d.H;s.top=d.top;s.bot=d.bot;s.R0=ringBase(d.W,d.H);s.R=s.R0*C.ring;fit();}
  function spawn(){
    if(s.flies.length>CFG.maxFlies)return;
    const ok=s.lan.filter(l=>l.st!=='out');if(!ok.length)return;
    const L=ok[Math.floor(rand()*ok.length)],el=live?s.el:0;
    let kind='f';
    if(live){
      const pe=el<C.es?0:Math.min(C.em,.1+(el-C.es)*.005),r=rand();
      if(r<pe)kind='e';else if(el>6&&r>1-C.g)kind='g';
    }
    const side=rand();let x,y;
    if(side<.38){x=-20;y=rnd(s.top,s.bot);}else if(side<.76){x=s.W+20;y=rnd(s.top,s.bot);}else if(side<.92){x=rnd(0,s.W);y=s.top-10;}else{x=rnd(0,s.W);y=s.bot+30;}
    const ang=Math.atan2(L.y-y,L.x-x)+rnd(-.1,.1),sc=clamp(Math.min(s.W,s.H)/390,.85,1.3);
    let sp=rnd(70,115)*sc*(1+Math.min(el,60)/60*.55)*(live?C.sp:1);
    if(kind==='g')sp*=1.35;if(kind==='e')sp*=.9;
    s.spawned[kind]++;
    s.flies.push({id:s.id++,x,y,vx:Math.cos(ang)*sp,vy:Math.sin(ang)*sp,ph:rnd(0,6.28),wob:rnd(14,30)*(live?C.wob:1),kind,tr:[],age:0,rot:0,inT:0,was:false,born:s.el});
  }
  function remove(f,why){
    const i=s.flies.indexOf(f);if(i<0)return;s.flies.splice(i,1);
    if(f.kind==='f'&&why==='left'){s.left++;if(f.was)s.entered++;if(f.was)s.windows.push(f.inT);}
  }
  function inside(l){return s.flies.filter(f=>dist(f,l)<s.R*CFG.catchR);}
  // a tap at (x,y): picks the nearest ring within reach; the result is also pushed to events for the page's effects and sound
  function tap(x,y){
    if(!live||s.phase!=='play')return{type:'idle'};
    let L=null,ld=1e9;
    for(const l of s.lan){if(l.st==='out'||l.a<.5)continue;const d=Math.hypot(l.x-x,l.y-y);if(d<s.R*CFG.tapR&&d<ld){ld=d;L=l;}}
    if(!L){const e={type:'none',x,y};s.events.push(e);return e;}
    const ins=inside(L),embers=ins.filter(f=>f.kind==='e');
    if(embers.length){
      s.t=Math.max(0,s.t-C.burn);s.combo=0;s.mult=1;s.burns++;L.hot=1;
      for(const f of ins){if(f.kind!=='e'){const a=Math.atan2(f.y-L.y,f.x-L.x);f.vx=Math.cos(a)*260;f.vy=Math.sin(a)*260;}}
      const e={type:'burn',x:L.x,y:L.y,sec:C.burn,embers:embers.map(f=>({x:f.x,y:f.y}))};
      for(const f of embers)remove(f,'burn');
      s.events.push(e);return e;
    }
    if(!ins.length){
      s.combo=0;s.mult=1;s.misses++;if(C.miss)s.t=Math.max(0,s.t-C.miss);
      const e={type:'miss',x:L.x,y:L.y,sec:C.miss};s.events.push(e);return e;
    }
    let gain=0,perfect=false,gold=false,multUp=false;const got=[];
    for(const f of ins){
      const pf=dist(f,L)<s.R*CFG.perfectR;
      s.combo++;s.bestCombo=Math.max(s.bestCombo,s.combo);
      const m=multiplier(s.combo);if(m>s.mult)multUp=true;s.mult=m;
      let p=points(lv,pf,m);
      if(f.kind==='g'){p*=2;s.t=Math.min(ROUND,s.t+CFG.goldTime);gold=true;}
      gain+=p;perfect=perfect||pf;s.caught++;got.push({x:f.x,y:f.y,kind:f.kind,perfect:pf});
      remove(f,'caught');
    }
    s.score+=gain;L.st='out';L.pulse=1;
    const e={type:'catch',x:L.x,y:L.y,gain,perfect,gold,multUp,combo:s.combo,mult:s.mult,flies:got};
    s.events.push(e);return e;
  }
  function step(dt){
    if(live&&s.phase==='play'){
      s.t-=dt;s.el+=dt;
      if(s.t<=0){s.t=0;s.phase='over';s.events.push({type:'over'});}
    }
    const el=live?s.el:0;
    if(s.phase==='play'){
      s.spawnT-=dt;
      if(s.spawnT<=0){spawn();s.spawnT=live?Math.max(.32,1.05-el*.012)*C.si*rnd(.75,1.25):rnd(.9,1.6);}
    }
    for(const l of s.lan){
      l.age+=dt;l.pulse=Math.max(0,l.pulse-dt*2.5);l.hot=Math.max(0,l.hot-dt*2);
      if(l.st==='in'){l.a=Math.min(1,l.a+dt*3);if(l.a>=1)l.st='on';}
      else if(l.st==='out'){l.a-=dt*4;if(l.a<=0){const p=freeSpot(l);l.x=p.x;l.y=p.y;l.a=0;l.age=0;l.st='in';setDrift(l);}}
      if(l.st!=='out'&&(l.vx||l.vy)){
        l.x+=l.vx*dt;l.y+=l.vy*dt;
        const x0=s.R+8,x1=s.W-s.R-8,y0=s.top+s.R,y1=s.bot-s.R;
        if(l.x<x0){l.x=x0;l.vx=Math.abs(l.vx);}if(l.x>x1){l.x=x1;l.vx=-Math.abs(l.vx);}
        if(l.y<y0){l.y=y0;l.vy=Math.abs(l.vy);}if(l.y>y1){l.y=y1;l.vy=-Math.abs(l.vy);}
      }
      l.lit=0;l.ember=0;
      if(l.st==='on'&&l.age>CFG.idle&&!s.flies.some(f=>dist(f,l)<s.R*1.6))l.st='out';
    }
    if(C.drift&&live)keepApart();
    for(let i=s.flies.length-1;i>=0;i--){
      const f=s.flies[i];f.age+=dt;f.ph+=dt*3.2;f.rot+=dt*4;
      const sp=Math.hypot(f.vx,f.vy)||1,nx=-f.vy/sp,ny=f.vx/sp,w=Math.sin(f.ph)*f.wob;
      f.x+=(f.vx+nx*w)*dt;f.y+=(f.vy+ny*w)*dt;
      f.tr.push(f.x,f.y);if(f.tr.length>16)f.tr.splice(0,2);
      let inAny=false;
      for(const l of s.lan){if(l.st!=='out'&&dist(f,l)<s.R*CFG.catchR){inAny=true;if(f.kind==='e')l.ember=1;else l.lit=1;}}
      if(inAny){f.inT+=dt;f.was=true;}
      if(f.age>1&&(f.x<-60||f.x>s.W+60||f.y<-60||f.y>s.H+60))remove(f,'left');
    }
  }
  layout(o.dims||{W:390,H:664,top:90,bot:590});
  for(const l of s.lan){l.a=o.shown?1:0;if(o.shown)l.st='on';}
  return{state:s,C,step,tap,layout,setSeed(n){rand=rng(n);}};
}

// autopilots for tests and fixed views: 'precise' waits for a firefly near the centre, 'human' commits after a reaction delay
// with aim error and sometimes misses a spark, 'reckless' taps any ring every 0.15 s
function pilot(kind,seed){
  const r=rng((seed||1)*7919+13);
  const gauss=()=>{let u=0,v=0;while(!u)u=r();while(!v)v=r();return Math.sqrt(-2*Math.log(u))*Math.cos(6.283*v);};
  let next=0,pend=null;
  return g=>{
    const s=g.state;if(s.phase!=='play')return;
    if(pend){if(s.el>=pend.at){g.tap(pend.x,pend.y);pend=null;next=s.el+(kind==='human'?Math.max(.12,.2+.06*gauss()):.08);}return;}
    if(s.el<next)return;
    const live=s.lan.filter(l=>l.st!=='out'&&l.a>=.5);
    if(kind==='reckless'){const L=live[Math.floor(r()*live.length)];if(L)g.tap(L.x,L.y);next=s.el+.15;return;}
    const rt=kind==='human'?Math.max(.14,.24+.06*gauss()):.04,want=kind==='human'?.7:.3,err=kind==='human'?s.R*.2:0;
    for(const l of live){
      let ok=false,ember=false;
      for(const f of s.flies){
        const px=f.x+f.vx*rt,py=f.y+f.vy*rt,d=Math.hypot(px-l.x,py-l.y);
        if(d<s.R*CFG.catchR*1.1&&f.kind==='e')ember=true;
        else if(d<s.R*want)ok=true;
      }
      const sees=kind==='precise'?ember:(ember&&r()<.85);
      if(ok&&!sees){pend={at:s.el+rt,x:l.x+err*gauss(),y:l.y+err*gauss()};return;}
    }
  };
}
function run(seed,kind,level,dims,watch){
  const g=create({seed,level,dims,shown:true}),pl=kind?pilot(kind,seed):null;let n=0;
  while(g.state.phase!=='over'&&n++<120*90){if(pl)pl(g);g.step(CFG.step);if(watch)watch(g.state);g.state.events.length=0;}
  return g.state;
}
return{ROUND,LEVELS,CFG,create,pilot,run,rng,multiplier,points,ringBase};
});
