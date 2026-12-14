// Rain Spider page: drawing, input, sound and the acceptance hooks. All rules live in core.js.
(function(){
'use strict';
const C=window.SpiderCore,CFG=C.CFG;
const Q=new URLSearchParams(location.search);
const VIEW=Q.get('view');                 // far | hero | hit | lunge | won  (fixed shots for checks)
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const layer=document.createElement('canvas'),lctx=layer.getContext('2d');
const $=id=>document.getElementById(id);

// plates: vanishing point, focal length (fraction of plate height) and lamp heads, all measured on the generated stills
const PLATES={
  tall:{src:'assets/plate-tall.webp',w:1080,h:1920,vx:0.507,hy:0.501,f:0.677,
    lamps:[[0.308,0.254,1.0,'warm',true],[0.405,0.376,0.5,'warm'],[0.439,0.42,0.36,'warm'],[0.456,0.443,0.28,'warm'],[0.569,0.427,0.36,'warm'],
      [0.875,0.382,0.5,'cool'],[0.235,0.456,0.42,'cool'],[0.738,0.455,0.4,'cool']]},
  wide:{src:'assets/plate-wide.webp',w:1920,h:1080,vx:0.484,hy:0.52,f:0.651,
    lamps:[[0.309,0.119,1.0,'warm',true],[0.407,0.327,0.5,'warm'],[0.436,0.398,0.34,'warm'],[0.554,0.295,0.5,'warm'],[0.526,0.384,0.34,'warm'],
      [0.985,0.156,0.7,'cool'],[0.2,0.341,0.5,'cool'],[0.691,0.377,0.45,'cool'],[0.343,0.458,0.4,'cool']]},
  // act two, from the balcony: eave = underside of the opposite ledge, eye = where it leaps from, street = visible road band
  balconyTall:{src:'assets/balcony-tall.webp',w:1080,h:1920,cx:0.5,eave:0.303,eye:0.58,street:[0.655,0.73],
    lamps:[[0.293,0.404,0.8,'warm',true],[0.455,0.549,0.35,'cool'],[0.041,0.563,0.35,'cool']]},
  balconyWide:{src:'assets/balcony-wide.webp',w:1920,h:1080,cx:0.5,eave:0.195,eye:0.55,street:[0.745,0.8],
    lamps:[[0.378,0.356,0.7,'warm',true],[0.431,0.567,0.3,'cool'],[0.135,0.604,0.3,'cool']]}
};
const A2=window.SpiderAct2;
const FOG='150,112,70';
const IMG={};
let W=0,H=0,DPR=1,P=null,view=null,safeTop=0;
let state=null,started=false,frozen=false,hitstop=0,last=0,muted=false,pending=null;
let act=1,st2=null,stage=null,switching=false,act1Stats=null;
let vfxRand=Math.random;
const fx={rain:[],splash:[],bits:[],words:[],landed:[],falling:[],landedOnce:false,shake:0,shx:0,shy:0,bolt:0,boltT:6+Math.random()*6,boltSeq:[],red:0,flick:0,flickT:4};
let vignette=null,grain=null,blurSpider=null,fogPuff=null;

function clamp(v,a,b){return v<a?a:v>b?b:v;}
function smooth(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);}
function load(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('load '+src));i.src=src;});}

// ---------- layout ----------
function layout(){
  DPR=Math.min(2,window.devicePixelRatio||1);W=window.innerWidth;H=window.innerHeight;
  canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);canvas.style.width=W+'px';canvas.style.height=H+'px';
  layer.width=canvas.width;layer.height=canvas.height;
  safeTop=parseFloat(getComputedStyle($('safe')).paddingTop)||0;
  if(explore&&cor){layoutExplore();buildVignette();seedRain();return;}
  if(act===2){layout2();buildVignette();seedRain();return;}
  if(act===3){layout3();buildVignette();seedRain();return;}
  const plate=W/H>1.15?PLATES.wide:PLATES.tall,img=IMG[plate===PLATES.wide?'wide':'tall'];
  const s=Math.max(W/plate.w,H/plate.h),pw=plate.w*s,ph=plate.h*s;
  const ox=clamp(W/2-plate.vx*pw,W-pw,0),oy=clamp(H*0.44-plate.hy*ph,H-ph,0);
  P={plate,img,s,ox,oy,pw,ph};
  view={cx:ox+plate.vx*pw,hy:oy+plate.hy*ph,f:plate.f*ph,camH:CFG.camH,w:W,h:H};
  if(state)C.setView(state,view);
  buildVignette();seedRain();
}
function buildVignette(){
  vignette=document.createElement('canvas');vignette.width=256;vignette.height=256;
  const g=vignette.getContext('2d'),r=g.createRadialGradient(128,140,40,128,128,182);
  r.addColorStop(0,'rgba(0,0,0,0)');r.addColorStop(0.62,'rgba(0,0,0,0.12)');r.addColorStop(1,'rgba(0,0,0,0.72)');g.fillStyle=r;g.fillRect(0,0,256,256);
}
function buildStatic(){
  grain=document.createElement('canvas');grain.width=grain.height=160;
  const g=grain.getContext('2d'),d=g.createImageData(160,160);
  for(let i=0;i<d.data.length;i+=4){const v=Math.random()*255;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255;}
  g.putImageData(d,0,0);
  // blurred copy of the spider for its reflection in the wet road: shrink hard, then scale back up
  const sp=IMG.spider,tiny=document.createElement('canvas');tiny.width=Math.round(sp.width/14);tiny.height=Math.round(sp.height/14);
  tiny.getContext('2d').drawImage(sp,0,0,tiny.width,tiny.height);
  blurSpider=document.createElement('canvas');blurSpider.width=420;blurSpider.height=Math.round(420*sp.height/sp.width);
  const b=blurSpider.getContext('2d');b.imageSmoothingQuality='high';b.drawImage(tiny,0,0,blurSpider.width,blurSpider.height);
  fogPuff=document.createElement('canvas');fogPuff.width=256;fogPuff.height=128;
  const fg=fogPuff.getContext('2d'),fr=fg.createRadialGradient(128,64,4,128,64,124);
  fr.addColorStop(0,'rgba('+FOG+',0.55)');fr.addColorStop(1,'rgba('+FOG+',0)');fg.fillStyle=fr;fg.fillRect(0,0,256,128);
}

// ---------- rain ----------
function seedRain(){
  const n=Math.round(clamp(W*H/1500,140,900));fx.rain=[];
  for(let i=0;i<n;i++)fx.rain.push(newDrop(true));
}
function newDrop(anywhere){
  const z=0.25+vfxRand()*0.75;
  return {x:vfxRand()*(W+120)-60,y:anywhere?vfxRand()*H:rainDir>0?-40-vfxRand()*80:H+40+vfxRand()*80,z,v:(700+vfxRand()*500)*(0.45+z),len:(8+vfxRand()*20)*(0.4+z*1.1),a:0.07+z*0.22};
}
function stepRain(dt){
  // rainDir -1 is one of the odd things in the arcade: the rain goes up
  for(const d of fx.rain){d.y+=d.v*dt*rainDir;d.x-=d.v*dt*0.1*rainDir;if(rainDir>0?d.y>H+40:d.y<-40){Object.assign(d,newDrop(false));}}
  // splashes on the road, more of them near the camera
  if(explore){const want=dt*(W*H/16000);for(let i=0;i<want;i++)fx.splash.push({x:vfxRand()*W,y:H*(0.72+vfxRand()*0.26),r:2+vfxRand()*4,t:0,life:0.3});for(const s of fx.splash)s.t+=dt;fx.splash=fx.splash.filter(s=>s.t<s.life);return;}
  if(act===2||act===3){streetSplashes(dt);for(const s of fx.splash)s.t+=dt;fx.splash=fx.splash.filter(s=>s.t<s.life);return;}
  const want=dt*(W*H/9000);
  for(let i=0;i<want*2;i++){if(vfxRand()>0.5)continue;const d=2.2+Math.pow(vfxRand(),1.6)*26,x=(vfxRand()*2-1)*7;
    const p=C.project(view,x,0,d);if(p.x<-20||p.x>W+20||p.y>H+10)continue;fx.splash.push({x:p.x,y:p.y,r:view.f*0.05/d,t:0,life:0.28+vfxRand()*0.15});}
  for(const s of fx.splash)s.t+=dt;fx.splash=fx.splash.filter(s=>s.t<s.life);
}
function drawRain(minZ,maxZ){
  ctx.lineCap='round';
  for(const band of [[0.25,0.5],[0.5,0.75],[0.75,1.01]]){
    if(band[1]<=minZ||band[0]>=maxZ)continue;
    ctx.beginPath();let a=0,n=0;
    for(const d of fx.rain){if(d.z<band[0]||d.z>=band[1])continue;ctx.moveTo(d.x,d.y);ctx.lineTo(d.x+d.len*0.1*rainDir,d.y-d.len*rainDir);a+=d.a;n++;}
    if(!n)continue;
    ctx.strokeStyle='rgba(222,206,182,'+(a/n).toFixed(3)+')';ctx.lineWidth=band[0]<0.5?0.8:band[0]<0.75?1.1:1.6;ctx.stroke();
  }
}
function drawSplashes(){
  ctx.strokeStyle='rgba(230,214,190,0.32)';ctx.lineWidth=1;
  for(const s of fx.splash){const k=s.t/s.life,r=s.r*(0.4+k*1.4);ctx.globalAlpha=1-k;ctx.beginPath();ctx.ellipse(s.x,s.y,r,r*0.28,0,0,6.283);ctx.stroke();}
  ctx.globalAlpha=1;
}

// ---------- lights, fog, lightning ----------
function drawLamps(t){
  const p=P.plate;
  for(const l of p.lamps){
    const x=P.ox+l[0]*P.pw,y=P.oy+l[1]*P.ph,r=l[2]*P.ph*0.075;
    let k=0.85+0.15*Math.sin(t*2.1+l[0]*17)*Math.sin(t*0.7+l[1]*9);
    if(l[4])k*=fx.flick>0?0.15:1;
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    const col=l[3]==='warm'?'255,176,92':'190,215,255';
    g.addColorStop(0,'rgba('+col+','+(0.42*k).toFixed(3)+')');g.addColorStop(0.35,'rgba('+col+','+(0.14*k).toFixed(3)+')');g.addColorStop(1,'rgba('+col+',0)');
    ctx.fillStyle=g;ctx.globalCompositeOperation='lighter';ctx.fillRect(x-r,y-r,r*2,r*2);ctx.globalCompositeOperation='source-over';
    if(l[4]&&fx.flick>0){const d=ctx.createRadialGradient(x,y,0,x,y,r*1.6);d.addColorStop(0,'rgba(8,6,4,0.55)');d.addColorStop(1,'rgba(8,6,4,0)');ctx.fillStyle=d;ctx.fillRect(x-r*1.6,y-r*1.6,r*3.2,r*3.2);}
  }
}
function drawFogBand(t){
  const y=view.hy,w=Math.max(W,H)*0.9;
  for(let i=0;i<4;i++){
    const x=((t*(6+i*3)+i*W*0.37)%(W+w))-w*0.5;
    ctx.globalAlpha=0.32;ctx.drawImage(fogPuff,x-w/2,y-w*0.16+i*6,w,w*0.32);
  }
  ctx.globalAlpha=1;
}
function stepWeather(dt){
  fx.boltT-=dt;
  if(fx.boltT<=0){fx.boltT=10+vfxRand()*12;fx.boltSeq=[[0,0.55],[0.07,0],[0.13,0.95],[0.2,0.4]];fx.boltClock=0;setTimeout(()=>sound('thunder'),600+vfxRand()*900);}
  if(fx.boltSeq.length){fx.boltClock+=dt;while(fx.boltSeq.length&&fx.boltClock>=fx.boltSeq[0][0]){fx.bolt=fx.boltSeq[0][1];fx.boltSeq.shift();}}
  else fx.bolt=Math.max(0,fx.bolt-dt*1.6);
  fx.flickT-=dt;if(fx.flickT<=0){fx.flick=0.06+vfxRand()*0.1;fx.flickT=vfxRand()<0.35?0.12:3+vfxRand()*6;}
  fx.flick=Math.max(0,fx.flick-dt);
}

