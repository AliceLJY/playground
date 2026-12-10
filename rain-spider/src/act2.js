// Rain Spider, act two: seen from a second-floor balcony, the spider crawls along the opposite eave,
// drops on a silk thread and swings like a pendulum while it lowers itself to your eye level, then leaps.
// No DOM and no drawing; runs in Node for tests.
//
// Stage coordinates, all in units of the stage height: y = 0 is the eave line, y = 1 is your eye level;
// x = 0 is the middle of the screen and the stage reaches X to each side (X comes from the screen shape).
// A slipper takes `flight` seconds to arrive and does not home in, so a swinging target needs a lead.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SpiderAct2=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';

const CFG={
  hp:16,
  flight:0.3, cooldown:0.45, assist:1.35,
  wallSize:0.5,         // sprite height while it clings to the wall under the eave
  hangSize:0.75,        // sprite height while hanging; legs reach above the point where the thread is tied
  tie:0.176,            // the thread is tied this far down the hanging sprite (tip of the abdomen)
  hangBody:{c:0.27,rx:0.13,ry:0.26},   // body ellipse: centre this far below the tie, radii, all as fractions of sprite height
  wallBody:{rx:0.13,ry:0.26},
  descend:0.085, hitLift:0.07, rStart:0.1, rLunge:0.9,
  climbSpeed:0.7, crawlTime:1.3, hitsPerDrop:4,
  G:4.6, A0:0.18, Agrow:0.025, Ahit:0.07, Amax:0.65,
  lungeTime:0.8, biteAt:0.42, recoverTime:0.7,
  fallG:3.2, overAfter:1.7
};

