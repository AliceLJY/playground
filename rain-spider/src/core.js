// Rain Spider rules: the spider's walk, wander, skitter and lunge, slipper flight and hits, win and loss.
// No DOM and no drawing; runs in Node for tests. Screen geometry comes in through a view
// { cx, hy, f, camH }: road centre at the horizon, horizon y, focal length in pixels, camera height in metres.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SpiderCore=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';

const CFG={
  Ws:9.0,          // spider leg span, metres
  aspect:2.27,     // sprite width / height
  camH:1.4,        // camera height, metres
  dStart:36, dLunge:9.5, dLungeTo:5.2, dKnock:22,
  speed0:2.25, speedGain:0.06, speedMax:3.9,   // metres per second
  hp:20, lives:3,
  push:1.95, stun:0.35,
  flight:0.38, cooldown:0.45,
  body:{cy:0.61, rx:0.088, ry:0.30},           // body ellipse: centre height and radii as fractions of the sprite
  assist:1.45,                                  // a tap this many radii from the body still counts
  wander:1.9, wanderHz:0.16, xMax:3.6, screenSpan:0.28,   // sideways: metres, and at most this fraction of the screen width off centre
  skitterEvery:[2.4,5.0], skitterDist:3.3, skitterTime:0.28,
  lungeTime:0.8, biteAt:0.42, recoverTime:0.7,
  retreatSpeed:7, overAfter:1.6
};