// ---------- the spider ----------
function spiderPose(){
  const sp=C.spiderScreen(state);
  const lunge=state.phase==='lunge'||state.phase==='lost';
  const fog=clamp((state.d-12)/36,0,0.55);
  return {sp,lunge,fog};
}
// draw the walking spider as vertical strips: outer strips (legs) lift in turn, the middle (body) bobs
function drawStrips(g,img,cx,feetY,w,h,walk,amount){
  const N=44,iw=img.width,ih=img.height,sw=iw/N,dw=w/N,x0=cx-w/2;
  const bob=Math.abs(Math.sin(walk))*h*0.022*amount;
  for(let i=0;i<N;i++){
    const u=((i+0.5)/N)*2-1,leg=smooth(0.2,0.95,Math.abs(u));
    const side=Math.max(0,u<0?Math.sin(walk):Math.sin(walk+Math.PI));
    const up=side*leg*h*0.075*amount,squash=1-side*leg*0.05*amount;
    const top=feetY-h-bob*(1-leg*0.7)-up+h*(1-squash);
    g.drawImage(img,i*sw,0,sw+0.8,ih,x0+i*dw-0.3,top,dw+0.9,h*squash);
  }
}
function drawSpider(t){
  const {sp,lunge,fog}=spiderPose();
  if(state.phase==='won'&&state.phaseT>CFG.overAfter)return;
  const fade=state.phase==='won'?clamp(1-state.phaseT/1.3,0,1):1;
  const img=lunge?IMG.lunge:IMG.spider;
  let w=sp.w,h=w*img.height/img.width,feet=sp.feetY,cx=sp.cx;
  if(lunge){
    // leaping at the camera: ease from where it stood to a framed pose with its eyes in the upper third of any screen
    const k=state.phase==='lost'?1:smooth(0,0.3,state.phaseT),ar=img.width/img.height;
    const th=Math.min(H*0.92,W*1.9/ar),tw=th*ar,tfeet=H*0.34-0.40*th+th;
    const h0=sp.w/ar;
    w=sp.w+(tw-sp.w)*k;h=h0+(th-h0)*k;feet=sp.feetY+(tfeet-sp.feetY)*k;cx=sp.cx+(W/2-sp.cx)*k;
    feet+=Math.sin(Math.min(1,state.phaseT*3)*Math.PI)*-h*0.03;
  }
  // contact shadow and wet-road reflection
  const shA=0.5*(1-fog)*fade;
  const sg=ctx.createRadialGradient(cx,feet-h*0.02,0,cx,feet-h*0.02,w*0.36);
  sg.addColorStop(0,'rgba(0,0,0,'+shA.toFixed(3)+')');sg.addColorStop(1,'rgba(0,0,0,0)');
  ctx.save();ctx.translate(cx,feet-h*0.02);ctx.scale(1,0.18);ctx.translate(-cx,-(feet-h*0.02));ctx.fillStyle=sg;ctx.fillRect(cx-w*0.4,feet-h*0.02-w*0.4,w*0.8,w*0.8);ctx.restore();
  ctx.save();ctx.globalAlpha=0.3*(1-fog)*fade;ctx.translate(cx,feet);ctx.scale(1,-0.62);
  const rw=w*0.98,rh=rw*blurSpider.height/blurSpider.width;
  for(let j=0;j<6;j++){const sy=blurSpider.height*j/6,sh=blurSpider.height/6,off=Math.sin(t*3.2+j*1.3)*w*0.006;
    ctx.drawImage(blurSpider,0,blurSpider.height-sy-sh,blurSpider.width,sh,-rw/2+off,-rh+(rh*j/6)-rh*0.0,rw,rh/6+0.5);}
  ctx.restore();
  // body on its own layer so fog and hit flash tint only the spider
  lctx.setTransform(DPR,0,0,DPR,0,0);lctx.clearRect(0,0,W,H);
  const walking=state.phase==='play'&&state.stun<=0||state.phase==='recover'||state.phase==='won';
  if(lunge){lctx.drawImage(img,cx-w/2,feet-h,w,h);}
  else drawStrips(lctx,img,cx,feet,w,h,state.walk,walking?1:0.25);
  lctx.globalCompositeOperation='source-atop';
  if(fog>0){lctx.fillStyle='rgba('+FOG+','+fog.toFixed(3)+')';lctx.fillRect(cx-w,feet-h*1.6,w*2,h*1.8);}
  if(fx.bolt>0){lctx.fillStyle='rgba(205,215,255,'+(fx.bolt*0.35).toFixed(3)+')';lctx.fillRect(cx-w,feet-h*1.6,w*2,h*1.8);}
  lctx.globalCompositeOperation='source-over';
  ctx.save();ctx.globalAlpha=(1-fog*0.35)*fade;ctx.drawImage(layer,0,0,W,H);
  // hit: add the spider onto itself so it lights up instead of turning pale
  if(state.flash>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=state.flash*0.55;ctx.drawImage(layer,0,0,W,H);}
  ctx.restore();
}

// ---------- slippers ----------
function throwOrigin(){return {x:W*0.64,y:H+Math.min(W,H)*0.06};}
function slipperPos(sl){
  const tg=C.slipperTarget(state,sl),k=clamp(sl.t/sl.dur,0,1);
  const cx=(sl.ox+tg.x)/2,cy=Math.min(sl.oy,tg.y)-H*0.22;
  const x=(1-k)*(1-k)*sl.ox+2*(1-k)*k*cx+k*k*tg.x,y=(1-k)*(1-k)*sl.oy+2*(1-k)*k*cy+k*k*tg.y;
  const d=sl.locked?state.d:(isFinite(sl.depth)?sl.depth:40);
  const s0=Math.min(W,H)*0.26,s1=Math.max(6,view.f*0.75/d);
  return {x,y,size:1/((1-k)/s0+k/s1),rot:sl.id*1.7+sl.t*15};
}
function drawSlipper(x,y,len,rot,alpha,flat){
  const img=IMG.slipper,w=len*img.width/img.height;
  ctx.save();ctx.translate(x,y);if(flat)ctx.scale(1,0.34);ctx.rotate(rot);ctx.globalAlpha=alpha;
  ctx.drawImage(img,-w/2,-len/2,w,len);ctx.restore();
}
function drawLanded(){
  for(const l of fx.landed){const a=clamp(1.6-l.t,0,1)*0.85;drawSlipper(l.x,l.y,l.len,l.rot,a,true);}
}

// ---------- particles and words ----------
function burst(x,y,scale,n,col){
  for(let i=0;i<n;i++){const a=vfxRand()*6.283,v=(60+vfxRand()*260)*scale;fx.bits.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-120*scale,t:0,life:0.35+vfxRand()*0.35,r:(1+vfxRand()*2.5)*scale,col});}
}
function stepBits(dt){
  for(const b of fx.bits){b.t+=dt;b.vy+=900*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;}
  fx.bits=fx.bits.filter(b=>b.t<b.life);
  for(const w of fx.words){w.t+=dt;w.y-=40*dt;}fx.words=fx.words.filter(w=>w.t<0.9);
  for(const l of fx.landed)l.t+=dt;fx.landed=fx.landed.filter(l=>l.t<1.6);
  for(const f of fx.falling){f.t+=dt;f.vy+=1500*dt;f.x+=f.vx*dt;f.y+=f.vy*dt;f.rot+=7*dt;}fx.falling=fx.falling.filter(f=>f.y<H+80&&f.t<2.5);
}
function drawBits(){
  for(const b of fx.bits){ctx.globalAlpha=1-b.t/b.life;ctx.fillStyle=b.col;ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,6.283);ctx.fill();}
  ctx.globalAlpha=1;
  for(const w of fx.words){ctx.globalAlpha=clamp(1.2-w.t*1.3,0,1);ctx.font='700 '+w.size+'px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';ctx.textAlign='center';
    ctx.lineWidth=4;ctx.strokeStyle='rgba(0,0,0,0.55)';ctx.strokeText(w.text,w.x,w.y);ctx.fillStyle=w.col;ctx.fillText(w.text,w.x,w.y);}
  ctx.globalAlpha=1;
}

// ---------- events from the rules ----------
function handleEvents(){
  for(const e of C.drainEvents(state)){
    if(e.type==='throw')sound('whoosh');
    else if(e.type==='hit'){hitstop=0.065;fx.shake=Math.max(fx.shake,5);burst(e.x,e.y,clamp(view.f*0.4/e.d/40,0.35,1.6),16,'rgba(230,220,200,0.9)');
      fx.words.push({text:'啪！',x:e.x,y:e.y-20,t:0,size:Math.round(clamp(view.f*0.9/e.d,16,34)),col:'#ffe6b8'});sound('slap');vibrate(18);}
    else if(e.type==='dodge'){fx.words.push({text:'躲开了',x:e.x,y:e.y-44,t:0,size:16,col:'#d9cbb5'});landAt(e);sound('splash');}
    else if(e.type==='miss'){landAt(e);sound('splash');}
    else if(e.type==='step'){fx.shake=Math.max(fx.shake,clamp(70/e.d,0,7));sound('step',e.d);}
    else if(e.type==='skitter')sound('skitter');
    else if(e.type==='lunge'){sound('hiss');}
    else if(e.type==='bite'){fx.red=1;fx.shake=18;vibrate([40,30,60]);sound('bite');}
    else if(e.type==='won'){sound('win');}
    else if(e.type==='lost'){fx.red=1.2;}
  }
}
function landAt(e){
  if(!isFinite(e.d)||e.d>45)return;
  const len=Math.max(5,view.f*0.75/e.d);fx.landed.push({x:e.x,y:e.y,len,rot:vfxRand()*6.283,t:0});
  burst(e.x,e.y,clamp(len/40,0.25,1.2),8,'rgba(220,210,190,0.75)');
}

// ---------- HUD ----------
function drawHud(){
  if(act===3){if(st3)drawHud3();return;}
  const cur=act===2?st2:state,hpMax=act===2?A2.CFG.hp:CFG.hp;if(!cur)return;
  const top=safeTop+16,bw=Math.min(W*0.46,240),bx=(W-bw)/2;
  ctx.font='600 13px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';ctx.textAlign='right';ctx.textBaseline='middle';
  const heartsEnd=14+Math.max(CFG.lives,cur.lives)*20;
  if(bx-8-ctx.measureText('巨蛛').width>heartsEnd+6){ctx.fillStyle='rgba(240,222,196,0.85)';ctx.fillText('巨蛛',bx-8,top+4);}
  ctx.fillStyle='rgba(0,0,0,0.45)';ctx.fillRect(bx,top,bw,8);
  ctx.fillStyle='rgba(255,170,80,0.9)';ctx.fillRect(bx,top,bw*cur.hp/hpMax,8);
  ctx.strokeStyle='rgba(255,220,170,0.35)';ctx.lineWidth=1;ctx.strokeRect(bx+0.5,top+0.5,bw-1,7);
  ctx.textAlign='left';ctx.font='16px -apple-system,sans-serif';
  for(let i=0;i<Math.max(CFG.lives,cur.lives);i++){ctx.fillStyle=i<cur.lives?'rgba(255,92,72,0.95)':'rgba(255,255,255,0.18)';ctx.fillText('♥',14+i*20,top+4);}
  ctx.textAlign='center';ctx.font='12px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';ctx.fillStyle='rgba(240,222,196,0.6)';
  ctx.fillText(act===1?'第一幕 · 街口':'第二幕 · 阳台',W/2,top+22);
  ctx.textBaseline='alphabetic';
}

// ---------- act two: the balcony ----------
// stage units are stage heights: y 0 = the eave across the street, y 1 = where it leaps from
function layout2(){
  const plate=W/H>0.8?PLATES.balconyWide:PLATES.balconyTall,img=IMG[plate===PLATES.balconyWide?'balconyWide':'balconyTall'];
  const s=Math.max(W/plate.w,H/plate.h),pw=plate.w*s,ph=plate.h*s;
  const ox=clamp(W/2-plate.cx*pw,W-pw,0),oy=clamp(H*0.2-plate.eave*ph,H-ph,0);
  P={plate,img,s,ox,oy,pw,ph};
  stage={cx:W/2,top:oy+plate.eave*ph,h:(plate.eye-plate.eave)*ph};
  stage.X=W*0.5*0.88/stage.h;
  view={cx:W/2,hy:oy+(plate.street[0]-0.06)*ph,f:ph*0.6,camH:CFG.camH,w:W,h:H};
  if(st2)A2.setX(st2,stage.X);
}
function toScreen(x,y){return {x:stage.cx+x*stage.h,y:stage.top+y*stage.h};}
function toStage(sx,sy){return {x:(sx-stage.cx)/stage.h,y:(sy-stage.top)/stage.h};}
function streetSplashes(dt){
  const band=P.plate.street,want=dt*(W*H/14000);
  for(let i=0;i<want;i++){const y=P.oy+(band[0]+vfxRand()*(band[1]-band[0]))*P.ph;fx.splash.push({x:vfxRand()*W,y,r:2+vfxRand()*3,t:0,life:0.28+vfxRand()*0.15});}
}
function drawAct2(t){
  const b=A2.body(st2),img=IMG.hang,ar=img.width/img.height;
  const lunge=st2.phase==='lunge'||st2.phase==='lost';
  const h=b.size*stage.h,w=h*ar,tie=toScreen(b.x,b.y),anchor=toScreen(st2.ax,0);
  // the thread: tied under the eave, to the tip of the abdomen; on the win it snaps and the top half springs back
  if(b.pose==='hang'&&!lunge){
    let ex=tie.x,ey=tie.y;
    if(st2.phase==='won'){const k=clamp(1-st2.phaseT*2.2,0,1)*0.5,top=toScreen(b.x,b.y-st2.fallY);ex=anchor.x+(top.x-anchor.x)*k;ey=anchor.y+(top.y-anchor.y)*k;}
    ctx.lineCap='round';ctx.beginPath();ctx.moveTo(anchor.x,anchor.y);ctx.lineTo(ex,ey);
    ctx.strokeStyle='rgba(225,220,205,0.45)';ctx.lineWidth=1.6;ctx.stroke();ctx.strokeStyle='rgba(255,250,235,0.6)';ctx.lineWidth=0.6;ctx.stroke();
    ctx.fillStyle='rgba(235,230,215,0.5)';ctx.beginPath();ctx.arc(anchor.x,anchor.y,2.2,0,6.283);ctx.fill();
  }
  lctx.setTransform(DPR,0,0,DPR,0,0);lctx.clearRect(0,0,W,H);
  let box;
  if(lunge){
    // leaps across the street: ease from the hanging pose to the same framed pose as act one
    const L=IMG.lunge,lar=L.width/L.height,k=st2.phase==='lost'?1:smooth(0,0.3,st2.phaseT);
    const th=Math.min(H*0.92,W*1.9/lar),tw=th*lar,ttop=H*0.34-0.40*th;
    const c0=toScreen(b.bx,b.by),w0=w*0.9,h0=w0/lar;
    const lw=w0+(tw-w0)*k,lh=h0+(th-h0)*k,cx=c0.x+(W/2-c0.x)*k,top=(c0.y-h0*0.4)+(ttop-(c0.y-h0*0.4))*k;
    lctx.drawImage(L,cx-lw/2,top,lw,lh);box=[cx-lw,top-lh*0.2,lw*2,lh*1.4];
  }else{
    // legs twitch while hanging, scuttle while crawling
    const crawl=b.pose==='wall',sx=1+(crawl?0.07*Math.sin(t*26):0.035*Math.sin(t*7.5)),sy=1+(crawl?0.04*Math.sin(t*26+1.3):0);
    lctx.save();lctx.translate(tie.x,tie.y);lctx.rotate(-b.tilt);lctx.scale(sx,sy);
    lctx.drawImage(img,-w/2,-h*A2.CFG.tie,w,h);lctx.restore();box=[tie.x-w*1.2,tie.y-h*1.2,w*2.4,h*2.4];
  }
  lctx.globalCompositeOperation='source-atop';
  lctx.fillStyle='rgba('+FOG+',0.1)';lctx.fillRect(box[0],box[1],box[2],box[3]);
  if(fx.bolt>0){lctx.fillStyle='rgba(205,215,255,'+(fx.bolt*0.35).toFixed(3)+')';lctx.fillRect(box[0],box[1],box[2],box[3]);}
  lctx.globalCompositeOperation='source-over';
  const fade=st2.phase==='won'?clamp(1-(st2.fallY-0.5)/0.7,0,1):1;
  ctx.save();ctx.globalAlpha=fade;ctx.drawImage(layer,0,0,W,H);
  if(st2.flash>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=st2.flash*0.55*fade;ctx.drawImage(layer,0,0,W,H);}
  ctx.restore();
  // it hits the road on the way down
  if(st2.phase==='won'&&!fx.landedOnce){const c=toScreen(b.bx,b.by);if(c.y>P.oy+P.plate.street[0]*P.ph){fx.landedOnce=true;burst(c.x,c.y,1.2,26,'rgba(220,210,190,0.8)');fx.shake=10;sound('thud');sound('splash');}}
}
function slipperPos2(sl){
  const o=sl.o,tg=toScreen(sl.tx,sl.ty),k=clamp(sl.t/sl.dur,0,1);
  const cx=(o.x+tg.x)/2,cy=Math.min(o.y,tg.y)-H*0.18;
  const x=(1-k)*(1-k)*o.x+2*(1-k)*k*cx+k*k*tg.x,y=(1-k)*(1-k)*o.y+2*(1-k)*k*cy+k*k*tg.y;
  const s0=Math.min(W,H)*0.26,s1=stage.h*0.11;
  return {x,y,size:1/((1-k)/s0+k/s1),rot:sl.id*1.7+sl.t*15};
}
function drawFalling(){for(const f of fx.falling){drawSlipper(f.x,f.y,f.len,f.rot,clamp(2-f.t,0,1),false);}}
function handleEvents2(){
  for(const e of A2.drainEvents(st2)){
    const p=e.x!=null?toScreen(e.x,e.y):null;
    if(e.type==='throw'){sound('whoosh');const sl=st2.slippers.find(s=>s.id===e.id);if(sl)sl.o=throwOrigin();}
    else if(e.type==='hit'){hitstop=0.065;fx.shake=Math.max(fx.shake,5);burst(p.x,p.y,1,16,'rgba(230,220,200,0.9)');
      fx.words.push({text:'啪！',x:p.x,y:p.y-24,t:0,size:26,col:'#ffe6b8'});sound('slap');vibrate(18);}
    else if(e.type==='miss'){fx.falling.push({x:p.x,y:p.y,vx:(vfxRand()*2-1)*40,vy:-80,rot:vfxRand()*6.283,len:stage.h*0.11,t:0});burst(p.x,p.y,0.5,6,'rgba(220,210,190,0.6)');sound('thud');}
    else if(e.type==='drop')sound('zip');
    else if(e.type==='crawl'||e.type==='climb')sound('skitter');
    else if(e.type==='lunge')sound('hiss');
    else if(e.type==='bite'){fx.red=1;fx.shake=18;vibrate([40,30,60]);sound('bite');}
    else if(e.type==='snap'){sound('snap');const b=A2.body(st2),q=toScreen(b.x,b.y);burst(q.x,q.y,0.6,10,'rgba(250,245,230,0.85)');fx.landedOnce=false;}
    else if(e.type==='won')setTimeout(()=>sound('win'),700);
    else if(e.type==='lost')fx.red=1.2;
  }
}
// between the acts: a title card, the scene switches while the card covers it
function toAct2(){
  switching=true;act1Stats={t:state.t,throws:state.throws,hits:state.hits};
  const card=$('actcard');card.querySelector('h1').textContent='第二幕 · 阳台';card.querySelector('p').textContent='它没走。它爬上了对面的骑楼。';card.classList.remove('hidden');
  setTimeout(()=>{startAct2(state.lives);},1300);
  setTimeout(()=>{card.classList.add('hidden');switching=false;},2700);
}
function startAct2(lives,seed){
  act=2;layout();pending=null;hitstop=0;fx.landed=[];fx.falling=[];fx.bits=[];fx.words=[];fx.landedOnce=false;
  st2=A2.create(seed==null?(Date.now()&0xffff)^0x5a5a:seed,{X:stage.X,lives:lives==null?CFG.lives:lives});
}
function startFromAct2(){ensureAudio();explore=false;story=false;cor=null;rainDir=1;act1Stats=null;state=null;started=true;startAct2();$('cover').classList.add('hidden');$('end').classList.add('hidden');}