function rng(seed){let s=(seed>>>0)||1;return function(){s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}

function create(seed,opts){
  const o=opts||{},rand=rng(seed==null?1:seed);
  const s={seed:seed==null?1:seed,rand,t:0,phase:'crawl',phaseT:0,over:false,
    X:o.X||0.6,hp:CFG.hp,lives:o.lives==null?3:o.lives,
    ax:0,crawlFrom:0,crawlTo:0,wx:0,
    r:CFG.rStart,A:0,pw:0,theta:0,dropHits:0,
    flash:0,cool:0,slippers:[],nextId:1,events:[],throws:0,hits:0,
    fallY:0,fallV:0,fallSpin:0,lungeFrom:null};
  s.crawlFrom=(rand()<0.5?-1:1)*s.X*0.8;s.wx=s.crawlFrom;
  s.crawlTo=pickAnchor(s);
  return s;
}
function setX(s,X){s.X=X;}

function pickAnchor(s){
  const lim=s.X*0.55;let a;
  for(let i=0;i<6;i++){a=(s.rand()*2-1)*lim;if(Math.abs(a-s.wx)>s.X*0.3)break;}
  return a;
}

// where the spider is: its sprite anchor (top of the hanging sprite, or centre of the wall sprite),
// the body ellipse centre and radii, and the tilt (radians, sprite rotates by -tilt)
function body(s){
  if(s.phase==='crawl'){
    // same sprite turned on its side, head toward where it is going, body just under the eave
    const h=CFG.wallSize,tilt=s.crawlTo>=s.crawlFrom?Math.PI/2:-Math.PI/2,c=h*CFG.hangBody.c,bx=s.wx,by=0.3;
    return {pose:'wall',x:bx-Math.sin(tilt)*c,y:by-Math.cos(tilt)*c,size:h,bx,by,rx:h*CFG.wallBody.rx,ry:h*CFG.wallBody.ry,tilt};
  }
  const h=CFG.hangSize,ex=s.ax+s.r*Math.sin(s.theta),ey=s.r*Math.cos(s.theta);
  const c=h*CFG.hangBody.c;
  return {pose:'hang',x:ex,y:ey+s.fallY,size:h,bx:ex+Math.sin(s.theta)*c,by:ey+Math.cos(s.theta)*c+s.fallY,rx:h*CFG.hangBody.rx,ry:h*CFG.hangBody.ry,tilt:s.theta};
}

function bodyDistance(s,x,y){
  const b=body(s);let dx=x-b.bx,dy=y-b.by;
  const c=Math.cos(b.tilt),sn=Math.sin(b.tilt);const lx=dx*c-dy*sn,ly=dx*sn+dy*c;   // into the spider's own frame
  return Math.hypot(lx/b.rx,ly/b.ry);
}

function hittable(s){return s.phase==='crawl'||s.phase==='drop'||s.phase==='climb'||s.phase==='lunge';}

function throwAt(s,x,y){
  if(s.over||s.cool>0)return null;
  s.cool=CFG.cooldown;s.throws++;
  const sl={id:s.nextId++,t:0,dur:CFG.flight,tx:x,ty:y,done:false,hit:false};
  s.slippers.push(sl);s.events.push({type:'throw',id:sl.id});
  return sl;
}

function startDrop(s){s.phase='drop';s.phaseT=0;s.ax=s.wx;s.r=CFG.rStart;s.A=CFG.A0;s.pw=s.rand()*6.283;s.dropHits=0;s.events.push({type:'drop'});}
function startClimb(s){s.phase='climb';s.phaseT=0;s.events.push({type:'climb'});}
function startCrawl(s){s.phase='crawl';s.phaseT=0;s.crawlFrom=s.ax;s.wx=s.ax;s.crawlTo=pickAnchor(s);s.events.push({type:'crawl'});}

function hit(s,sl){
  sl.hit=true;s.hits++;s.hp=Math.max(0,s.hp-1);s.flash=1;
  const b=body(s);s.events.push({type:'hit',x:b.bx,y:b.by,hp:s.hp});
  if(s.hp===0){s.phase='won';s.phaseT=0;s.fallV=0;s.fallY=0;s.fallSpin=(s.rand()<0.5?-1:1)*3;s.events.push({type:'snap'});s.events.push({type:'won'});return;}
  if(s.phase==='drop'){s.r=Math.max(CFG.rStart,s.r-CFG.hitLift);s.A=Math.min(CFG.Amax,s.A+CFG.Ahit);s.dropHits++;if(s.dropHits>=CFG.hitsPerDrop)startClimb(s);}
}

function resolve(s,sl){
  sl.done=true;
  if(hittable(s)&&bodyDistance(s,sl.tx,sl.ty)<=CFG.assist){hit(s,sl);return;}
  s.events.push({type:'miss',x:sl.tx,y:sl.ty});
}

function swing(s,dt){
  const w=Math.sqrt(CFG.G/Math.max(s.r,0.25));s.pw+=w*dt;
  // keep the whole swing on screen
  // the body hangs below the end of the thread, so the swing is limited by the thread plus that drop
  const room=Math.max(0.05,s.X*0.85-Math.abs(s.ax)),reach=s.r+CFG.hangSize*CFG.hangBody.c;
  const cap=Math.min(CFG.Amax,Math.asin(Math.min(1,room/Math.max(reach,0.05))));
  s.A=Math.min(s.A,cap);s.theta=s.A*Math.sin(s.pw);
}

function step(s,dt){
  if(dt<=0)return s;
  s.t+=dt;s.phaseT+=dt;s.cool=Math.max(0,s.cool-dt);s.flash=Math.max(0,s.flash-dt*3.2);
  if(s.phase==='crawl'){
    const k=Math.min(1,s.phaseT/CFG.crawlTime),e=k*k*(3-2*k);
    s.wx=s.crawlFrom+(s.crawlTo-s.crawlFrom)*e;
    if(k>=1){s.ax=s.wx;startDrop(s);}
  }else if(s.phase==='drop'){
    s.r+=CFG.descend*dt;s.A=Math.min(CFG.Amax,s.A+CFG.Agrow*dt);swing(s,dt);
    if(s.r>=CFG.rLunge){s.phase='lunge';s.phaseT=0;s.lungeFrom=body(s);s.events.push({type:'lunge'});}
  }else if(s.phase==='climb'){
    s.r-=CFG.climbSpeed*dt;s.A*=Math.exp(-dt*1.5);swing(s,dt);
    if(s.r<=CFG.rStart){s.r=CFG.rStart;startCrawl(s);}
  }else if(s.phase==='lunge'){
    if(s.phaseT>=CFG.biteAt&&!s.bit){s.bit=true;s.lives--;s.events.push({type:'bite',lives:s.lives});}
    if(s.phaseT>=CFG.lungeTime){
      s.bit=false;
      if(s.lives<=0){s.phase='lost';s.phaseT=0;s.events.push({type:'lost'});}
      else{s.phase='recover';s.phaseT=0;s.r=0.55;s.A=0.1;}
    }
  }else if(s.phase==='recover'){
    s.r=Math.max(CFG.rStart,s.r-dt*0.65);swing(s,dt);
    if(s.phaseT>=CFG.recoverTime&&s.r<=CFG.rStart+0.001)startCrawl(s);
    else if(s.phaseT>=CFG.recoverTime*2){s.r=CFG.rStart;startCrawl(s);}
  }else if(s.phase==='won'){
    s.fallV+=CFG.fallG*dt;s.fallY+=s.fallV*dt;s.theta+=s.fallSpin*dt;
    if(s.phaseT>=CFG.overAfter)s.over=true;
  }else if(s.phase==='lost'){
    if(s.phaseT>=CFG.overAfter*0.6)s.over=true;
  }
  for(const sl of s.slippers){if(sl.done)continue;sl.t+=dt;if(sl.t>=sl.dur)resolve(s,sl);}
  s.slippers=s.slippers.filter(sl=>!sl.done);
  return s;
}

function drainEvents(s){const e=s.events;s.events=[];return e;}
function snapshot(s){return {act:2,t:+s.t.toFixed(3),phase:s.phase,over:s.over,hp:s.hp,lives:s.lives,r:+s.r.toFixed(3),theta:+s.theta.toFixed(3),
  ax:+s.ax.toFixed(3),throws:s.throws,hits:s.hits,flying:s.slippers.length};}

return {CFG,create,setX,body,bodyDistance,throwAt,step,drainEvents,snapshot,hittable,rng};
});
