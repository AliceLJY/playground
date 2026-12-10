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
  if(explore&&ex){layoutExplore();buildVignette();seedRain();return;}
  if(act===2){layout2();buildVignette();seedRain();return;}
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
  return {x:vfxRand()*(W+120)-60,y:anywhere?vfxRand()*H:-40-vfxRand()*80,z,v:(700+vfxRand()*500)*(0.45+z),len:(8+vfxRand()*20)*(0.4+z*1.1),a:0.07+z*0.22};
}
function stepRain(dt){
  for(const d of fx.rain){d.y+=d.v*dt;d.x-=d.v*dt*0.1;if(d.y>H+40){Object.assign(d,newDrop(false));}}
  // splashes on the road, more of them near the camera
  if(explore){const want=dt*(W*H/16000);for(let i=0;i<want;i++)fx.splash.push({x:vfxRand()*W,y:H*(0.72+vfxRand()*0.26),r:2+vfxRand()*4,t:0,life:0.3});for(const s of fx.splash)s.t+=dt;fx.splash=fx.splash.filter(s=>s.t<s.life);return;}
  if(act===2){streetSplashes(dt);for(const s of fx.splash)s.t+=dt;fx.splash=fx.splash.filter(s=>s.t<s.life);return;}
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
    for(const d of fx.rain){if(d.z<band[0]||d.z>=band[1])continue;ctx.moveTo(d.x,d.y);ctx.lineTo(d.x+d.len*0.1,d.y-d.len);a+=d.a;n++;}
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
  const fog=clamp((state.d-12)/36,0,0.55)*(story&&ex&&ex.items.torch?0.35:1);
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
function startFromAct2(){ensureAudio();explore=false;story=false;ex=null;act1Stats=null;state=null;started=true;startAct2();$('cover').classList.add('hidden');$('end').classList.add('hidden');}

// ---------- exploring the block between the fights ----------
// each place is one wide still; look = which part of it is centred (0..1 across the image).
// exits, items and clues sit at image fractions [u, v]; items carry a third number, sprite height as a fraction of the image height.
const PANOS={
  arcade:{src:'assets/pano-arcade.webp',start:0.5,exits:{corner:[0.13,0.74],alley:[0.49,0.6],stairs:[0.6,0.68]},items:{},clues:{drag:[0.4,0.85]}},
  corner:{src:'assets/pano-corner.webp',start:0.3,exits:{arcade:[0.8,0.8]},items:{},clues:{fog:[0.27,0.47]},spider:[0.215,0.585,0.1]},
  alley:{src:'assets/pano-alley.webp',start:0.45,exits:{arcade:[0.1,0.88],yard:[0.35,0.6]},items:{bag:[0.6,0.74,0.15]},clues:{web:[0.56,0.14]}},
  yard:{src:'assets/pano-yard.webp',start:0.4,exits:{alley:[0.31,0.74]},items:{torch:[0.17,0.62,0.045]},clues:{tank:[0.45,0.56]}},
  stairs:{src:'assets/pano-stairs.webp',start:0.55,exits:{arcade:[0.07,0.84],balcony:[0.66,0.66]},items:{tincture:[0.53,0.83,0.06]},clues:{gate:[0.64,0.48]}},
  balcony:{src:'assets/balcony-wide.webp',start:0.5,exits:{stairs:[0.08,0.9]},items:{},clues:{}}
};
const MAP={arcade:[0.5,0.55],corner:[0.18,0.55],alley:[0.5,0.2],yard:[0.82,0.2],stairs:[0.82,0.55],balcony:[0.82,0.88]};
const EX=window.SpiderExplore;
let explore=false,story=false,ex=null,pano=null,look=0.5,lookTarget=null,keyLook=0,trans=null,msg=null,scare=null,hintT=8,mouseLook=false,firstHint=12,drag=null,turnTo=null,edgePills=[],wExit=null;

function panoImg(node){return node==='balcony'?IMG.balconyWide:IMG['pano-'+node];}
function layoutExplore(){
  const pn=PANOS[ex.node],img=panoImg(ex.node),iw=img.width,ih=img.height;
  const zoom=W/H>1?1.32:1.0,s=Math.max(W/iw,H/ih)*zoom,pw=iw*s,ph=ih*s,oy=clamp((H-ph)/2,H-ph,0);
  pano={pn,img,pw,ph,oy};
  P={plate:{lamps:[]},img,ox:0,oy,pw,ph};
  view={cx:W/2,hy:oy+ph*0.6,f:ph*0.6,camH:CFG.camH,w:W,h:H};
  look=clampLook(look);
}
function lookRange(){const half=W/2/pano.pw;return half>=0.5?[0.5,0.5]:[half,1-half];}
function clampLook(u){const r=lookRange();return clamp(u,r[0],r[1]);}
function panoX(){return W/2-look*pano.pw;}
function spot(u,v){return {x:panoX()+u*pano.pw,y:pano.oy+v*pano.ph};}
function exitLabel(to){const locked=EX.exits(ex).find(e=>e.to===to).locked;return EX.NODES[to].name+(locked?' · 铁闸锁着':'')+(to==='alley'&&ex.flags.scared&&!ex.items.bag?' · 鞋摊':'');}
function hotspots(){
  const pn=PANOS[ex.node],out=[];
  for(const [to,uv] of Object.entries(pn.exits)){const p=spot(uv[0],uv[1]);out.push({kind:'exit',id:to,x:p.x,y:p.y,label:exitLabel(to)});}
  for(const id of EX.itemsHere(ex)){const uv=pn.items[id];if(!uv)continue;const p=spot(uv[0],uv[1]);out.push({kind:'item',id,x:p.x,y:p.y,h:uv[2]*pano.ph,label:EX.ITEMS[id].name});}
  for(const id of EX.cluesHere(ex)){const uv=pn.clues[id];if(!uv)continue;const p=spot(uv[0],uv[1]);out.push({kind:'clue',id,x:p.x,y:p.y,label:'看看',read:!!ex.clues[id]});}
  return out;
}
function centred(kinds){
  let best=null,bd=Infinity;
  for(const h of hotspots()){if(!kinds.includes(h.kind))continue;const d=Math.abs(h.x-W/2);if(d<W*0.3&&d<bd){bd=d;best=h;}}
  return best;
}
function say(text,dur){msg={text,t:0,dur:dur||3.2};}
function startStory(){
  ensureAudio();story=true;explore=true;act=1;st2=null;act1Stats=null;switching=false;started=true;
  ex=EX.create();look=PANOS.arcade.start;trans={phase:'in',t:0,dur:0.8};scare=null;firstHint=12;hintT=6;
  fx.landed=[];fx.falling=[];fx.bits=[];fx.words=[];state=null;
  layout();say('雨夜，骑楼廊下。远处有窸窣声。',3.5);
  $('cover').classList.add('hidden');$('end').classList.add('hidden');
}
function goExit(to,from){
  if(trans)return;
  const ok=EX.exits(ex).find(e=>e.to===to);if(!ok)return;
  if(ok.locked){EX.go(ex,to);handleExplore();return;}
  const p=from||(PANOS[ex.node].exits[to]?spot(...PANOS[ex.node].exits[to]):{x:W/2,y:H*0.6});
  trans={phase:'out',t:0,dur:0.45,to,fx:p.x,fy:p.y};sound('step',6);firstHint=0;
}
function interact(h){
  if(!h)return;
  if(h.kind==='exit')goExit(h.id,h);
  else if(h.kind==='item'){EX.pickup(ex,h.id);handleExplore();}
  else if(h.kind==='clue'){EX.readClue(ex,h.id);handleExplore();}
}
function handleExplore(){
  for(const e of EX.drainEvents(ex)){
    if(e.type==='arrive'){look=PANOS[e.node].start;layout();say(EX.NODES[e.node].name,1.6);}
    else if(e.type==='locked'){say(e.text,3.2);sound('thud');}
    else if(e.type==='scare'){scare={t:0};sound('hiss');setTimeout(()=>say(e.text,4),900);}
    else if(e.type==='pickup'){sound('win');say('捡到'+e.name+'。'+e.text,3.6);const it=PANOS[ex.node].items[e.id];if(it){const p=spot(it[0],it[1]);burst(p.x,p.y,0.8,14,'rgba(255,230,180,0.9)');}}
    else if(e.type==='clue'){say(e.text,3.6);}
    else if(e.type==='duel'){startDuel(e.act);}
    else if(e.type==='gateOpen'){setTimeout(()=>say(e.text,4.5),300);}
  }
}
function startDuel(n){
  switching=true;
  const card=$('actcard');card.querySelector('h1').textContent=n===1?'街口 · 第一场':'二楼阳台 · 第二场';
  card.querySelector('p').textContent=n===1?'它从雾里爬出来了。':'它没走。它就吊在对面的屋檐下。';
  setTimeout(()=>{card.classList.remove('hidden');sound('hiss');},500);
  setTimeout(()=>{
    explore=false;pending=null;hitstop=0;fx.landed=[];fx.falling=[];fx.bits=[];fx.words=[];
    if(n===1){act=1;layout();newGame();state.lives=ex.lives;}
    else{act1Stats=act1Stats||{t:0,throws:0,hits:0};startAct2(ex.lives);}
  },1800);
  setTimeout(()=>{card.classList.add('hidden');switching=false;},3200);
}
function backToExplore(){
  // act one won in the story: the spider climbs away, the gate opens, back on the street corner
  act1Stats={t:state.t,throws:state.throws,hits:state.hits};
  EX.winDuel(ex,1,state.lives);
  switching=true;trans={phase:'in',t:0,dur:0.9};
  setTimeout(()=>{explore=true;layout();handleExplore();switching=false;hintT=4;},700);
}
function stepExplore(dt){
  if(msg){msg.t+=dt;if(msg.t>msg.dur)msg=null;}
  if(scare){scare.t+=dt;if(scare.t>3)scare=null;}
  if(firstHint>0)firstHint-=dt;
  if(turnTo!=null){look=clampLook(look+(turnTo-look)*Math.min(1,dt*6));if(Math.abs(turnTo-look)<0.003||clampLook(turnTo)===look&&Math.abs(clampLook(turnTo)-look)<0.003)turnTo=null;}
  else if(keyLook)look=clampLook(look+keyLook*dt*0.35);
  else if(mouseLook&&lookTarget!=null)look=clampLook(look+(lookTarget-look)*Math.min(1,dt*5));
  if(trans){trans.t+=dt;
    if(trans.phase==='out'&&trans.t>=trans.dur){EX.go(ex,trans.to);trans={phase:'in',t:0,dur:0.4};handleExplore();}
    else if(trans.phase==='in'&&trans.t>=trans.dur)trans=null;}
  // a sound from the direction to go, written on screen too so it works with the sound off
  hintT-=dt;
  if(hintT<=0&&!trans&&!switching){
    hintT=9+vfxRand()*5;const hop=EX.goal(ex)==='alley'?null:EX.nextHop(ex);
    if(hop&&PANOS[ex.node].exits[hop]){
      const p=spot(...PANOS[ex.node].exits[hop]),dx=clamp((p.x-W/2)/(W/2),-1,1);
      sound('skitter',null,dx);
      if(!msg)say('窸窣声从'+(dx<-0.3?'左边':dx>0.3?'右边':'前面')+'传来。',2.4);
    }
  }
}
function drawSpot(h,t){
  const near=Math.abs(h.x-W/2)<W*0.3,pulse=0.5+0.5*Math.sin(t*3.2+h.x*0.01);
  ctx.save();
  if(h.kind==='exit'&&(h.x<8||h.x>W-8)){
    // off to one side: a pill at the screen edge pointing the way; tapping it turns you round
    const left=h.x<8,text=left?'‹ '+h.label:h.label+' ›',y=clamp(h.y,safeTop+90,H-190);
    ctx.font='600 13px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';const w=ctx.measureText(text).width+18,x=left?8+w/2:W-8-w/2;
    pill(text,x,y,0.6+0.3*pulse);edgePills.push({id:h.id,x0:x-w/2-6,x1:x+w/2+6,y0:y-22,y1:y+22});ctx.restore();return;
  }
  if(h.kind==='exit'){
    const locked=/锁着/.test(h.label),a=locked?0.45:0.75+0.25*pulse;
    ctx.globalAlpha=a;ctx.fillStyle='rgba(255,226,170,0.9)';ctx.strokeStyle='rgba(0,0,0,0.5)';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(h.x,h.y-16);ctx.lineTo(h.x+15,h.y+4);ctx.lineTo(h.x+6,h.y+4);ctx.lineTo(h.x+6,h.y+16);ctx.lineTo(h.x-6,h.y+16);ctx.lineTo(h.x-6,h.y+4);ctx.lineTo(h.x-15,h.y+4);ctx.closePath();ctx.stroke();ctx.fill();
    const isW=wExit&&wExit.id===h.id&&!locked&&W>H;
    pill(h.label+(isW?'  W':''),h.x,h.y-30,locked?0.55:near?1:0.75);
  }else if(h.kind==='item'){
    const img=IMG['item-'+h.id],hh=h.h,ww=hh*img.width/img.height;
    const sg=ctx.createRadialGradient(h.x,h.y,0,h.x,h.y,ww*0.6);sg.addColorStop(0,'rgba(0,0,0,0.45)');sg.addColorStop(1,'rgba(0,0,0,0)');
    ctx.save();ctx.translate(h.x,h.y);ctx.scale(1,0.25);ctx.translate(-h.x,-h.y);ctx.fillStyle=sg;ctx.fillRect(h.x-ww,h.y-ww,ww*2,ww*2);ctx.restore();
    ctx.drawImage(img,h.x-ww/2,h.y-hh*0.95,ww,hh);
    ctx.globalCompositeOperation='lighter';ctx.globalAlpha=0.25+0.35*pulse;
    const g=ctx.createRadialGradient(h.x,h.y-hh*0.5,0,h.x,h.y-hh*0.5,hh*0.9);g.addColorStop(0,'rgba(255,220,150,0.5)');g.addColorStop(1,'rgba(255,220,150,0)');ctx.fillStyle=g;ctx.fillRect(h.x-hh,h.y-hh*1.5,hh*2,hh*2);
    ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
    if(near)pill(h.label+' · 点一下捡起',h.x,h.y-hh-14,1);
  }else{
    const r=10+3*pulse;ctx.globalAlpha=h.read?0.35:0.85;ctx.strokeStyle='rgba(255,236,200,0.9)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(h.x,h.y,r,0,6.283);ctx.stroke();
    ctx.font='700 13px -apple-system,"PingFang SC",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='rgba(255,236,200,0.95)';ctx.fillText('?',h.x,h.y+1);
    if(near&&!h.read)pill('看看',h.x,h.y-24,0.9);
  }
  ctx.restore();
}
function pill(text,x,y,a){
  ctx.save();ctx.globalAlpha=a;ctx.font='600 13px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  const w=ctx.measureText(text).width+18;x=clamp(x,w/2+6,W-w/2-6);
  ctx.fillStyle='rgba(12,9,6,0.7)';ctx.beginPath();ctx.roundRect(x-w/2,y-12,w,24,12);ctx.fill();
  ctx.fillStyle='rgba(255,232,196,0.95)';ctx.fillText(text,x,y+1);ctx.restore();
}
function drawScare(t){
  const sp=PANOS.corner.spider;if(!scare||!sp)return;
  const k=scare.t<0.6?scare.t/0.6:scare.t<2?1:Math.max(0,1-(scare.t-2)),p=spot(sp[0],sp[1]),h=sp[2]*pano.ph,img=IMG.spider,w=h*img.width/img.height;
  lctx.setTransform(DPR,0,0,DPR,0,0);lctx.clearRect(0,0,W,H);
  drawStrips(lctx,img,p.x+Math.sin(scare.t*1.3)*w*0.1,p.y,w,h,scare.t*7,1);
  lctx.globalCompositeOperation='source-atop';lctx.fillStyle='rgba('+FOG+',0.45)';lctx.fillRect(p.x-w,p.y-h*2,w*2,h*3);lctx.globalCompositeOperation='source-over';
  ctx.save();ctx.globalAlpha=k*0.85;ctx.drawImage(layer,0,0,W,H);ctx.restore();
}
function drawExploreScene(t){
  let z=1,fxp=W/2,fyp=H/2;
  if(trans&&trans.phase==='out'){const k=smooth(0,1,trans.t/trans.dur);z=1+0.6*k;fxp=trans.fx;fyp=trans.fy;}
  ctx.save();ctx.translate(fxp,fyp);ctx.scale(z,z);ctx.translate(-fxp,-fyp);
  const ox=panoX();ctx.drawImage(pano.img,ox,pano.oy,pano.pw,pano.ph);
  if(fx.bolt>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=fx.bolt*0.3;ctx.drawImage(pano.img,ox,pano.oy,pano.pw,pano.ph);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';}
  drawRain(0,0.5);drawSplashes();
  if(ex.node==='corner')drawScare(t);
  edgePills=[];wExit=centred(['exit']);
  if(!trans)for(const h of hotspots())drawSpot(h,t);
  drawBits();drawRain(0.5,1.01);
  ctx.restore();
}
function drawExploreHud(){
  const top=safeTop+14;
  ctx.textAlign='left';ctx.textBaseline='middle';ctx.font='16px -apple-system,sans-serif';
  for(let i=0;i<Math.max(CFG.lives,ex.lives);i++){ctx.fillStyle=i<ex.lives?'rgba(255,92,72,0.95)':'rgba(255,255,255,0.18)';ctx.fillText('♥',14+i*20,top+6);}
  ctx.textAlign='center';ctx.font='700 16px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';ctx.fillStyle='rgba(255,232,196,0.95)';
  ctx.fillText(EX.NODES[ex.node].name,W/2,top+6);
  ctx.font='12px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';ctx.fillStyle='rgba(240,222,196,0.7)';ctx.fillText(EX.objective(ex),W/2,top+26);
  // items found, bottom right
  const ids=['bag','torch','tincture'],bs=38,by=H-bs-12-(parseFloat(getComputedStyle($('safe')).paddingBottom)||0);
  ids.forEach((id,i)=>{const x=W-12-(ids.length-i)*(bs+6);ctx.fillStyle='rgba(10,8,6,0.55)';ctx.beginPath();ctx.roundRect(x,by,bs,bs,8);ctx.fill();
    const img=IMG['item-'+id],hh=bs*0.8,ww=Math.min(bs*0.85,hh*img.width/img.height),h2=ww*img.height/img.width;ctx.globalAlpha=ex.items[id]?1:0.18;ctx.drawImage(img,x+(bs-ww)/2,by+(bs-h2)/2,ww,h2);ctx.globalAlpha=1;});
  // map, bottom left
  const mw=92,mh=66,mx=12,my=by+bs-mh;
  ctx.fillStyle='rgba(10,8,6,0.55)';ctx.beginPath();ctx.roundRect(mx,my,mw,mh,8);ctx.fill();
  const pt=n=>[mx+8+MAP[n][0]*(mw-16),my+8+MAP[n][1]*(mh-16)];
  ctx.strokeStyle='rgba(255,230,190,0.3)';ctx.lineWidth=1.5;
  for(const [a,list] of Object.entries(EX.EXITS))for(const e of list){if(a>e.to)continue;const p=pt(a),q=pt(e.to);ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke();}
  for(const n of Object.keys(MAP)){const p=pt(n),cur=n===ex.node,seen=ex.visited.includes(n);ctx.fillStyle=cur?'#ffb25a':seen?'rgba(255,230,190,0.8)':'rgba(255,230,190,0.25)';ctx.beginPath();ctx.arc(p[0],p[1],cur?5:3.5,0,6.283);ctx.fill();}
  // message and first-time hint
  const gd=EX.guide(ex);
  const line=msg?msg.text:gd?gd:(firstHint>0?(W>H?'移动鼠标看四周 · 点箭头或按 W 前进 · S 后退 · 点亮光处捡东西':'手指拖动看四周 · 点地上的箭头往前走'):null);
  if(line){const a=msg?clamp(Math.min(msg.t*4,(msg.dur-msg.t)*2),0,1):gd?0.92:0.8;ctx.save();ctx.globalAlpha=a;ctx.font='15px -apple-system,"PingFang SC","Noto Sans SC",sans-serif';
    const maxW=Math.min(W-40,520),lines=wrap(line,maxW);const lh=22,bh=lines.length*lh+16,y0=my-14-bh;
    ctx.fillStyle='rgba(10,8,6,0.72)';ctx.beginPath();ctx.roundRect(W/2-maxW/2-10,y0,maxW+20,bh,12);ctx.fill();
    ctx.fillStyle='rgba(255,236,206,0.96)';ctx.textAlign='center';lines.forEach((l,i)=>ctx.fillText(l,W/2,y0+8+lh/2+i*lh));ctx.restore();}
  ctx.textBaseline='alphabetic';
}
function wrap(text,maxW){const out=[];let cur='';for(const ch of text){if(ctx.measureText(cur+ch).width>maxW&&cur){out.push(cur);cur=ch;}else cur+=ch;}if(cur)out.push(cur);return out;}
function exploreKey(e,down){
  const k=e.key.toLowerCase();
  if(k==='a'||k==='arrowleft'||k==='d'||k==='arrowright')turnTo=null;
  if(k==='a'||k==='arrowleft'){keyLook=down?-1:(keyLook<0?0:keyLook);mouseLook=false;e.preventDefault();}
  else if(k==='d'||k==='arrowright'){keyLook=down?1:(keyLook>0?0:keyLook);mouseLook=false;e.preventDefault();}
  else if(down&&(k==='w'||k==='arrowup')){const h=centred(['exit']);if(h)goExit(h.id,h);else say('转过去对着路口，再往前走。',2);e.preventDefault();}
  else if(down&&(k==='s'||k==='arrowdown')){if(ex.prev&&PANOS[ex.node].exits[ex.prev])goExit(ex.prev);else{const back=Object.keys(PANOS[ex.node].exits)[0];goExit(back);}e.preventDefault();}
  else if(down&&(k==='e'||k===' ')){interact(centred(['item','clue']));e.preventDefault();}
}
function explorePointer(type,ev){
  const r=canvas.getBoundingClientRect(),x=ev.clientX-r.left,y=ev.clientY-r.top;
  if(type==='down'){drag={x0:x,x,moved:0,touch:ev.pointerType!=='mouse'};return;}
  if(type==='move'){
    if(ev.pointerType==='mouse'&&!drag&&turnTo==null){const rg=lookRange();lookTarget=rg[0]+(x/W)*(rg[1]-rg[0]);mouseLook=true;return;}
    if(drag){const dx=x-drag.x;drag.x=x;drag.moved+=Math.abs(dx);if(drag.touch){look=clampLook(look-dx/pano.pw);firstHint=Math.min(firstHint,4);}}
    return;
  }
  if(type==='up'&&drag){
    const tap=drag.moved<10;drag=null;if(!tap||trans||switching)return;
    const ep=edgePills.find(e=>x>=e.x0&&x<=e.x1&&y>=e.y0&&y<=e.y1);
    if(ep){const uv=PANOS[ex.node].exits[ep.id];turnTo=clampLook(uv[0]);mouseLook=false;return;}
    let best=null,bd=Infinity;for(const h of hotspots()){const d=Math.hypot(h.x-x,(h.y-(h.kind==='item'?h.h*0.45:0))-y);if(d<Math.max(44,h.kind==='item'?h.h*0.6:0)&&d<bd){bd=d;best=h;}}
    interact(best);
  }
}

// ---------- frame ----------
function draw(t){
  ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle='#0b0907';ctx.fillRect(0,0,W,H);
  if(explore&&ex){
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
  const curS=act===2?st2:state;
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
    if(state.over){if(state.phase==='won'){if(story)backToExplore();else toAct2();}else endGame();}
  }else if(started&&act===2&&st2&&!st2.over&&!switching){
    if(hitstop>0)hitstop-=dt;else{A2.step(st2,dt);}
    if(pending&&st2.cool<=0){const q=toStage(pending.x,pending.y);A2.throwAt(st2,q.x,q.y);pending=null;}
    handleEvents2();
    if(st2.over)endGame();
  }
  if(started&&explore&&ex)stepExplore(dt);
  stepRain(dt);stepWeather(dt);stepBits(dt);
  fx.shake=Math.max(0,fx.shake-dt*28);fx.shx=(vfxRand()*2-1)*fx.shake;fx.shy=(vfxRand()*2-1)*fx.shake;
  fx.red=Math.max(0,fx.red-dt*1.1);
}

// ---------- flow ----------
function newGame(seed){pending=null;state=C.create(seed==null?(Date.now()&0xffff):seed,view);C.setView(state,view);fx.landed=[];fx.bits=[];fx.words=[];hitstop=0;}
function start(){
  ensureAudio();explore=false;story=false;ex=null;act=1;st2=null;act1Stats=null;switching=false;layout();newGame();started=true;$('cover').classList.add('hidden');$('end').classList.add('hidden');
}
function endGame(){
  const a1=act===2?act1Stats:(state?{t:state.t,throws:state.throws,hits:state.hits}:null),a2=act===2?{t:st2.t,throws:st2.throws,hits:st2.hits}:null;
  const tot={t:0,throws:0,hits:0};for(const a of [a1,a2])if(a){tot.t+=a.t;tot.throws+=a.throws;tot.hits+=a.hits;}
  const won=act===2&&st2.phase==='won',acc=tot.throws?Math.round(100*tot.hits/tot.throws):0;
  $('endTitle').textContent=won?'蛛丝断了':'被它扑倒了';
  $('endLine').textContent=won?'它摔回街上，一路逃进了雾里。':act===2?'它荡过来之前，先算好它会荡到哪儿。':'下次趁它还在雾里，就先砸它。';
  $('endStats').textContent='用时 '+tot.t.toFixed(1)+' 秒 · 扔了 '+tot.throws+' 只拖鞋 · 砸中 '+acc+'%'+(story&&ex?' · 找到 '+Object.keys(ex.items).length+'/3 样东西':'');
  if(story&&ex){if(won)EX.winDuel(ex,2,st2.lives);else EX.loseDuel(ex);}
  $('again2').hidden=act!==2;
  setTimeout(()=>$('end').classList.remove('hidden'),won?400:500);
}
function onPointer(ev){
  if(started&&explore&&ex){if(!switching)explorePointer('down',ev);return;}
  if(!started||switching)return;
  const r=canvas.getBoundingClientRect(),o=throwOrigin();
  const x=ev.clientX-r.left,y=ev.clientY-r.top;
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
  if(name.startsWith('x-')){startStory();trans=null;msg=null;firstHint=0;hintT=999;const n=name.slice(2);
    if(n!=='arcade'){if(n==='balcony'){EX.winDuel(ex,1,3);}ex.node=n;ex.visited.push(n);look=PANOS[n].start;layout();}
    if(n==='corner'){scare={t:1.2};}
    if(Q.get('look'))look=clampLook(parseFloat(Q.get('look')));
    for(let i=0;i<20;i++)advanceFx(1/60);frozen=true;return;}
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
  const extra=['arcade','corner','alley','yard','stairs'].map(n=>['pano-'+n,PANOS[n].src]).concat(['bag','torch','tincture'].map(n=>['item-'+n,'assets/item-'+n+'.webp']));
  const imgs=await Promise.all(extra.map(e=>load(e[1])));extra.forEach((e,i)=>{IMG[e[0]]=imgs[i];});
  buildStatic();layout();
  newGame(1);
  window.addEventListener('resize',layout);
  canvas.addEventListener('pointerdown',onPointer,{passive:false});
  canvas.addEventListener('pointermove',ev=>{if(started&&explore&&ex)explorePointer('move',ev);});
  window.addEventListener('pointerup',ev=>{if(started&&explore&&ex)explorePointer('up',ev);});
  window.addEventListener('pointercancel',()=>{drag=null;});
  window.addEventListener('keydown',e=>{if(started&&explore&&ex&&!switching)exploreKey(e,true);});
  window.addEventListener('keyup',e=>{if(started&&explore&&ex)exploreKey(e,false);});
  window.addEventListener('blur',()=>{keyLook=0;drag=null;});
  $('start').addEventListener('click',startStory);$('again').addEventListener('click',()=>{story?startStory():start();});$('skip').addEventListener('click',start);
  $('start2').addEventListener('click',startFromAct2);$('again2').addEventListener('click',startFromAct2);
  $('mute').addEventListener('click',toggleMute);
  if(VIEW)setupView(VIEW);
  requestAnimationFrame(t=>{last=t;requestAnimationFrame(frame);});
  window.__PLAYTEST__.ready=true;
}
window.__PLAYTEST__={ready:false,
  snapshot:()=>explore&&ex?Object.assign({mode:'explore',look:+look.toFixed(3),trans:!!trans},EX.snapshot(ex)):act===2?(st2?A2.snapshot(st2):null):(state?Object.assign({act:1},C.snapshot(state)):null),
  act2:seed=>{started=true;frozen=false;startAct2(3,seed);$('cover').classList.add('hidden');$('end').classList.add('hidden');},
  reset:seed=>{act=1;st2=null;switching=false;layout();newGame(seed);started=true;frozen=false;$('cover').classList.add('hidden');$('end').classList.add('hidden');},
  setSeed:n=>{newGame(n);},
  step:ms=>{const n=Math.round(ms/1000*60);for(let i=0;i<n;i++){if(act===2){A2.step(st2,1/60);handleEvents2();}else{C.step(state,1/60);handleEvents();}}return window.__PLAYTEST__.snapshot();}
};
window.__rainSpider={screenText:()=>explore&&ex?(msg?msg.text:EX.guide(ex)||null):null,get ex(){return ex;},get explore(){return explore;},hotspots:()=>explore&&ex?hotspots().map(h=>({kind:h.kind,id:h.id,x:Math.round(h.x),y:Math.round(h.y),h:h.h?Math.round(h.h):0})):[],
  lookAt:u=>{mouseLook=false;look=clampLook(u);return look;},
  face:id=>{const pn=PANOS[ex.node],uv=pn.exits[id]||pn.items[id]||pn.clues[id];if(uv){mouseLook=false;keyLook=0;look=clampLook(uv[0]);}return look;},get state(){return state;},get st2(){return st2;},get act(){return act;},get switching(){return switching;},get view(){return view;},get plate(){return P;},get stage(){return stage;},
  spiderScreen:()=>{if(act===2){const b=A2.body(st2),c=toScreen(b.bx,b.by);return {bx:c.x,by:c.y,rx:b.rx*stage.h,ry:b.ry*stage.h,tilt:b.tilt};}return C.spiderScreen(state);},throwOrigin};
boot().catch(e=>{document.body.insertAdjacentHTML('beforeend','<p style="position:fixed;top:40%;width:100%;text-align:center;color:#f3e6d2">载入失败，刷新试试</p>');console.error(e);});
})();