// ---------- act three: the rooftop ----------
// the laundry hangs from the front pole; each piece is drawn in horizontal strips that sway in the wind, lit from behind,
// with what stands behind it showing through as a soft shadow. Rules in act3.js.
const A3=window.SpiderAct3;
// pole = front laundry pole height, span = its usable stretch between the stands, glow = the backlight centre, street = the wet roof band (for splashes)
// spots = where it pops up in the dash after a find, measured on the plates: over the parapet ('wall': x, top of the
// wall, rising from behind it), out from behind the bucket or the pots ('right'/'left': the edge it comes round, where
// its feet are), up from under your feet ('floor': from the bottom of the screen); w = its width, a fraction of the plate
PLATES.roofTall={src:'assets/roof-tall.webp',w:1080,h:1920,pole:0.283,span:[0.07,0.93],glow:[0.55,0.5],street:[0.74,0.98],lamps:[[0.613,0.592,0.45,'warm',true]],
  spots:[{kind:'wall',x:0.33,y:0.657,w:0.42,name:'女儿墙上'},{kind:'wall',x:0.56,y:0.657,w:0.42,name:'女儿墙上'},{kind:'right',x:0.68,y:0.728,w:0.36,name:'水桶后面'},
    {kind:'left',x:0.815,y:0.80,w:0.38,name:'花盆边上'},{kind:'floor',x:0.34,w:0.62,name:'脚边'},{kind:'floor',x:0.70,w:0.62,name:'脚边'}]};
PLATES.roofWide={src:'assets/roof-wide.webp',w:1920,h:1080,pole:0.243,span:[0.09,0.91],glow:[0.43,0.42],street:[0.8,0.99],lamps:[[0.75,0.475,0.45,'warm',true]],
  spots:[{kind:'wall',x:0.36,y:0.70,w:0.17,name:'女儿墙上'},{kind:'wall',x:0.58,y:0.70,w:0.17,name:'女儿墙上'},{kind:'right',x:0.262,y:0.775,w:0.15,name:'水桶后面'},
    {kind:'left',x:0.77,y:0.79,w:0.16,name:'花盆边上'},{kind:'floor',x:0.33,w:0.3,name:'脚边'},{kind:'floor',x:0.66,w:0.3,name:'脚边'}]};