function rng(seed){let s=(seed>>>0)||1;return function(){s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}

function create(seed,view){
  const rand=rng(seed==null?1:seed);
  return {
    seed:seed==null?1:seed, rand, t:0, phase:'play', over:false,
    d:CFG.dStart, x:0, xBase:0, skit:null, nextSkitter:2+rand()*2,
    wanderPhase:rand()*6.283,
    hp:CFG.hp, lives:CFG.lives, speed:CFG.speed0, stun:0, recoil:0,
    walk:0, steps:0, flash:0, phaseT:0, lungeFrom:0, recoverFrom:0,
    cool:0, slippers:[], nextId:1, events:[],
    throws:0, hits:0, dodged:0,
    view:view||{cx:540,hy:962,f:1300,camH:CFG.camH}
  };
}

function setView(s,view){s.view=Object.assign({camH:CFG.camH},view);}

// world point (x metres sideways, y metres up, d metres away) -> screen
function project(view,x,y,d){return {x:view.cx+view.f*x/d,y:view.hy+view.f*(view.camH-y)/d};}

// where the spider is on screen right now: feet, sprite size, body ellipse
function spiderScreen(s){
  const v=s.view,w=v.f*CFG.Ws/s.d,h=w/CFG.aspect,feet=project(v,s.x,0,s.d);
  return {cx:feet.x,feetY:feet.y,w,h,bx:feet.x,by:feet.y-h*CFG.body.cy,rx:w*CFG.body.rx,ry:h*CFG.body.ry};
}

function bodyDistance(s,sx,sy){const b=spiderScreen(s);const dx=(sx-b.bx)/b.rx,dy=(sy-b.by)/b.ry;return Math.sqrt(dx*dx+dy*dy);}

// how far sideways the body may go at the current distance, so it stays on a narrow phone screen
function xLimit(s){const v=s.view;return v.w?Math.min(CFG.xMax,CFG.screenSpan*v.w*s.d/v.f):CFG.xMax;}

function groundDistance(view,sy){return sy>view.hy+0.5?view.f*view.camH/(sy-view.hy):Infinity;}

// throw from screen point (ox, oy) toward (tx, ty); returns the slipper or null while the arm is cooling down
function throwAt(s,tx,ty,ox,oy){
  if(s.over||s.cool>0)return null;
  s.cool=CFG.cooldown;s.throws++;
  const near=bodyDistance(s,tx,ty)<=CFG.assist&&(s.phase==='play'||s.phase==='lunge');
  let ax=0,ay=0;
  if(near){const b=spiderScreen(s);ax=(tx-b.bx)/b.rx;ay=(ty-b.by)/b.ry;const m=Math.hypot(ax,ay);if(m>0.6){ax*=0.6/m;ay*=0.6/m;}}
  const sl={id:s.nextId++,t:0,dur:CFG.flight,ox:ox==null?s.view.cx:ox,oy:oy==null?s.view.hy*2:oy,tx,ty,
    locked:near,ax,ay,skitAtThrow:s.skit?s.skit.n:0,done:false,hit:false,depth:near?s.d:Math.min(groundDistance(s.view,ty),60)};
  s.slippers.push(sl);
  s.events.push({type:'throw',id:sl.id,locked:near});
  return sl;
}

// current aim point of a slipper in flight (homes onto the body while locked)
function slipperTarget(s,sl){
  if(!sl.locked)return {x:sl.tx,y:sl.ty};
  const b=spiderScreen(s);return {x:b.bx+sl.ax*b.rx,y:b.by+sl.ay*b.ry};
}

function hit(s,sl){
  sl.hit=true;s.hits++;s.hp=Math.max(0,s.hp-1);s.flash=1;
  const b=spiderScreen(s);
  s.events.push({type:'hit',x:b.bx+sl.ax*b.rx,y:b.by+sl.ay*b.ry,d:s.d,hp:s.hp});
  if(s.phase==='play'){s.recoil=CFG.push/0.3;s.stun=CFG.stun;s.speed=Math.min(CFG.speedMax,s.speed+CFG.speedGain);
    if(s.rand()<0.35)s.nextSkitter=Math.min(s.nextSkitter,0.25);}
  if(s.hp===0&&s.phase!=='won'&&s.phase!=='lost'){s.phase='won';s.phaseT=0;s.events.push({type:'won'});}
}

function resolve(s,sl){
  sl.done=true;
  const dodged=sl.locked&&s.skit&&s.skit.n!==sl.skitAtThrow;
  if(sl.locked&&!dodged&&(s.phase==='play'||s.phase==='lunge'||s.phase==='recover')){hit(s,sl);return;}
  if(dodged)s.dodged++;
  const end=slipperTarget(s,sl),dg=groundDistance(s.view,end.y);
  s.events.push({type:dodged?'dodge':'miss',x:end.x,y:end.y,d:dg});
}

function startSkitter(s){
  const span=CFG.skitterDist*(0.7+0.6*s.rand());
  let to=s.xBase+(s.rand()<0.5?-span:span);
  const lim=xLimit(s)*0.75;
  if(Math.abs(to)>lim)to=s.xBase-Math.sign(to)*span;
  to=Math.max(-lim,Math.min(lim,to));
  s.skit={from:s.xBase,to,t:0,n:(s.skit?s.skit.n:0)+1};
  s.nextSkitter=CFG.skitterEvery[0]+s.rand()*(CFG.skitterEvery[1]-CFG.skitterEvery[0]);
  s.events.push({type:'skitter'});
}

function step(s,dt){
  if(dt<=0)return s;
  s.t+=dt;s.cool=Math.max(0,s.cool-dt);s.flash=Math.max(0,s.flash-dt*3.2);s.phaseT+=dt;

  if(s.phase==='play'){
    s.recoil*=Math.exp(-dt*7);s.d+=s.recoil*dt;
    if(s.stun>0)s.stun-=dt;
    else{
      s.d-=s.speed*dt;
      const before=Math.floor(s.walk/Math.PI);
      s.walk+=dt*Math.PI*2*1.3*(s.speed/CFG.speed0);
      const after=Math.floor(s.walk/Math.PI);
      if(after>before){s.steps++;s.events.push({type:'step',d:s.d});}
    }
    s.d=Math.min(s.d,CFG.dStart+4);
    s.nextSkitter-=dt;if(s.nextSkitter<=0&&!s.skit)startSkitter(s);else if(s.nextSkitter<=0&&s.skit&&s.skit.t>=CFG.skitterTime)startSkitter(s);
    if(s.d<=CFG.dLunge){s.phase='lunge';s.phaseT=0;s.lungeFrom=s.d;s.events.push({type:'lunge'});}
  }else if(s.phase==='lunge'){
    const k=Math.min(1,s.phaseT/0.3),e=1-Math.pow(1-k,3);
    s.d=s.lungeFrom+(CFG.dLungeTo-s.lungeFrom)*e;
    if(s.phaseT>=CFG.biteAt&&!s.bit){s.bit=true;s.lives--;s.events.push({type:'bite',lives:s.lives});}
    if(s.phaseT>=CFG.lungeTime){
      s.bit=false;
      if(s.lives<=0){s.phase='lost';s.phaseT=0;s.events.push({type:'lost'});}
      else{s.phase='recover';s.phaseT=0;s.recoverFrom=s.d;}
    }
  }else if(s.phase==='recover'){
    const k=Math.min(1,s.phaseT/CFG.recoverTime),e=k*k*(3-2*k);
    s.d=s.recoverFrom+(CFG.dKnock-s.recoverFrom)*e;
    s.walk+=dt*Math.PI*2*3;
    if(k>=1){s.phase='play';s.phaseT=0;s.recoil=0;s.stun=0.4;}
  }else if(s.phase==='won'){
    s.d+=CFG.retreatSpeed*dt*Math.min(1,s.phaseT*2);s.walk+=dt*Math.PI*2*3.2;
    if(s.phaseT>=CFG.overAfter)s.over=true;
  }else if(s.phase==='lost'){
    if(s.phaseT>=CFG.overAfter*0.6)s.over=true;
  }

  // sideways: slow wander plus sudden skitters
  if(s.skit){s.skit.t+=dt;const k=Math.min(1,s.skit.t/CFG.skitterTime),e=k*k*(3-2*k);s.xBase=s.skit.from+(s.skit.to-s.skit.from)*e;}
  const calm=s.phase==='play'?1:0.3;
  const lim=xLimit(s);
  s.x=s.xBase+CFG.wander*calm*Math.sin(6.283*CFG.wanderHz*s.t+s.wanderPhase);
  if(s.phase==='lunge'||s.phase==='lost')s.x*=Math.exp(-dt*4);   // it comes straight at you
  s.x=Math.max(-lim,Math.min(lim,s.x));s.xBase=Math.max(-lim,Math.min(lim,s.xBase));

  for(const sl of s.slippers){if(sl.done)continue;sl.t+=dt;if(sl.t>=sl.dur)resolve(s,sl);}
  s.slippers=s.slippers.filter(sl=>!sl.done||sl.t<sl.dur+0.05);
  return s;
}

function drainEvents(s){const e=s.events;s.events=[];return e;}

function snapshot(s){
  return {t:+s.t.toFixed(3),phase:s.phase,over:s.over,d:+s.d.toFixed(3),x:+s.x.toFixed(3),hp:s.hp,lives:s.lives,
    throws:s.throws,hits:s.hits,dodged:s.dodged,speed:+s.speed.toFixed(3),flying:s.slippers.filter(x=>!x.done).length};
}

return {CFG,create,setView,project,spiderScreen,xLimit,bodyDistance,groundDistance,throwAt,slipperTarget,step,drainEvents,snapshot,rng};
});