const CLOTHS=['vest','sheet','trousers','towel','shirt','jacket'];
const GHOST=Q.get('ghost')!=='0';     // ?ghost=0 hides what shows through the cloth (for checks only)
const LIFT=Q.get('lift')!=='0';       // ?lift=0 keeps its legs down mid-twitch (for checks only)
const POP=Q.get('pop')!=='0';         // ?pop=0 leaves out the pop-up in the dash (for checks only)
let st3=null,cloths=[],act2Stats=null,pend3=null,shCan=null,shG=null,gone3=[],slaps3=[],lastLunge3=null;
function layout3(){
  const plate=W/H>0.8?PLATES.roofWide:PLATES.roofTall,img=IMG[plate===PLATES.roofWide?'roofWide':'roofTall'];
  const s=Math.max(W/plate.w,H/plate.h),pw=plate.w*s,ph=plate.h*s;
  const ox=clamp(W/2-plate.glow[0]*pw,W-pw,0),oy=clamp(H*0.2-plate.pole*ph,H-ph,0);
  P={plate,img,s,ox,oy,pw,ph};
  view={cx:W/2,hy:oy+plate.street[0]*ph,f:ph*0.6,camH:CFG.camH,w:W,h:H};
  if(st3)placeCloths(false);
}
// lay out st3.n pieces along the visible part of the pole; a new round picks new pieces, a move keeps them
function placeCloths(fresh){
  const pl=P.plate,x0=Math.max(P.ox+pl.span[0]*P.pw,8),x1=Math.min(P.ox+pl.span[1]*P.pw,W-8),n=st3.n,sw=(x1-x0)/n,top=P.oy+pl.pole*P.ph-2;
  if(fresh||cloths.length!==n){
    const r=A3.rng(st3.seed*97+st3.round*13+1),names=CLOTHS.slice();
    for(let i=names.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[names[i],names[j]]=[names[j],names[i]];}
    cloths=names.slice(0,n).map((name,i)=>({name,phase:r()*6.283,freq:1.6+r()*0.7,kick:0,flash:0}));
  }
  cloths.forEach((c,i)=>{const img=IMG['cloth-'+c.name],ar=img.height/img.width;let cw=sw*0.9,ch=cw*ar;const cap=H*(W>H?0.5:0.4);if(ch>cap){ch=cap;cw=ch/ar;}
    Object.assign(c,{img,x:x0+sw*(i+0.5),top,cw,ch,sw});});
}
// where a pop-up is on screen; k = how far out it is (0 hidden .. 1 out). tx, ty, r = the tap target over what shows
function popGeom(i,k){
  const sp=P.plate.spots[i],img=IMG.spider,w=sp.w*P.pw,h=w*img.height/img.width;let cx,feet,clip=[0,0,W,H];
  if(sp.kind==='wall'){const wy=P.oy+sp.y*P.ph;cx=P.ox+sp.x*P.pw;feet=wy+h*(1-0.75*k);clip=[0,0,W,wy];}
  else if(sp.kind==='floor'){cx=P.ox+sp.x*P.pw;feet=H+h*(1-0.7*k);}
  else{const ex=P.ox+sp.x*P.pw,dir=sp.kind==='right'?1:-1;feet=P.oy+sp.y*P.ph;cx=ex+dir*(-0.5*w+k*0.68*w);clip=dir>0?[ex,0,W,H]:[0,0,ex,H];}
  const vx0=Math.max(cx-w/2,clip[0],0),vx1=Math.min(cx+w/2,clip[2],W),vy0=Math.max(feet-h,clip[1],0),vy1=Math.min(feet,clip[3],H);
  return {cx,feet,w,h,clip,tx:clamp(cx,vx0+12,vx1-12),ty:clamp(feet-h*0.55,vy0+10,vy1-10),r:Math.max(42,w*0.28)};
}
const popK=(a,up)=>smooth(0,0.1,a)*(1-smooth(up-0.02,up+0.1,a));
function popNow(){const d=st3&&st3.phase==='dash'?st3.dash:null;if(!d||!d.pop)return null;const a=st3.t-d.pop.t0;return {spot:d.pop.spot,k:popK(a,d.pop.up),a};}
function drawPop(i,k,flash,dim){
  if(k<=0.01)return;const g=popGeom(i,k),img=IMG.spider;
  lctx.setTransform(DPR,0,0,DPR,0,0);lctx.clearRect(0,0,W,H);
  // a little scuttle while it is out
  const jig=Math.sin(st3.t*38+i)*g.w*0.006;lctx.drawImage(img,g.cx-g.w/2+jig,g.feet-g.h,g.w,g.h);
  // the city glow catches it from behind: a warm light over the top of it, so it reads against the dark at a glance
  lctx.globalCompositeOperation='source-atop';
  const rim=lctx.createLinearGradient(0,g.feet-g.h,0,g.feet);rim.addColorStop(0,'rgba(255,200,140,0.34)');rim.addColorStop(0.6,'rgba(255,190,120,0.08)');rim.addColorStop(1,'rgba(0,0,0,0)');
  lctx.fillStyle=rim;lctx.fillRect(g.cx-g.w,g.feet-g.h*1.2,g.w*2,g.h*1.4);
  if(flash>0){lctx.fillStyle='rgba(255,236,200,'+(flash*0.55).toFixed(3)+')';lctx.fillRect(g.cx-g.w,g.feet-g.h*1.2,g.w*2,g.h*1.4);}
  lctx.globalCompositeOperation='source-over';
  ctx.save();ctx.beginPath();ctx.rect(g.clip[0],g.clip[1],g.clip[2]-g.clip[0],g.clip[3]-g.clip[1]);ctx.clip();ctx.drawImage(layer,0,0,W,H);ctx.restore();
}
function swat3(x,y){
  const p=popNow();let spot=-1;
  if(p){const g=popGeom(p.spot,Math.max(p.k,0.6));if(Math.hypot(x-g.tx,y-g.ty)<=g.r)spot=p.spot;}
  const res=A3.swat(st3,spot);if(res===null)return;
  slaps3.push({x:spot>=0?popGeom(spot,1).tx:x,y:spot>=0?popGeom(spot,1).ty:y,t:0,hit:res});
  if(!res){fx.words.push({text:'拍空',x,y:y-30,t:0,size:16,col:'#d9cbb5'});sound('thud');}
}
function clothAt(x,y){
  for(let i=0;i<cloths.length;i++){const c=cloths[i];if(x>=c.x-c.sw/2&&x<c.x+c.sw/2&&y>=c.top-30&&y<=c.top+c.ch+50)return i;}
  return -1;
}
function startAct3(lives,seed){
  act=3;pend3=null;hitstop=0;fx.landed=[];fx.falling=[];fx.bits=[];fx.words=[];cloths=[];gone3=[];slaps3=[];lastLunge3=null;
  // an upright phone fits four pieces across at a readable size; wider screens get the full count
  st3=A3.create(seed==null?(Date.now()&0xffff)^0x3c3c:seed,{lives:lives==null?CFG.lives:lives,maxCloths:W<H?4:5});
  layout();
}
function toAct3(){
  switching=true;act2Stats={t:st2.t,throws:st2.throws,hits:st2.hits};
  const card=$('actcard');card.querySelector('h1').textContent='第三幕 · 天台';card.querySelector('p').textContent='它还没走。它爬上了天台，躲在晾着的衫后面。';card.classList.remove('hidden');
  setTimeout(()=>{startAct3(st2.lives);},1300);
  setTimeout(()=>{card.classList.add('hidden');switching=false;say3(RULE3,5.5);},2700);
}
function startFromAct3(){ensureAudio();explore=false;story=false;cor=null;rainDir=1;act1Stats=null;act2Stats=null;state=null;st2=null;started=true;startAct3();say3(RULE3,5.5);$('cover').classList.add('hidden');$('end').classList.add('hidden');}
const RULE3='衫后面透着光，影子个个都像长了腿。风一吹，整件衫连影子一起晃；哪件后面的腿自己动了一下，就往哪件扔。扔中了它会窜出去，在天台别处冒头，手要快。';
let msg3=null,strip3Box=null;function say3(text,dur){msg3={text,t:0,dur:dur||3};}
function sway(c,t,i){
  // the wind moves every piece the same way, and what is behind it moves with it
  const gust=0.75+0.25*Math.sin(t*0.45);
  return gust+c.kick*2.2;
}
function drawAct3(t){
  if(!cloths.length)return;
  const gl=P.plate.glow,gx=P.ox+gl[0]*P.pw,gy=P.oy+gl[1]*P.ph;
  // the light flickers while it changes place
  const dim=st3.phase==='move'?0.35+0.3*Math.abs(Math.sin(st3.phaseT*17)):1;
  // the dash: it pops up somewhere on the roof, behind the laundry (which hangs nearer); what got away or was hit drops
  // back out of sight
  const pn=popNow();if(pn&&POP)drawPop(pn.spot,pn.k,0);
  for(const g of gone3)drawPop(g.spot,g.hit?1-smooth(0,0.16,g.t):1-smooth(0,0.1,g.t),g.hit?1-g.t*5:0);
  lctx.setTransform(DPR,0,0,DPR,0,0);lctx.clearRect(0,0,W,H);
  cloths.forEach((c,i)=>{
    const R=20,iw=c.img.width,ih=c.img.height,A=c.cw*0.11*sway(c,t,i);
    lctx.save();lctx.beginPath();lctx.rect(c.x-c.sw/2,c.top-4,c.sw,c.ch+12);lctx.clip();
    for(let k=0;k<R;k++){const v=k/R,off=A*Math.pow(v,1.3)*Math.sin(t*c.freq+c.phase+v*2.2);
      lctx.drawImage(c.img,0,ih*k/R,iw,ih/R+1,c.x-c.cw/2+off,c.top+c.ch*k/R,c.cw,c.ch/R+0.8);}
    // night first (darker towards the hem and the pole), then a faint glow where the city light is behind it; the weave stays
    lctx.globalCompositeOperation='source-atop';
    const nt=lctx.createLinearGradient(0,c.top,0,c.top+c.ch);nt.addColorStop(0,'rgba(14,10,7,0.42)');nt.addColorStop(0.35,'rgba(14,10,7,0.22)');nt.addColorStop(1,'rgba(14,10,7,0.4)');
    lctx.fillStyle=nt;lctx.fillRect(c.x-c.sw/2,c.top,c.sw,c.ch);
    const g=lctx.createRadialGradient(gx,gy,0,gx,gy,Math.max(W,H)*0.55);g.addColorStop(0,'rgba(255,200,130,'+(0.24*dim).toFixed(3)+')');g.addColorStop(1,'rgba(255,180,100,0)');
    lctx.fillStyle=g;lctx.fillRect(c.x-c.sw/2,c.top,c.sw,c.ch);
    // what stands behind it shows through
    const sh=st3.phase==='hide'||st3.phase==='lunge'&&st3.lungeFrom<0?st3.shadows[i]:null;
    if(GHOST&&sh){const img=shadowShape(sh,i),sw=c.cw*(sh==='spider'?1.15:1.05),mx=A*0.5*Math.sin(t*c.freq+c.phase+1.2);
      lctx.globalAlpha=0.5*dim;lctx.imageSmoothingQuality='high';lctx.drawImage(img,c.x-sw/2+mx,c.top+c.ch*0.56-sw/2,sw,sw);lctx.globalAlpha=1;}
    if(c.flash>0){lctx.fillStyle='rgba(255,240,210,'+(c.flash*0.5).toFixed(3)+')';lctx.fillRect(c.x-c.sw/2,c.top,c.sw,c.ch);}
    lctx.restore();
  });
  ctx.drawImage(layer,0,0,W,H);
  // a swat: the slipper comes down where you tapped
  for(const sl of slaps3){const k=clamp(sl.t/0.1,0,1),len=Math.min(W,H)*0.24;drawSlipper(sl.x+len*0.3*(1-k),sl.y-len*0.5*(1-k),len,-0.9+0.9*k,clamp(1.4-sl.t*3,0,1),false);}
  // it bursts out at you: from its piece of laundry, or from where it last popped up on the roof
  if(st3.phase==='lunge'||st3.phase==='lost'){
    const L=IMG.lunge,lar=L.width/L.height,k=st3.phase==='lost'?1:smooth(0,0.3,st3.phaseT),from=lastLunge3;
    let x0,y0,w0;if(from&&from.spot>=0){const g=popGeom(from.spot,1);x0=g.tx;y0=g.ty-g.h*0.3;w0=g.w*0.9;}else{const c=cloths[st3.at]||cloths[0];x0=c.x;y0=c.top+c.ch*0.3;w0=c.cw*1.2;}
    const th=Math.min(H*0.92,W*1.9/lar),tw=th*lar,ttop=H*0.34-0.40*th,h0=w0/lar,cx=x0+(W/2-x0)*k,top=y0+(ttop-y0)*k;
    ctx.drawImage(L,cx-(w0+(tw-w0)*k)/2,top,w0+(tw-w0)*k,h0+(th-h0)*k);
  }
}
function slipperPos3(sl){
  const c=cloths[sl.i]||cloths[0],o=sl.o,tg={x:c.x,y:c.top+c.ch*0.55},k=clamp(sl.t/sl.dur,0,1);
  const cx=(o.x+tg.x)/2,cy=Math.min(o.y,tg.y)-H*0.15;
  const x=(1-k)*(1-k)*o.x+2*(1-k)*k*cx+k*k*tg.x,y=(1-k)*(1-k)*o.y+2*(1-k)*k*cy+k*k*tg.y;
  return {x,y,size:1/((1-k)/(Math.min(W,H)*0.26)+k/(c.cw*0.45)),rot:sl.id*1.7+sl.t*15};
}
function handleEvents3(){
  for(const e of A3.drainEvents(st3)){
    const c=e.i!=null?cloths[e.i]:null;
    if(e.type==='hide'){if(!e.moved)placeCloths(true);}
    else if(e.type==='dash'){msg3=null;fx.words.push({text:e.last?'最后一下，快拍！':'快拍！',x:W/2,y:H*0.36,t:0,size:34,col:'#ffd9a0'});sound('skitter');}
    else if(e.type==='pop'){const g=popGeom(e.spot,1);burst(g.tx,Math.min(g.ty+g.h*0.25,H-6),0.5,6,'rgba(200,190,170,0.8)');sound('skitter');}
    else if(e.type==='escape'){gone3.push({spot:e.spot,t:0,hit:false});}
    else if(e.type==='swat'){gone3.push({spot:e.spot,t:0,hit:true});hitstop=0.05;fx.shake=Math.max(fx.shake,5);const g=popGeom(e.spot,1);
      burst(g.tx,g.ty,0.9,14,'rgba(230,220,200,0.9)');fx.words.push({text:'啪！ '+e.got+'/'+e.need,x:g.tx,y:g.ty-30,t:0,size:24,col:'#ffe6b8'});sound('slap');vibrate(18);}
    else if(e.type==='back'){say3('拍回去了！还差 '+(A3.CFG.finds-st3.finds)+' 次。灯一闪，它又躲进衫后面了。',2.4);}
    else if(e.type==='throw'){sound('whoosh');const sl=st3.slippers.find(s=>s.id===e.id);if(sl)sl.o=throwOrigin();}
    else if(e.type==='hit'){hitstop=0.065;fx.shake=Math.max(fx.shake,6);if(c){c.kick=1;c.flash=1;burst(c.x,c.top+c.ch*0.55,1,18,'rgba(230,220,200,0.9)');fx.words.push({text:'啪！',x:c.x,y:c.top+c.ch*0.4,t:0,size:26,col:'#ffe6b8'});}
      sound('slap');vibrate(18);}
    else if(e.type==='miss'){if(c){c.kick=0.6;fx.falling.push({x:c.x,y:c.top+c.ch*0.55,vx:(vfxRand()*2-1)*40,vy:-60,rot:vfxRand()*6.283,len:c.cw*0.45,t:0});fx.words.push({text:'扑空',x:c.x,y:c.top+c.ch*0.4,t:0,size:20,col:'#d9cbb5'});}
      sound('thud');say3('不是这件。它被惊动了，换了一件躲。',2.4);}
    else if(e.type==='move'){sound('skitter');fx.bolt=Math.max(fx.bolt,0.25);}
    else if(e.type==='lunge'){sound('hiss');lastLunge3={spot:e.from==='dash'?e.spot:-1};
      // say what was missed, like the arcade does: which piece and how often its legs moved, or where it came from
      if(e.from==='dash'){const sp=P.plate.spots[e.spot];say3('慢了半拍，它从'+(sp?sp.name:'天台上')+'扑了过来。冒头就拍，别等它站稳。',3);}
      else{if(c)c.kick=1.4;say3('它躲在左边数第 '+(e.i+1)+' 件后面，腿自己动过 '+st3.twitches+' 下。风吹是整件一起晃，腿自己会动的才是它。',3.4);}}
    else if(e.type==='bite'){fx.red=1;fx.shake=18;vibrate([40,30,60]);sound('bite');}
    else if(e.type==='won'){sound('win');}
    else if(e.type==='lost'){fx.red=1.2;}
  }
  for(const c of cloths){c.kick=Math.max(0,c.kick-0.02);c.flash=Math.max(0,c.flash-0.05);}
  if(!frozen){for(const g of gone3)g.t+=1/60;gone3=gone3.filter(g=>g.t<0.2);for(const sl of slaps3)sl.t+=1/60;slaps3=slaps3.filter(sl=>sl.t<0.5);}
}
function drawHud3(){
  const top=safeTop+16;
  ctx.textAlign='left';ctx.textBaseline='middle';ctx.font='16px -apple-system,sans-serif';
  for(let i=0;i<Math.max(CFG.lives,st3.lives);i++){ctx.fillStyle=i<st3.lives?'rgba(255,92,72,0.95)':'rgba(255,255,255,0.18)';ctx.fillText('♥',14+i*20,top+4);}
  // the clock for this round: a bar that empties; it turns red in the last second and a half
  const bw=Math.min(W*0.46,240),bx=(W-bw)/2,r=Math.min(st3.round,A3.CFG.finds-1),full=A3.CFG.window[r],d=st3.phase==='dash'?st3.dash:null;
  const k=d?clamp(d.clock/d.full,0,1):st3.phase==='hide'?clamp(st3.clock/full,0,1):st3.phase==='move'?1:0,low=d?d.clock<1.2:st3.clock<1.5&&st3.phase==='hide';
  ctx.fillStyle='rgba(0,0,0,0.45)';ctx.fillRect(bx,top,bw,8);
  ctx.fillStyle=low?'rgba(255,80,60,0.95)':'rgba(255,190,110,0.9)';ctx.fillRect(bx,top,bw*k,8);
  ctx.strokeStyle='rgba(255,220,170,0.35)';ctx.lineWidth=1;ctx.strokeRect(bx+0.5,top+0.5,bw-1,7);
  ctx.textAlign='center';ctx.font='12px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';ctx.fillStyle='rgba(240,222,196,0.7)';ctx.fillText(d?(d.got===0&&st3.finds===1?'它窜出去了：在天台哪里冒头就拍哪里 · ':'它在天台乱窜 · 冒头就拍 · ')+'拍中 '+d.got+'/'+d.need:'第三幕 · 天台 · 找出它躲在哪件衫后面',W/2,top+22);
  const n=A3.CFG.finds,gap=22,x0=W/2-(n-1)*gap/2,y=top+42;
  for(let i=0;i<n;i++){const on=i<st3.finds;ctx.beginPath();ctx.arc(x0+i*gap,y,on?6:5,0,6.283);ctx.fillStyle=on?'rgba(255,178,90,0.95)':'rgba(255,230,190,0.14)';ctx.fill();ctx.strokeStyle='rgba(255,220,170,0.45)';ctx.stroke();}
  strip3Box=null;
  if(msg3){const a=clamp(Math.min(msg3.t*4,(msg3.dur-msg3.t)*2),0,1);ctx.save();ctx.globalAlpha=a;ctx.font='15px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';
    const maxW=Math.min(W-40,520),lines=wrap(msg3.text,maxW),lh=22,bh=lines.length*lh+16,y0=H-(parseFloat(getComputedStyle($('safe')).paddingBottom)||0)-24-bh;
    strip3Box={x0:W/2-maxW/2-10,y0,x1:W/2+maxW/2+10,y1:y0+bh,lines};
    ctx.fillStyle='rgba(10,8,6,0.72)';ctx.beginPath();ctx.roundRect(W/2-maxW/2-10,y0,maxW+20,bh,12);ctx.fill();ctx.fillStyle='rgba(255,236,206,0.96)';lines.forEach((l,i)=>ctx.fillText(l,W/2,y0+8+lh/2+i*lh));ctx.restore();}
  ctx.textBaseline='alphabetic';
}
// What shows through the cloth is drawn small and blown up, so it comes out soft like a shadow on cloth. Every shape is
// leggy: its own (legs spread, or pulled in once it curls up in the last rounds) and three things on a Guangzhou rooftop
// that throw leg-like shadows: a spider plant (吊兰), a sock rack with its pegs (八爪晾袜架), a broken umbrella (破伞骨).
// Shapes are drawn in a 100 x 100 box; a twitch lifts one of its eight legs and puts it down again.
const SHRES=34;
function shadowShape(kind,i){
  if(!shCan){shCan=document.createElement('canvas');shCan.width=shCan.height=SHRES;shG=shCan.getContext('2d');}
  const g=shG;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,SHRES,SHRES);g.setTransform(SHRES/100,0,0,SHRES/100,0,0);
  g.fillStyle=g.strokeStyle='#000';g.lineCap=g.lineJoin='round';
  if(kind==='spider'){
    // legs spread wide in the first round, half drawn in once every piece has a shadow, pulled in at the end
    const tell=A3.tell(st3),curled=tell==='curled',k=tell==='few'?1:tell==='all'?0.78:0.62,tw=LIFT&&st3.twitch&&st3.phase==='hide'?st3.twitch:null;
    const lift=tw?Math.sin(Math.PI*clamp((st3.t-tw.t)/A3.CFG.twitchDur,0,1)):0;
    g.beginPath();g.ellipse(50,curled?56:59,curled?12:11,curled?14:14,0,0,6.283);g.fill();
    g.beginPath();g.ellipse(50,curled?43:42,curled?10:8.5,curled?9:8,0,0,6.283);g.fill();
    const ang=[-58,-22,14,48],len=[44,48,46,40];g.lineWidth=curled?6.5:5;
    for(let side=-1;side<=1;side+=2)for(let j=0;j<4;j++){
      const up=tw&&tw.leg===(side<0?0:4)+j?lift:0,a=(ang[j]-up*30)*Math.PI/180,L=len[j]*k,bx=50+side*6,by=42+j*2.5;
      g.beginPath();g.moveTo(bx,by);
      g.lineTo(bx+side*Math.cos(a)*L*0.5,by+Math.sin(a)*L*0.5-11*k-up*6);
      g.lineTo(bx+side*Math.cos(a)*L*(curled?0.8:1),by+Math.sin(a)*L+5+2*(1-k)-up*8);g.stroke();}
  }else if(kind==='plant'){
    // a spider plant in a hanging basket: cords up to the hook, long leaves arching out and drooping, two runners
    g.lineWidth=2.5;g.beginPath();for(const x of [38,50,62]){g.moveTo(x,40);g.lineTo(50,10);}g.stroke();
    g.beginPath();g.ellipse(50,42,13,8,0,0,Math.PI);g.closePath();g.fill();g.lineWidth=4.5;
    for(let k=0;k<10;k++){const d=-1+2*k/9+(((k*37+i*11)%7)-3)*0.02,r=32+((k*13)%3)*6,droop=1-Math.abs(d);
      g.beginPath();g.moveTo(50,40);g.quadraticCurveTo(50+d*r*0.6,28-droop*6,50+d*r,46+droop*22+((k*5)%3)*3);g.stroke();}
    g.lineWidth=2.5;g.beginPath();g.moveTo(46,46);g.quadraticCurveTo(36,66,30,84);g.moveTo(55,46);g.quadraticCurveTo(64,70,70,90);g.stroke();
    g.lineWidth=3.5;for(const [x,y] of [[30,84],[70,90]]){g.beginPath();g.moveTo(x-7,y-3);g.lineTo(x,y);g.lineTo(x+7,y-4);g.moveTo(x,y);g.lineTo(x+1,y+7);g.stroke();}
  }else if(kind==='rack'){
    // a round sock rack hung from the stand: hook, ring, pegs on short cords, a sock or two
    g.lineWidth=4;g.beginPath();g.arc(50,10,5,Math.PI,Math.PI*2.4);g.moveTo(50,15);g.lineTo(50,30);g.stroke();
    g.lineWidth=4.5;g.beginPath();g.ellipse(50,32,34,8,0,0,6.283);g.stroke();
    for(let k=0;k<8;k++){const th=k/8*6.283+0.2,x=50+34*Math.cos(th),y=32+8*Math.sin(th),ex=50+(x-50)*1.18,ey=y+26+((k*5)%3)*4;
      g.lineWidth=3.5;g.beginPath();g.moveTo(x,y);g.lineTo(ex,ey);g.stroke();g.fillRect(ex-3,ey,6,9);
      if(k===2||k===5){g.beginPath();g.moveTo(ex-4,ey+8);g.lineTo(ex+4,ey+8);g.lineTo(ex+5,ey+28);g.lineTo(ex+13,ey+33);g.lineTo(ex+11,ey+39);g.lineTo(ex-4,ey+33);g.closePath();g.fill();}}
  }else if(kind==='brolly'){
    // a broken umbrella hung upside down by its handle: bare ribs splayed out, a few rags of cloth left on them
    g.lineWidth=4.5;g.beginPath();g.arc(56,10,6,Math.PI,Math.PI*2.1);g.moveTo(50,10);g.lineTo(50,30);g.stroke();
    const tips=[];
    for(let k=0;k<8;k++){const a=(200+k*20+((k*7)%5-2)*3)*Math.PI/180,bent=k===2||k===6;
      const mx=50+Math.cos(a)*22,my=30-Math.sin(a)*14,tx=50+Math.cos(a)*44,ty=30-Math.sin(a)*30+(bent?14:4);tips.push([tx,ty]);
      g.lineWidth=4;g.beginPath();g.moveTo(50,30);g.quadraticCurveTo(mx,my,tx,ty);g.stroke();}
    for(const k of [0,3,4]){const a=tips[k],b=tips[k+1];g.beginPath();g.moveTo(50,30);g.lineTo(a[0],a[1]);g.lineTo((a[0]+b[0])/2,(a[1]+b[1])/2-4);g.closePath();g.fill();}
  }
  return shCan;
}
function setupView3(name){
  startAct3(3,7);
  const run=(pred,maxT)=>{let n=0;while(!pred()&&n<maxT*60){A3.step(st3,1/60);handleEvents3();advanceFx(1/60);n++;}};
  // to get to round r: find it, then swat it through the dash each time
  const swatThrough=()=>{let n=0;while(st3.phase==='dash'&&n++<60*30){A3.step(st3,1/60);handleEvents3();const sh=A3.showing(st3);if(sh>=0&&st3.cool<=0)A3.swat(st3,sh);}};
  const findTo=r=>{let guard=0;while(st3.round<r&&guard++<20){run(()=>st3.phase==='hide',5);A3.throwAt(st3,st3.at);run(()=>st3.phase!=='hide',2);swatThrough();}run(()=>st3.phase==='hide',5);};
  // the three stages, each frozen between two twitches; and a curled one frozen with a leg up mid-twitch
  const calm=()=>run(()=>st3.phaseT>1&&!st3.twitch,3);
  if(name==='a3few'){findTo(0);calm();}
  else if(name==='a3all'){findTo(1);calm();}
  else if(name==='a3curled'){findTo(3);calm();}
  else if(name==='a3twitch'){findTo(3);run(()=>st3.twitch&&st3.t-st3.twitch.t>=A3.CFG.twitchDur/2,5);}
  // a pop-up at each spot, fully out: a3pop0 .. a3pop5
  else if(/^a3pop\d$/.test(name)){findTo(0);A3.throwAt(st3,st3.at);run(()=>st3.phase==='dash',3);st3.dash.pop={spot:+name.slice(5),t0:st3.t-0.4,up:9};st3.dash.nextPop=1e9;}
  else if(name==='a3hit'){findTo(0);run(()=>st3.phaseT>0.8,3);A3.throwAt(st3,st3.at);run(()=>st3.hits>0,1);run(()=>st3.phaseT>0.05,1);hitstop=0;}
  else if(name==='a3lunge'){findTo(0);run(()=>st3.phase==='lunge'&&st3.phaseT>0.3,10);}
  else if(name==='a3won'){findTo(5);A3.throwAt(st3,st3.at);run(()=>st3.phase==='won',2);}
}

// ---------- the arcade that will not end ----------
// one wide still; look = which part of it is centred (0..1 across the image). Each stretch is the same still, either
// as it is or with one odd thing: a patch cut from an edited copy (assets/odd-*.webp, boxes in assets/odd.json) or drawn here.
const K=window.SpiderCorridor;
const ARCADE={src:'assets/pano-arcade.webp',start:0.5,ahead:[0.5,0.72]};
// the band of the still that holds every odd thing: top of the ceiling tube .. underside of the slipper on the floor
const BAND=[0.13,0.885];
// measured on the arcade still, fractions of width and height
const SPOTS={tube:[0.5,0.13],end:[0.5,0.525],lamp:[0.156,0.15],
  tactile:[[0.4395,0.684],[0.4521,0.684],[0.4248,0.781],[0.3984,0.781]],
  gap:[0.3066,0.3477,0.2,0.5],slit:[[0.754,0.825],[0.8125,0.8847]],hang:[0.52,0.425],slipper:[0.62,0.865]};
let ODD={};
let flash=null,fwdPill=null,stripBox=null,explore=false,story=false,cor=null,pano=null,look=0.5,lookTarget=null,keyLook=0,trans=null,msg=null,mouseLook=false,firstHint=12,drag=null,backBtn=null,rainDir=1,ambT=8;

function layoutExplore(){
  const img=IMG['pano-arcade'],iw=img.width,ih=img.height;
  // landscape: a little zoom for room to look round, framed on the band the odd things live in (tube at the top, slipper and eyes at the bottom).
  // A window flatter than 16:9 would crop that band top and bottom, so there the picture is drawn smaller, just enough for
  // the band to fit between the title and the bottom edge: less room to look round, and in a very flat window a dark
  // margin left and right. At 16:9 and taller this changes nothing.
  const zoom=W/H>1?1.15:1.0,wide=W>H;let s=Math.max(W/iw,H/ih)*zoom;
  if(wide)s=Math.min(s,(H-68)/((BAND[1]-BAND[0])*ih));
  const pw=iw*s,ph=ih*s;let oy=clamp(H/2-0.49*ph,H-ph,0);
  if(wide)oy=clamp(oy,60-BAND[0]*ph,H-8-BAND[1]*ph);
  pano={img,pw,ph,oy};
  P={plate:{lamps:[]},img,ox:0,oy,pw,ph};
  view={cx:W/2,hy:oy+ph*0.6,f:ph*0.6,camH:CFG.camH,w:W,h:H};
  look=clampLook(look);
}
function lookRange(){const half=W/2/pano.pw;return half>=0.5?[0.5,0.5]:[half,1-half];}
function clampLook(u){const r=lookRange();return clamp(u,r[0],r[1]);}
function panoX(){return W/2-look*pano.pw;}
function spot(u,v){return {x:panoX()+u*pano.pw,y:pano.oy+v*pano.ph};}
function odd(){return cor&&cor.seg.anomaly;}
function pool(){return K.ANOMALIES.filter(a=>a.kind==='code'||(ODD[a.id]&&IMG['odd-'+a.id])).map(a=>a.id);}
function hotspots(){const p=spot(...ARCADE.ahead);return [{kind:'exit',id:'ahead',x:p.x,y:p.y,label:'往前走'}];}
function say(text,dur,brief){msg={text,t:0,dur:dur||3.2,brief:!!brief};}
function startStory(){
  ensureAudio();story=true;explore=true;act=1;st2=null;act1Stats=null;switching=false;started=true;
  cor=K.create((Date.now()&0xffff)^0x2c1b,{pool:pool()});look=ARCADE.start;trans={phase:'in',t:0,dur:0.8};flash=null;firstHint=14;ambT=6;rainDir=1;
  fx.landed=[];fx.falling=[];fx.bits=[];fx.words=[];state=null;msg=null;
  layout();
  $('cover').classList.add('hidden');$('end').classList.add('hidden');
}
function walk(dir){
  if(trans||switching||!cor||cor.done)return;
  const p=spot(...ARCADE.ahead);
  trans={phase:'out',t:0,dur:dir==='forward'?0.5:0.42,dir,fx:p.x,fy:p.y};firstHint=0;
  sound(dir==='forward'?'step':'whoosh',6);
}
function handleCorridor(){
  for(const e of K.drainEvents(cor)){
    // a big word in the middle for every call, so you can tell walking on from being sent back
    if(e.type==='right'){if(!cor.done){say(K.rightText(cor),1.8,true);flash={text:'走对 '+cor.count+' 段',sub:'还差 '+(cor.need-cor.count)+' 段到街口',col:'255,214,150',t:0,dur:1.6};
      // said once, on the first right call of a walk with no mistake yet, and it stays a little longer than the big word
      if(cor.count===1&&!cor.mistakes){flash.more='一次都没看走眼，到街口多一条命';flash.long=4.2;}}sound('tick');}
    else if(e.type==='wrong'){say(e.text,6);flash={text:'看走眼了',sub:'从头再数',col:'255,120,96',t:0,dur:2.2};sound('hiss');fx.red=0.45;vibrate(30);}
    else if(e.type==='exit'){
      say(e.clean?'一段都没看走眼。凉茶铺的阿伯从门缝里塞出一瓶红药水：多一条命。':'廊下到头了，前面就是街口。',3);
      setTimeout(()=>startDuel(1),e.clean?1700:900);
    }
  }
}
function startDuel(n){
  switching=true;
  const card=$('actcard');card.querySelector('h1').textContent='街口 · 第一场';
  card.querySelector('p').textContent='走出廊下，它就在雾里。';
  setTimeout(()=>{card.classList.remove('hidden');sound('hiss');},500);
  setTimeout(()=>{explore=false;pending=null;hitstop=0;fx.landed=[];fx.falling=[];fx.bits=[];fx.words=[];rainDir=1;
    act=1;layout();newGame();state.lives=cor.lives;},1800);
  setTimeout(()=>{card.classList.add('hidden');switching=false;},3200);
}
function stepExplore(dt){
  // the line after a right call is about the stretch behind you: once you turn to look over this one, it fades out of the way
  if(msg&&msg.brief&&Math.abs(look-ARCADE.start)>0.02)msg.dur=Math.min(msg.dur,msg.t+0.2);
  if(msg){msg.t+=dt;if(msg.t>msg.dur)msg=null;}
  if(flash){flash.t+=dt;if(flash.t>(flash.long||flash.dur))flash=null;}
  if(firstHint>0)firstHint-=dt;
  if(keyLook)look=clampLook(look+keyLook*dt*0.35);
  else if(mouseLook&&lookTarget!=null)look=clampLook(look+(lookTarget-look)*Math.min(1,dt*5));
  if(trans){trans.t+=dt;
    if(trans.phase==='out'&&trans.t>=trans.dur){K.decide(cor,trans.dir);look=ARCADE.start;mouseLook=false;rainDir=odd()==='rainup'?-1:1;
      trans={phase:'in',t:0,dur:0.45};handleCorridor();}
    else if(trans.phase==='in'&&trans.t>=trans.dur)trans=null;}
  // now and then it moves somewhere in the dark; only a sound, it says nothing about what is off
  ambT-=dt;if(ambT<=0){ambT=8+vfxRand()*8;sound('skitter',null,vfxRand()*2-1);}
}
function drawOddCode(id,t){
  const ph=pano.ph;
  ctx.save();
  if(id==='redtube'){
    const c=spot(SPOTS.tube[0],SPOTS.tube[1]+0.06),r=ph*0.34;
    let g=ctx.createRadialGradient(c.x,c.y,0,c.x,c.y,r);g.addColorStop(0,'rgba(255,40,30,1)');g.addColorStop(0.45,'rgba(255,70,60,0.85)');g.addColorStop(1,'rgba(255,255,255,0)');
    ctx.globalCompositeOperation='multiply';ctx.fillStyle=g;ctx.fillRect(c.x-r,c.y-r,r*2,r*2);
    const q=spot(...SPOTS.tube),r2=ph*0.07;g=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,r2);g.addColorStop(0,'rgba(255,60,40,0.6)');g.addColorStop(1,'rgba(255,60,40,0)');
    ctx.globalCompositeOperation='lighter';ctx.fillStyle=g;ctx.fillRect(q.x-r2,q.y-r2,r2*2,r2*2);
  }else if(id==='darkend'){
    const c=spot(...SPOTS.end),r=ph*0.13;
    const g=ctx.createRadialGradient(c.x,c.y,0,c.x,c.y,r);g.addColorStop(0,'rgba(6,5,4,0.97)');g.addColorStop(0.55,'rgba(6,5,4,0.8)');g.addColorStop(1,'rgba(6,5,4,0)');
    ctx.fillStyle=g;ctx.save();ctx.translate(c.x,c.y);ctx.scale(0.8,1);ctx.translate(-c.x,-c.y);ctx.fillRect(c.x-r,c.y-r,r*2,r*2);ctx.restore();
  }else if(id==='lampblue'){
    const c=spot(...SPOTS.lamp),r=ph*0.1;
    let g=ctx.createRadialGradient(c.x,c.y,0,c.x,c.y,r);g.addColorStop(0,'rgba(80,170,255,1)');g.addColorStop(0.5,'rgba(80,170,255,0.7)');g.addColorStop(1,'rgba(80,170,255,0)');
    ctx.globalCompositeOperation='color';ctx.fillStyle=g;ctx.fillRect(c.x-r,c.y-r,r*2,r*2);
    const r2=ph*0.035;g=ctx.createRadialGradient(c.x,c.y,0,c.x,c.y,r2);g.addColorStop(0,'rgba(170,215,255,0.8)');g.addColorStop(1,'rgba(120,190,255,0)');
    ctx.globalCompositeOperation='lighter';ctx.fillStyle=g;ctx.fillRect(c.x-r2,c.y-r2,r2*2,r2*2);
  }else if(id==='tactile'){
    ctx.beginPath();SPOTS.tactile.forEach((uv,i)=>{const p=spot(uv[0],uv[1]);i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);});ctx.closePath();
    ctx.clip();ctx.globalCompositeOperation='color';ctx.fillStyle='rgba(200,40,32,0.72)';ctx.fillRect(0,0,W,H);
  }else if(id==='silk'){
    // a few loose threads across the gap between the two left pillars, lit from behind by the street lamp
    const [u0,u1,v0,v1]=SPOTS.gap,a=spot(u0,v0),b=spot(u1,v1),w=b.x-a.x,h=b.y-a.y;
    const STR=[[0.07,0.13,0.06,1],[0.22,0.16,0.12,0.7],[0.31,0.4,0.05,1],[0.47,0.43,0.16,1],[0.6,0.72,0.09,0.55],[0.78,0.74,0.04,1]];
    ctx.lineCap='round';
    for(let i=0;i<STR.length;i++){
      const [ya,yb,sag,reach]=STR[i],y0=a.y+h*ya,y1=a.y+h*yb,x1=a.x+w*reach,sw=Math.sin(t*0.9+i*1.7)*w*0.015;
      ctx.beginPath();ctx.moveTo(a.x-w*0.02,y0);ctx.quadraticCurveTo(a.x+(x1-a.x)/2+sw,y0+(y1-y0)/2+h*sag,x1+(reach>=1?w*0.02:0),reach>=1?y1:y1+h*0.08);
      ctx.strokeStyle='rgba(240,232,214,'+(0.3+0.22*Math.max(0,Math.sin(t*1.3+i*2.1))).toFixed(3)+')';ctx.lineWidth=Math.max(0.7,ph*0.0013);ctx.stroke();
    }
  }else if(id==='eyes'){
    // two rows of four eyes catching the light in the shadow under the big shutter
    const p0=spot(...SPOTS.slit[0]),p1=spot(...SPOTS.slit[1]),ang=Math.atan2(p1.y-p0.y,p1.x-p0.x),len=Math.hypot(p1.x-p0.x,p1.y-p0.y);
    ctx.translate((p0.x+p1.x)/2,(p0.y+p1.y)/2);ctx.rotate(ang);
    ctx.save();ctx.scale(1,0.16);const sh=ctx.createRadialGradient(0,0,0,0,0,len*0.55);sh.addColorStop(0,'rgba(4,3,2,0.75)');sh.addColorStop(1,'rgba(4,3,2,0)');ctx.fillStyle=sh;ctx.fillRect(-len*0.6,-len*0.6,len*1.2,len*1.2);ctx.restore();
    const blink=(t%5.5)<0.12?0.15:1,er=Math.max(1,ph*0.0019);
    ctx.globalCompositeOperation='lighter';
    for(let row=0;row<2;row++)for(let i=0;i<4;i++){
      const x=len*((i-1.5)*0.075+(row?0.012:0)),y=row?er*1.4:-er*1.6;
      const g=ctx.createRadialGradient(x,y,0,x,y,er*3);g.addColorStop(0,'rgba(255,196,110,'+(0.9*blink).toFixed(3)+')');g.addColorStop(0.35,'rgba(255,150,60,'+(0.45*blink).toFixed(3)+')');g.addColorStop(1,'rgba(255,120,30,0)');
      ctx.fillStyle=g;ctx.fillRect(x-er*3,y-er*3,er*6,er*6);
    }
  }else if(id==='hang'){
    const c=spot(...SPOTS.hang),h=ph*0.11,img=IMG.hang,w=h*img.width/img.height,top=spot(SPOTS.hang[0],0.38);
    ctx.beginPath();ctx.moveTo(top.x,top.y);ctx.lineTo(c.x,c.y);ctx.strokeStyle='rgba(225,220,205,0.4)';ctx.lineWidth=1;ctx.stroke();
    lctx.setTransform(DPR,0,0,DPR,0,0);lctx.clearRect(0,0,W,H);
    lctx.save();lctx.translate(c.x,c.y);lctx.rotate(Math.sin(t*0.8)*0.06);lctx.drawImage(img,-w/2,-h*A2.CFG.tie,w,h);lctx.restore();
    lctx.globalCompositeOperation='source-atop';lctx.fillStyle='rgba(20,16,12,0.45)';lctx.fillRect(c.x-w,c.y-h,w*2,h*2);lctx.globalCompositeOperation='source-over';
    ctx.globalAlpha=0.92;ctx.drawImage(layer,0,0,W,H);
  }else if(id==='slipper'){
    const c=spot(...SPOTS.slipper),len=ph*0.1;
    const sg=ctx.createRadialGradient(c.x,c.y,0,c.x,c.y,len*0.6);sg.addColorStop(0,'rgba(0,0,0,0.5)');sg.addColorStop(1,'rgba(0,0,0,0)');
    ctx.save();ctx.translate(c.x,c.y);ctx.scale(1,0.3);ctx.translate(-c.x,-c.y);ctx.fillStyle=sg;ctx.fillRect(c.x-len,c.y-len,len*2,len*2);ctx.restore();
    drawSlipper(c.x,c.y,len,0.35,1,true);
    ctx.globalCompositeOperation='multiply';ctx.globalAlpha=0.3;drawSlipper(c.x,c.y,len,0.35,1,true);
  }
  ctx.restore();
}
function drawExploreScene(t){
  let z=1,fxp=W/2,fyp=H/2,slide=0;
  if(trans&&trans.phase==='out'){const k=smooth(0,1,trans.t/trans.dur);if(trans.dir==='back')slide=-k*W*0.55;else{z=1+0.6*k;fxp=trans.fx;fyp=trans.fy;}}
  ctx.save();ctx.translate(slide,0);ctx.translate(fxp,fyp);ctx.scale(z,z);ctx.translate(-fxp,-fyp);
  const ox=panoX(),a=odd();
  if(a==='mirror'){ctx.save();ctx.translate(ox+pano.pw,0);ctx.scale(-1,1);ctx.drawImage(pano.img,0,pano.oy,pano.pw,pano.ph);ctx.restore();}
  else ctx.drawImage(pano.img,ox,pano.oy,pano.pw,pano.ph);
  if(a&&ODD[a]&&IMG['odd-'+a]){const b=ODD[a];ctx.drawImage(IMG['odd-'+a],ox+b[0]*pano.pw,pano.oy+b[1]*pano.ph,(b[2]-b[0])*pano.pw,(b[3]-b[1])*pano.ph);}
  else if(a&&a!=='mirror'&&a!=='rainup')drawOddCode(a,t);
  if(fx.bolt>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=fx.bolt*0.3;ctx.drawImage(pano.img,ox,pano.oy,pano.pw,pano.ph);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';}
  drawRain(0,0.5);drawSplashes();
  if(!trans)for(const h of hotspots())drawSpot(h,t);
  drawBits();drawRain(0.5,1.01);
  ctx.restore();
}
function drawSpot(h,t){
  const pulse=0.5+0.5*Math.sin(t*3.2);
  ctx.save();ctx.globalAlpha=0.75+0.25*pulse;ctx.fillStyle='rgba(255,226,170,0.9)';ctx.strokeStyle='rgba(0,0,0,0.5)';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(h.x,h.y-16);ctx.lineTo(h.x+15,h.y+4);ctx.lineTo(h.x+6,h.y+4);ctx.lineTo(h.x+6,h.y+16);ctx.lineTo(h.x-6,h.y+16);ctx.lineTo(h.x-6,h.y+4);ctx.lineTo(h.x-15,h.y+4);ctx.closePath();ctx.stroke();ctx.fill();
  ctx.restore();
  fwdPill=pill(h.label+(W>H?'  W':''),h.x,h.y-30,0.95);
}
function pill(text,x,y,a){
  ctx.save();ctx.globalAlpha=a;ctx.font='600 13px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  const w=ctx.measureText(text).width+18;x=clamp(x,w/2+6,W-w/2-6);
  ctx.fillStyle='rgba(12,9,6,0.7)';ctx.beginPath();ctx.roundRect(x-w/2,y-12,w,24,12);ctx.fill();
  ctx.fillStyle='rgba(255,232,196,0.95)';ctx.fillText(text,x,y+1);ctx.restore();
  return {x0:x-w/2-8,x1:x+w/2+8,y0:y-22,y1:y+22};
}
function bottomInset(){return parseFloat(getComputedStyle($('safe')).paddingBottom)||0;}
function drawExploreHud(){
  const top=safeTop+14;
  ctx.textAlign='left';ctx.textBaseline='middle';ctx.font='16px -apple-system,sans-serif';
  for(let i=0;i<Math.max(CFG.lives,cor.lives);i++){ctx.fillStyle=i<cor.lives?'rgba(255,92,72,0.95)':'rgba(255,255,255,0.18)';ctx.fillText('♥',14+i*20,top+6);}
  ctx.textAlign='center';ctx.font='700 16px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';ctx.fillStyle='rgba(255,232,196,0.95)';
  ctx.fillText('骑楼廊下',W/2,top+6);
  ctx.font='12px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';ctx.fillStyle='rgba(240,222,196,0.72)';ctx.fillText(K.objective(cor),W/2,top+26);
  // how many right calls in a row: one lamp per stretch
  const n=cor.need,gap=22,x0=W/2-(n-1)*gap/2,y=top+46;
  for(let i=0;i<n;i++){const on=i<cor.count;ctx.beginPath();ctx.arc(x0+i*gap,y,on?6:5,0,6.283);ctx.fillStyle=on?'rgba(255,178,90,0.95)':'rgba(255,230,190,0.14)';ctx.fill();
    ctx.strokeStyle='rgba(255,220,170,0.45)';ctx.lineWidth=1;ctx.stroke();}
  // the turn-back button, bottom centre
  // bottom centre on a phone; bottom right in landscape, so it never sits on the floor where odd things lie
  const bh=48,bw=Math.min(W-32,230),bx=W>H?W-bw-16:W/2-bw/2,by=H-bottomInset()-bh-16;
  backBtn={x0:bx,x1:bx+bw,y0:by,y1:by+bh};
  ctx.fillStyle='rgba(12,9,6,0.72)';ctx.strokeStyle='rgba(255,200,130,0.55)';ctx.lineWidth=1.2;ctx.beginPath();ctx.roundRect(bx,by,bw,bh,bh/2);ctx.fill();ctx.stroke();
  ctx.font='600 16px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';ctx.fillStyle='rgba(255,232,196,0.97)';ctx.textBaseline='middle';
  ctx.fillText('↩ 不对劲，回头'+(W>H?'  S':''),bx+bw/2,by+bh/2+1);
  if(flash){const fade=d=>clamp(Math.min(flash.t*5,(d-flash.t)*2.5),0,1),a=fade(flash.dur),y=H*0.3;ctx.save();ctx.globalAlpha=a;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='700 32px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';ctx.lineWidth=5;ctx.strokeStyle='rgba(0,0,0,0.6)';ctx.strokeText(flash.text,W/2,y);ctx.fillStyle='rgba('+flash.col+',0.98)';ctx.fillText(flash.text,W/2,y);
    ctx.font='600 15px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';ctx.lineWidth=4;ctx.strokeText(flash.sub,W/2,y+30);ctx.fillStyle='rgba(255,236,206,0.95)';ctx.fillText(flash.sub,W/2,y+30);
    if(flash.more){ctx.globalAlpha=fade(flash.long);ctx.strokeText(flash.more,W/2,y+54);ctx.fillText(flash.more,W/2,y+54);}ctx.restore();}
  const line=corridorLine();stripBox=null;
  if(line){const a=msg?clamp(Math.min(msg.t*4,(msg.dur-msg.t)*2),0,1):0.92;ctx.save();ctx.globalAlpha=a;ctx.font='15px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';
    // above the turn-back button. Where that would lay it on the way-forward arrow or its label (a short, wide window),
    // it drops just below them: in landscape the button is off to the right, so the strip may use the bottom row, on
    // wider lines if that saves one. The test is on height alone, so the strip does not jump as you look round.
    // The box is only as wide as its longest line: the strip lies over the stretch you are looking at, and a short line
    // in a full-width box hid the floor beside it (the slipper, on a phone).
    let maxW=Math.min(W-40,520),lines=wrap(line,maxW);const lh=22,mark=hotspots()[0],m0=mark.y-50,m1=mark.y+24,wide=l=>Math.max(...l.map(x=>ctx.measureText(x).width));
    let tw=wide(lines);
    let bh2=lines.length*lh+16,y0=by-14-bh2;
    if(y0<m1&&y0+bh2>m0){
      const low=()=>W>H&&W/2+tw/2+10<=bx-8?H-bottomInset()-10:by-8,room=Math.min(W-40,2*(bx-18-W/2));
      if(W>H&&room>maxW&&m1+bh2>low()){const wider=wrap(line,room);if(wider.length<lines.length){maxW=room;lines=wider;tw=wide(lines);bh2=lines.length*lh+16;}}
      y0=Math.max(y0,Math.min(m1,low()-bh2));
    }
    stripBox={x0:W/2-tw/2-10,y0,x1:W/2+tw/2+10,y1:y0+bh2,lines};
    ctx.fillStyle='rgba(10,8,6,0.74)';ctx.beginPath();ctx.roundRect(W/2-tw/2-10,y0,tw+20,bh2,12);ctx.fill();
    ctx.fillStyle='rgba(255,236,206,0.96)';ctx.textAlign='center';lines.forEach((l,i)=>ctx.fillText(l,W/2,y0+8+lh/2+i*lh));ctx.restore();}
  ctx.textBaseline='alphabetic';
}
// message, or the rule on the first stretch, or how to move
// how to look round is said in the words of the device in front of you: a mouse that hovers, or a finger
const MOUSE=!!(window.matchMedia&&window.matchMedia('(hover:hover) and (pointer:fine)').matches);
const RULE='先看清楚这段廊下：灯管、地上的水、两边的柱子和卷闸门，'+(MOUSE?'鼠标左右移一移（或按 A、D）':'手指左右拖一拖')+'，记住它现在的样子，后面每一段都拿它来比。眼前这段是原样，往前走就算第 1 段。之后哪里不对就回头，没有就往前。';
function corridorLine(){
  if(msg)return msg.text;
  if(cor.seg.first&&!cor.decisions)return RULE;
  return firstHint>0?(W>H?'移动鼠标看四周 · W 往前走 · S 回头':'手指拖动看四周 · 点地上的箭头往前走'):null;
}
// Break a line of text to a width. No line starts with a comma, a full stop or a closing bracket, none ends with an
// opening bracket (the character before is carried down with it), and the lines come out about the same length, so the
// last one is never a lone full stop: the fewest lines that fit, then as narrow as those lines will go.
const NO_START='，。、；：！？）》」』',NO_END='（《「『';
function breakAt(text,maxW){
  const out=[];let cur=[];
  for(const ch of text){
    if(cur.length&&ctx.measureText(cur.join('')+ch).width>maxW){
      let cut=cur.length;
      while(cut>1&&(NO_START.includes(cut<cur.length?cur[cut]:ch)||NO_END.includes(cur[cut-1])))cut--;
      if(cut<=1&&(NO_START.includes(cur[1]||ch)||NO_END.includes(cur[0])))cut=cur.length;
      out.push(cur.slice(0,cut).join(''));cur=cur.slice(cut);
    }
    cur.push(ch);
  }
  if(cur.length)out.push(cur.join(''));return out;
}
const wrapped=new Map();
function wrap(text,maxW){
  const key=ctx.font+'|'+maxW+'|'+text;let lines=wrapped.get(key);if(lines)return lines;
  lines=breakAt(text,maxW);
  if(lines.length>1){let lo=maxW/lines.length,hi=maxW;
    for(let i=0;i<10;i++){const mid=(lo+hi)/2,l=breakAt(text,mid);if(l.length<=lines.length){hi=mid;lines=l;}else lo=mid;}}
  if(wrapped.size>200)wrapped.clear();wrapped.set(key,lines);return lines;
}
function exploreKey(e,down){
  const k=e.key.toLowerCase();
  if(k==='a'||k==='arrowleft'){keyLook=down?-1:(keyLook<0?0:keyLook);mouseLook=false;e.preventDefault();}
  else if(k==='d'||k==='arrowright'){keyLook=down?1:(keyLook>0?0:keyLook);mouseLook=false;e.preventDefault();}
  else if(down&&!e.repeat&&(k==='w'||k==='arrowup')){walk('forward');e.preventDefault();}
  else if(down&&!e.repeat&&(k==='s'||k==='arrowdown')){walk('back');e.preventDefault();}
}
function explorePointer(type,ev){
  const r=canvas.getBoundingClientRect(),x=ev.clientX-r.left,y=ev.clientY-r.top;
  if(type==='down'){drag={x0:x,x,moved:0,touch:ev.pointerType!=='mouse'};return;}
  if(type==='move'){
    if(ev.pointerType==='mouse'&&!drag){const rg=lookRange();lookTarget=rg[0]+(x/W)*(rg[1]-rg[0]);mouseLook=true;return;}
    if(drag){const dx=x-drag.x;drag.x=x;drag.moved+=Math.abs(dx);if(drag.touch){look=clampLook(look-dx/pano.pw);firstHint=Math.min(firstHint,4);}}
    return;
  }
  if(type==='up'&&drag){
    const tap=drag.moved<10;drag=null;if(!tap||trans||switching)return;
    if(backBtn&&x>=backBtn.x0&&x<=backBtn.x1&&y>=backBtn.y0&&y<=backBtn.y1){walk('back');return;}
    const h=hotspots()[0];if(Math.hypot(h.x-x,h.y-y)<48||(fwdPill&&x>=fwdPill.x0&&x<=fwdPill.x1&&y>=fwdPill.y0&&y<=fwdPill.y1))walk('forward');
  }
}

// ---------- frame ----------
function draw(t){
  ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle='#0b0907';ctx.fillRect(0,0,W,H);
  if(explore&&cor){
    drawExploreScene(t);ctx.drawImage(vignette,0,0,W,H);
    ctx.globalAlpha=0.045;ctx.globalCompositeOperation='overlay';const gx=-(Math.floor(t*60)%7)*23,gy=-(Math.floor(t*60)%5)*31;for(let x=gx;x<W;x+=160)for(let y=gy;y<H;y+=160)ctx.drawImage(grain,x,y);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    if(!switching)drawExploreHud();
    let dark=0;if(trans)dark=trans.phase==='out'?smooth(0.4,1,trans.t/trans.dur):1-smooth(0,1,trans.t/trans.dur);
    if(dark>0){ctx.fillStyle='rgba(0,0,0,'+dark.toFixed(3)+')';ctx.fillRect(0,0,W,H);}
    return;
  }
  ctx.save();
  const z=1+(Math.abs(fx.shx)+Math.abs(fx.shy))*2.2/Math.min(W,H);
  ctx.translate(W/2+fx.shx,H/2+fx.shy);ctx.scale(z,z);ctx.translate(-W/2,-H/2);
  ctx.drawImage(P.img,P.ox,P.oy,P.pw,P.ph);
  if(fx.bolt>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=fx.bolt*0.32;ctx.drawImage(P.img,P.ox,P.oy,P.pw,P.ph);
    ctx.globalAlpha=fx.bolt*0.1;ctx.fillStyle='rgb(170,190,255)';ctx.fillRect(0,0,W,H);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';}
  drawLamps(t);drawFogBand(t);drawRain(0,0.5);drawSplashes();
  if(act===2){
    if(st2){drawAct2(t);for(const sl of st2.slippers){if(!sl.o)continue;const p=slipperPos2(sl);drawSlipper(p.x,p.y,p.size,p.rot,1,false);}}
    drawFalling();
  }else if(act===3){
    // a frozen fixed view draws the laundry at one fixed moment, so two shots of it compare pixel for pixel
    if(st3){drawAct3(frozen?12.5:t);for(const sl of st3.slippers){if(!sl.o)continue;const p=slipperPos3(sl);drawSlipper(p.x,p.y,p.size,p.rot,1,false);}}
    drawFalling();
  }else if(state){
  const far=fx.landed.filter(l=>C.groundDistance(view,l.y)>state.d),near=fx.landed.filter(l=>C.groundDistance(view,l.y)<=state.d);
  fx.landed=far.concat(near);
  for(const l of far){const a=clamp(1.6-l.t,0,1)*0.85;drawSlipper(l.x,l.y,l.len,l.rot,a,true);}
  if(started||VIEW)drawSpider(t);
  for(const l of near){const a=clamp(1.6-l.t,0,1)*0.85;drawSlipper(l.x,l.y,l.len,l.rot,a,true);}
  for(const sl of state.slippers){if(sl.done)continue;const p=slipperPos(sl);drawSlipper(p.x,p.y,p.size,p.rot,1,false);}
  }
  drawBits();drawRain(0.5,1.01);
  ctx.restore();
  ctx.drawImage(vignette,0,0,W,H);
  if(fx.red>0){const g=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*0.25,W/2,H/2,Math.max(W,H)*0.75);g.addColorStop(0,'rgba(120,0,0,0)');g.addColorStop(1,'rgba(150,10,5,'+(Math.min(1,fx.red)*0.65).toFixed(3)+')');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);}
  const curS=act===3?st3:act===2?st2:state;
  if(curS&&curS.phase==='lost'){ctx.fillStyle='rgba(0,0,0,'+clamp(curS.phaseT*0.8,0,0.6).toFixed(3)+')';ctx.fillRect(0,0,W,H);}
  ctx.globalAlpha=0.045;ctx.globalCompositeOperation='overlay';
  const gx=-(Math.floor(t*60)%7)*23,gy=-(Math.floor(t*60)%5)*31;
  for(let x=gx;x<W;x+=160)for(let y=gy;y<H;y+=160)ctx.drawImage(grain,x,y);
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  if(started&&!switching)drawHud();
}
function frame(now){
  const dt=Math.min(0.05,(now-last)/1000||0);last=now;
  if(!frozen)advance(dt);
  draw(now/1000);
  requestAnimationFrame(frame);
}
function advance(dt){
  if(started&&act===1&&state&&!state.over){
    if(hitstop>0)hitstop-=dt;else{C.step(state,dt);}
    if(pending&&state.cool<=0){const o=throwOrigin();C.throwAt(state,pending.x,pending.y,o.x,o.y);pending=null;}
    handleEvents();
    if(state.over){if(state.phase==='won')toAct2();else endGame();}
  }else if(started&&act===2&&st2&&!st2.over&&!switching){
    if(hitstop>0)hitstop-=dt;else{A2.step(st2,dt);}
    if(pending&&st2.cool<=0){const q=toStage(pending.x,pending.y);A2.throwAt(st2,q.x,q.y);pending=null;}
    handleEvents2();
    if(st2.over){if(st2.phase==='won')toAct3();else endGame();}
  }else if(started&&act===3&&st3&&!st3.over&&!switching){
    if(hitstop>0)hitstop-=dt;else{A3.step(st3,dt);}
    if(pend3!=null&&st3.cool<=0){A3.throwAt(st3,pend3);pend3=null;}
    handleEvents3();if(msg3){msg3.t+=dt;if(msg3.t>msg3.dur)msg3=null;}
    if(st3.over)endGame();
  }
  if(started&&explore&&cor)stepExplore(dt);
  stepRain(dt);stepWeather(dt);stepBits(dt);
  fx.shake=Math.max(0,fx.shake-dt*28);fx.shx=(vfxRand()*2-1)*fx.shake;fx.shy=(vfxRand()*2-1)*fx.shake;
  fx.red=Math.max(0,fx.red-dt*1.1);
}

// ---------- flow ----------
function newGame(seed){pending=null;state=C.create(seed==null?(Date.now()&0xffff):seed,view);C.setView(state,view);fx.landed=[];fx.bits=[];fx.words=[];hitstop=0;}
function start(){
  ensureAudio();explore=false;story=false;cor=null;rainDir=1;act=1;st2=null;act1Stats=null;switching=false;layout();newGame();started=true;$('cover').classList.add('hidden');$('end').classList.add('hidden');
}
function endGame(){
  const a1=act>=2?act1Stats:(state?{t:state.t,throws:state.throws,hits:state.hits}:null),a2=act===3?act2Stats:act===2?{t:st2.t,throws:st2.throws,hits:st2.hits}:null,a3=act===3?{t:st3.t,throws:st3.throws+st3.swings,hits:st3.hits+st3.swatHits}:null;
  const tot={t:0,throws:0,hits:0};for(const a of [a1,a2,a3])if(a){tot.t+=a.t;tot.throws+=a.throws;tot.hits+=a.hits;}
  const won=act===3&&st3.phase==='won',acc=tot.throws?Math.round(100*tot.hits/tot.throws):0;
  $('endTitle').textContent=won?'揪出来了':'被它扑倒了';
  $('endLine').textContent=won?'它从天台边上跳了下去，一路逃进了雾里。这条街安全了。':act===3?(lastLunge3&&lastLunge3.spot>=0?'它窜出来的时候手要快：一冒头就拍，别等它站稳。':'盯住影子：风吹是整件一起晃，腿自己动一下的才是它。'):act===2?'它荡过来之前，先算好它会荡到哪儿。':'下次趁它还在雾里，就先砸它。';
  $('endStats').textContent='用时 '+tot.t.toFixed(1)+' 秒 · 扔了 '+tot.throws+' 只拖鞋 · 砸中 '+acc+'%'+(story&&cor?' · 廊下看走眼 '+cor.mistakes+' 次':'')+(act===3?' · 天台扑空 '+st3.misses+' 次 · 漏拍 '+st3.escapes+' 次':'');
  $('again2').hidden=act<2;$('again3').hidden=act!==3;
  setTimeout(()=>$('end').classList.remove('hidden'),won?400:500);
}
function onPointer(ev){
  if(started&&explore&&cor){if(!switching)explorePointer('down',ev);return;}
  if(!started||switching)return;
  const r=canvas.getBoundingClientRect(),o=throwOrigin();
  const x=ev.clientX-r.left,y=ev.clientY-r.top;
  if(act===3){if(!st3||st3.over)return;ev.preventDefault();if(st3.phase==='dash'){swat3(x,y);return;}const i=clothAt(x,y);if(i<0)return;if(!A3.throwAt(st3,i))pend3=i;else pend3=null;return;}
  if(act===2){if(!st2||st2.over)return;ev.preventDefault();const q=toStage(x,y);if(!A2.throwAt(st2,q.x,q.y))pending={x,y};else pending=null;return;}
  if(!state||state.over)return;
  ev.preventDefault();
  // a tap while the arm is still coming back is kept and thrown the moment it can be
  if(!C.throwAt(state,x,y,o.x,o.y))pending={x,y};else pending=null;
}

// ---------- sound (synthesised, starts on the first tap) ----------
let AC=null,master=null,noise=null,rainGain=null;
function ensureAudio(){
  if(AC){if(AC.state==='suspended')AC.resume();return;}
  try{AC=new (window.AudioContext||window.webkitAudioContext)();}catch(e){return;}
  master=AC.createGain();master.gain.value=muted?0:0.55;master.connect(AC.destination);
  noise=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const src=AC.createBufferSource();src.buffer=noise;src.loop=true;
  const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2600;const hp=AC.createBiquadFilter();hp.type='highpass';hp.frequency.value=380;
  rainGain=AC.createGain();rainGain.gain.value=0.16;src.connect(hp);hp.connect(lp);lp.connect(rainGain);rainGain.connect(master);src.start();
}
function burstNoise(dur,type,freq,q,gain,delay){
  const t=AC.currentTime+(delay||0),s=AC.createBufferSource();s.buffer=noise;
  const f=AC.createBiquadFilter();f.type=type;f.frequency.setValueAtTime(freq,t);f.Q.value=q||1;
  const g=AC.createGain();g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+0.008);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  s.connect(f);f.connect(g);g.connect(master);s.start(t,Math.random()*1.5);s.stop(t+dur+0.05);return f;
}
function tone(freq,dur,gain,type,slide){
  const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();o.type=type||'sine';o.frequency.setValueAtTime(freq,t);if(slide)o.frequency.exponentialRampToValueAtTime(slide,t+dur);
  g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+0.01);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);o.connect(g);g.connect(master);o.start(t);o.stop(t+dur+0.05);
}
function sound(kind,arg,pan){
  if(!AC||muted)return;
  if(pan!=null&&AC.createStereoPanner){const sp=AC.createStereoPanner();sp.pan.value=pan;sp.connect(master);const keep=master;master=sp;try{sound(kind,arg);}finally{master=keep;}setTimeout(()=>{try{sp.disconnect();}catch(e){}},1500);return;}
  if(kind==='whoosh'){const f=burstNoise(0.22,'bandpass',700,1.4,0.25);f.frequency.exponentialRampToValueAtTime(2400,AC.currentTime+0.2);}
  else if(kind==='slap'){burstNoise(0.07,'bandpass',1900,0.9,0.9);tone(130,0.12,0.5,'sine',70);}
  else if(kind==='splash'){burstNoise(0.16,'bandpass',1100,0.8,0.22);}
  else if(kind==='step'){tone(58,0.16,clamp(3/arg,0.04,0.5),'sine',38);}
  else if(kind==='skitter'){for(let i=0;i<5;i++)burstNoise(0.03,'highpass',2500,0.7,0.12,i*0.045);}
  else if(kind==='hiss'){burstNoise(0.7,'highpass',3200,0.6,0.35);}
  else if(kind==='bite'){tone(90,0.4,0.7,'sawtooth',40);burstNoise(0.25,'lowpass',400,0.7,0.6);}
  else if(kind==='thunder'){burstNoise(2.2,'lowpass',140,0.6,0.9);burstNoise(0.5,'lowpass',600,0.5,0.35);}
  else if(kind==='zip'){const f=burstNoise(0.35,'bandpass',3000,2,0.12);f.frequency.exponentialRampToValueAtTime(1200,AC.currentTime+0.35);}
  else if(kind==='thud'){burstNoise(0.12,'lowpass',500,0.7,0.5);tone(80,0.1,0.25,'sine',50);}
  else if(kind==='snap'){tone(1400,0.18,0.25,'triangle',300);burstNoise(0.06,'highpass',4000,0.8,0.5);}
  else if(kind==='tick'){tone(880,0.09,0.06,'triangle');}
  else if(kind==='win'){tone(392,0.5,0.12,'triangle');setTimeout(()=>AC&&tone(523,0.7,0.12,'triangle'),180);}
}
function vibrate(p){try{if(navigator.vibrate&&!muted)navigator.vibrate(p);}catch(e){}}
function toggleMute(){muted=!muted;if(master)master.gain.value=muted?0:0.55;$('mute').textContent=muted?'静音':'声音';try{localStorage.setItem('rain-spider-muted',muted?'1':'0');}catch(e){}}

// ---------- fixed shots for checks: ?view=far|hero|hit|lunge|won ----------
function runTo(pred,maxT){const dt=1/60;let n=0;while(!pred()&&n<maxT*60){C.step(state,dt);handleEvents();advanceFx(dt);n++;}}
function advanceFx(dt){stepRain(dt);stepBits(dt);}
function setupView2(name){
  startAct2(3,7);
  const run=(pred,maxT)=>{let n=0;while(!pred()&&n<maxT*60){A2.step(st2,1/60);handleEvents2();advanceFx(1/60);n++;}};
  const hitOnce=()=>{for(let i=0;i<40&&st2.hits===0;i++){const b=A2.body(st2);A2.throwAt(st2,b.bx,b.by);handleEvents2();run(()=>st2.slippers.length===0,1);run(()=>st2.cool<=0,1);}};
  if(name==='a2crawl')run(()=>st2.phase==='crawl'&&st2.phaseT>0.6,10);
  else if(name==='a2hang')run(()=>st2.phase==='drop'&&st2.r>0.5&&Math.abs(st2.theta)>0.3,60);
  else if(name==='a2hit'){run(()=>st2.phase==='drop'&&st2.r>0.45,40);hitOnce();A2.step(st2,0.02);hitstop=0;}
  else if(name==='a2lunge')run(()=>st2.phase==='lunge'&&st2.phaseT>0.3,90);
  else if(name==='a2won'){st2.hp=1;run(()=>st2.phase==='drop'&&st2.r>0.4,40);hitOnce();run(()=>st2.phaseT>0.45,3);}
}
function setupView(name){
  vfxRand=C.rng(97);seedRain();newGame(5);started=true;$('cover').classList.add('hidden');fx.boltT=999;
  // the arcade loop: c-first (the stretch you start on, with the rule), c-plain, c-wrong (just missed one), c-<odd id>
  if(name.startsWith('c-')){startStory();trans=null;msg=null;firstHint=0;ambT=999;const n=name.slice(2);
    if(n!=='first'){cor.decisions=2;cor.count=2;cor.seg={anomaly:null,start:false};}
    if(n==='wrong'){cor.count=0;cor.mistakes=1;cor.seg={anomaly:null,start:true};say(K.wrongText('silk'),999);msg.t=1;}
    else if(K.BY_ID[n]){cor.seg.anomaly=n;rainDir=n==='rainup'?-1:1;look=K.BY_ID[n].at[0];}
    layout();look=clampLook(Q.get('look')?parseFloat(Q.get('look')):look);
    for(let i=0;i<20;i++)advanceFx(1/60);frozen=true;return;}
  if(name.startsWith('a3')){setupView3(name);for(let i=0;i<20;i++)advanceFx(1/60);fx.shake=0;fx.shx=fx.shy=0;frozen=true;return;}
  if(name.startsWith('a2')){setupView2(name);for(let i=0;i<20;i++)advanceFx(1/60);fx.shake=0;fx.shx=fx.shy=0;frozen=true;return;}
  const o=throwOrigin();
  if(name==='far'){runTo(()=>state.t>1.2,5);}
  else if(name==='hero'){runTo(()=>state.d<11.5,30);}
  else if(name==='hit'){runTo(()=>state.d<12,30);const b=C.spiderScreen(state);C.throwAt(state,b.bx,b.by,o.x,o.y);runTo(()=>state.hits>0,3);C.step(state,0.02);hitstop=0;}
  else if(name==='lunge'){runTo(()=>state.phase==='lunge'&&state.phaseT>0.3,60);}
  else if(name==='won'){state.hp=1;runTo(()=>state.d<14,30);const b=C.spiderScreen(state);C.throwAt(state,b.bx,b.by,o.x,o.y);runTo(()=>state.phase==='won'&&state.phaseT>0.35,5);}
  for(let i=0;i<20;i++)advanceFx(1/60);
  fx.shake=0;fx.shx=fx.shy=0;frozen=true;
}

// ---------- boot ----------
async function boot(){
  try{muted=localStorage.getItem('rain-spider-muted')==='1';}catch(e){}
  $('mute').textContent=muted?'静音':'声音';
  const [tall,wide,spider,lunge,slipper,hang,balconyTall,balconyWide]=await Promise.all([PLATES.tall.src,PLATES.wide.src,'assets/spider.webp','assets/spider-lunge.webp','assets/slipper.webp','assets/spider-hang.webp',PLATES.balconyTall.src,PLATES.balconyWide.src].map(load));
  Object.assign(IMG,{tall,wide,spider,lunge,slipper,hang,balconyTall,balconyWide});
  const roofImgs=await Promise.all([PLATES.roofTall.src,PLATES.roofWide.src].concat(CLOTHS.map(n=>'assets/cloth-'+n+'.webp')).map(load));
  IMG.roofTall=roofImgs[0];IMG.roofWide=roofImgs[1];CLOTHS.forEach((n,i)=>{IMG['cloth-'+n]=roofImgs[2+i];});
  try{ODD=await (await fetch('assets/odd.json')).json();}catch(e){ODD={};}
  const extra=[['pano-arcade',ARCADE.src]].concat(Object.keys(ODD).map(n=>['odd-'+n,'assets/odd-'+n+'.webp']));
  const imgs=await Promise.all(extra.map(e=>load(e[1])));extra.forEach((e,i)=>{IMG[e[0]]=imgs[i];});
  buildStatic();layout();
  newGame(1);
  window.addEventListener('resize',layout);
  canvas.addEventListener('pointerdown',onPointer,{passive:false});
  canvas.addEventListener('pointermove',ev=>{if(started&&explore&&cor)explorePointer('move',ev);});
  window.addEventListener('pointerup',ev=>{if(started&&explore&&cor)explorePointer('up',ev);});
  window.addEventListener('pointercancel',()=>{drag=null;});
  window.addEventListener('keydown',e=>{if(started&&explore&&cor&&!switching)exploreKey(e,true);});
  window.addEventListener('keyup',e=>{if(started&&explore&&cor)exploreKey(e,false);});
  window.addEventListener('blur',()=>{keyLook=0;drag=null;});
  $('start').addEventListener('click',startStory);$('again').addEventListener('click',()=>{story?startStory():start();});$('skip').addEventListener('click',start);
  $('start2').addEventListener('click',startFromAct2);$('again2').addEventListener('click',startFromAct2);
  $('start3').addEventListener('click',startFromAct3);$('again3').addEventListener('click',startFromAct3);
  $('mute').addEventListener('click',toggleMute);
  if(VIEW)setupView(VIEW);
  requestAnimationFrame(t=>{last=t;requestAnimationFrame(frame);});
  window.__PLAYTEST__.ready=true;
}
window.__PLAYTEST__={ready:false,
  snapshot:()=>explore&&cor?Object.assign({mode:'corridor',look:+look.toFixed(3),trans:!!trans},K.snapshot(cor)):act===3?(st3?A3.snapshot(st3):null):act===2?(st2?A2.snapshot(st2):null):(state?Object.assign({act:1},C.snapshot(state)):null),
  act2:seed=>{started=true;frozen=false;startAct2(3,seed);$('cover').classList.add('hidden');$('end').classList.add('hidden');},
  act3:(seed,lives)=>{started=true;frozen=false;explore=false;startAct3(lives==null?3:lives,seed);$('cover').classList.add('hidden');$('end').classList.add('hidden');},
  reset:seed=>{act=1;st2=null;switching=false;layout();newGame(seed);started=true;frozen=false;$('cover').classList.add('hidden');$('end').classList.add('hidden');},
  setSeed:n=>{newGame(n);},
  step:ms=>{const n=Math.round(ms/1000*60);for(let i=0;i<n;i++){if(act===3){A3.step(st3,1/60);handleEvents3();}else if(act===2){A2.step(st2,1/60);handleEvents2();}else{C.step(state,1/60);handleEvents();}}return window.__PLAYTEST__.snapshot();}
};
window.__rainSpider={screenText:()=>explore&&cor?corridorLine():null,get cor(){return cor;},get explore(){return explore;},
  hotspots:()=>explore&&cor?hotspots().map(h=>({kind:h.kind,id:h.id,x:Math.round(h.x),y:Math.round(h.y)})):[],backButton:()=>backBtn,forwardPill:()=>fwdPill,strip:()=>stripBox,strip3:()=>strip3Box,showLine:text=>{say(text,999);msg.t=1;},msg3:()=>msg3&&msg3.text,popScreen:()=>{const p=popNow();if(!p)return null;const g=popGeom(p.spot,1);return {spot:p.spot,x:Math.round(g.tx),y:Math.round(g.ty),r:Math.round(g.r),showing:A3.showing(st3)};},popTargets:()=>P.plate.spots.map((sp,i)=>{const g=popGeom(i,1);return {i,kind:sp.kind,x:Math.round(g.tx),y:Math.round(g.ty),r:Math.round(g.r),w:Math.round(g.w)};}),flash:()=>flash&&flash.text,flashLines:()=>flash&&{lines:[flash.text,flash.sub].concat(flash.more?[flash.more]:[]),y0:H*0.3-20,y1:H*0.3+(flash.more?64:40)},
  rainMotion:()=>{const y0=fx.rain.map(d=>d.y);stepRain(0.02);const dy=fx.rain.reduce((a,d,i)=>a+(d.y-y0[i]),0)/fx.rain.length;return {dir:rainDir,dy:Math.round(dy*100)/100};},pool,odd:()=>ODD,
  lookAt:u=>{mouseLook=false;look=clampLook(u);return look;},
  faceOdd:id=>{const a=K.BY_ID[id];if(a){mouseLook=false;keyLook=0;look=clampLook(a.at[0]);}return look;},get state(){return state;},get st2(){return st2;},get st3(){return st3;},cloths:()=>cloths.map(c=>({name:c.name,x:Math.round(c.x),top:Math.round(c.top),w:Math.round(c.cw),h:Math.round(c.ch),sw:Math.round(c.sw)})),get act(){return act;},get switching(){return switching;},get view(){return view;},get plate(){return P;},get stage(){return stage;},
  spiderScreen:()=>{if(act===2){const b=A2.body(st2),c=toScreen(b.bx,b.by);return {bx:c.x,by:c.y,rx:b.rx*stage.h,ry:b.ry*stage.h,tilt:b.tilt};}return C.spiderScreen(state);},throwOrigin};
boot().catch(e=>{document.body.insertAdjacentHTML('beforeend','<p style="position:fixed;top:40%;width:100%;text-align:center;color:#f3e6d2">载入失败，刷新试试</p>');console.error(e);});
})();
