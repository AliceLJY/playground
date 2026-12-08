// 猫猫不想洗澡 game (folder sanhua-bath). The cat is two full-body pictures (dry, soaked) blended cell by cell from the bath
// state in core.js, plus code-drawn dust and foam, plus a swappable head on top. The tub, water, tools and all the
// water are drawn in Canvas 2D. Numbers are in SPEC.md.
(function(){
'use strict';
const C=window.BathCore,CATS=window.BathCats||{},LIST=window.BathCatList.filter(c=>CATS[c.id]);   // only cats whose pictures are in
let CAT=LIST.find(c=>c.id===new URLSearchParams(location.search).get('cat'))||LIST[0],D=CATS[CAT.id];
const qs=new URLSearchParams(location.search);
const VIEW=qs.get('view')||'';
let seed=Number(qs.get('seed'))||7;
const $=id=>document.getElementById(id);
const bg=$('bg'),cv=$('main');
// name her at once: with ?cat= in the address the label must not read another cat's name while her pictures are still loading
$('moodName').textContent=CAT.name+'的耐心';if(qs.get('cat'))document.title=CAT.name+'不想洗澡';
const bx=bg.getContext('2d'),c=cv.getContext('2d');
if(!c){$('nocv').hidden=false;return;}
const PW=D.w,PH=D.h,GW=C.GW,GH=C.GH;   // every cat is cut to the same size (tools/prep_assets.py)
// iOS Safari before 16 has no roundRect; a plain rounded path is enough for the bottles, the dryer and the bubbles
if(!CanvasRenderingContext2D.prototype.roundRect)CanvasRenderingContext2D.prototype.roundRect=function(x,y,w,h,r){r=Math.min(r,w/2,h/2);
  this.moveTo(x+r,y);this.arcTo(x+w,y,x+w,y+h,r);this.arcTo(x+w,y+h,x,y+h,r);this.arcTo(x,y+h,x,y,r);this.arcTo(x,y,x+w,y,r);this.closePath();};
const STEP_TOOL=['shower','sponge','shower','dryer'];
const STEP_HINT=['用花洒把她冲湿，别冲脸','拿浴球在湿毛上搓出泡泡，把灰搓下来','用花洒从上往下冲干净','用吹风机把毛吹干'];
const HEADS=['calm','annoyed','hiss','comfy','shock'];
let DPR=Math.min(2,window.devicePixelRatio||1),VW=0,VH=0,cw=0,ch=0,ox=0,oy=0;
let S=null,stepSel=0,frozen=false,viewDone=!VIEW,started=false,autoplay=false,bot=null,endShown=false,endTimer=-1;
const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);};
const lerp=(a,b,t)=>a+(b-a)*t;
let rnd=C.rng(seed*31+5);

// ---------- pictures (per cat, loaded when she is picked) ----------
let IM={};const IMC={};
// picture versions for the browser cache: bump a cat's entry when her pictures are redrawn
const IMGV={meiduan:'20261206e'},imgV=id=>IMGV[id]||'20261206b';
function loadCat(id){
  const d=CATS[id],list=['dry','wet'].concat(HEADS.filter(h=>d.heads[h]).map(h=>'head-'+h));
  IMC[id]=IMC[id]||{};const cache=IMC[id];
  return Promise.all(list.map(n=>cache[n]?Promise.resolve():new Promise((ok,no)=>{const im=new Image();im.onload=()=>{cache[n]=im;ok();};im.onerror=no;im.src=`assets/${id}/${n}.webp?v=${imgV(id)}`;}))).then(()=>{IM=cache;});
}
const mk=(w,h)=>{const e=document.createElement('canvas');e.width=w;e.height=h;return e;};
const comp=mk(PW,PH),cc=comp.getContext('2d');
const tmp=mk(PW,PH),tc=tmp.getContext('2d');
const maskC=mk(GW,GH),mc=maskC.getContext('2d'),maskD=mc.createImageData(GW,GH);
let dustTex,foamTex,foamDirtTex;
function makeTextures(){
  const r=C.rng(99);
  // dust: a grey-brown film, specks, lint and a few strands of cobweb
  dustTex=mk(PW,PH);let x=dustTex.getContext('2d');
  // patchy film: many soft blotches rather than one flat sheet
  for(let i=0;i<260;i++){const R=20+r()*70,px=r()*PW,py=r()*PH,g=x.createRadialGradient(px,py,0,px,py,R);
    g.addColorStop(0,`rgba(112,98,80,${0.22+r()*0.2})`);g.addColorStop(1,'rgba(112,98,80,0)');x.fillStyle=g;x.fillRect(px-R,py-R,R*2,R*2);}
  for(let i=0;i<2600;i++){const a=0.25+r()*0.5;x.fillStyle=r()<0.5?`rgba(74,64,52,${a})`:`rgba(160,150,135,${a})`;const s=0.8+r()*2.4;x.beginPath();x.arc(r()*PW,r()*PH,s,0,7);x.fill();}
  x.lineCap='round';
  for(let i=0;i<160;i++){x.strokeStyle=`rgba(${190+r()*40|0},${185+r()*40|0},${175+r()*40|0},${0.35+r()*0.4})`;x.lineWidth=0.7+r()*1.2;
    let px=r()*PW,py=r()*PH;x.beginPath();x.moveTo(px,py);for(let k=0;k<4;k++){px+=(r()-0.5)*26;py+=(r()-0.5)*26;x.lineTo(px,py);}x.stroke();}
  // foam: a dense bed of bubbles, white with blue-grey rims and a highlight each
  foamTex=mk(PW,PH);x=foamTex.getContext('2d');paintFoam(x,r,[252,252,248],[205,214,226]);
  foamDirtTex=mk(PW,PH);x=foamDirtTex.getContext('2d');paintFoam(x,C.rng(7),[168,150,124],[120,104,84]);
}
function paintFoam(x,r,base,rim){
  // a see-through bed so that where the foam thins out, single bubbles are what is left (a bubbly edge, not a fade)
  x.fillStyle=`rgba(${base},0.5)`;x.fillRect(0,0,PW,PH);
  for(let i=0;i<5200;i++){
    const R=2+Math.pow(r(),2.2)*15,px=r()*PW,py=r()*PH;
    const g=x.createRadialGradient(px-R*0.3,py-R*0.35,R*0.1,px,py,R);
    g.addColorStop(0,`rgba(255,255,255,0.95)`);g.addColorStop(0.7,`rgba(${base},0.9)`);g.addColorStop(1,`rgba(${rim},0.95)`);
    x.fillStyle=g;x.beginPath();x.arc(px,py,R,0,7);x.fill();
    if(R>6&&r()<0.5){x.fillStyle='rgba(255,255,255,0.95)';x.beginPath();x.arc(px-R*0.38,py-R*0.4,R*0.18,0,7);x.fill();}
  }
}

// ---------- composite the cat from the state grid (only when the state changed) ----------
let compVersion=-1;
function maskTo(fn){
  const d=maskD.data;
  for(let k=0;k<GW*GH;k++){const a=fn(k);d[k*4]=d[k*4+1]=d[k*4+2]=255;d[k*4+3]=Math.max(0,Math.min(255,a*255));}
  mc.putImageData(maskD,0,0);
  tc.globalCompositeOperation='source-over';tc.clearRect(0,0,PW,PH);tc.imageSmoothingEnabled=true;
  tc.drawImage(maskC,0,0,PW,PH);tc.globalCompositeOperation='source-in';
}
function composite(){
  const w=k=>smooth(0.25,0.75,S.wet[k]),f=k=>smooth(0.2,0.7,S.fluff[k]);
  cc.globalCompositeOperation='source-over';cc.clearRect(0,0,PW,PH);
  maskTo(k=>(1-w(k))*(1-f(k)));tc.drawImage(IM.dry,0,0);cc.drawImage(tmp,0,0);
  maskTo(k=>w(k)*(1-f(k)));tc.drawImage(IM.wet,0,0);cc.drawImage(tmp,0,0);
  // blown dry = her own dry coat again, clean (12-06: a wet cat is thin, a dried one is her normal size, not a ball)
  maskTo(k=>f(k));tc.drawImage(IM.dry,0,0);cc.drawImage(tmp,0,0);
  // dust only sits on fur: drawn "atop" what is already there
  maskTo(k=>smooth(0.05,0.6,S.dust[k]));tc.drawImage(dustTex,0,0);
  cc.globalCompositeOperation='source-atop';cc.drawImage(tmp,0,0);cc.globalCompositeOperation='source-over';
  maskTo(k=>smooth(0.06,0.42,S.foam[k]));tc.drawImage(foamTex,0,0);cc.drawImage(tmp,0,0);
  maskTo(k=>smooth(0.06,0.42,S.foam[k])*smooth(0.05,0.8,S.fd[k])*0.9);tc.drawImage(foamDirtTex,0,0);cc.drawImage(tmp,0,0);
  tc.globalCompositeOperation='source-over';
  compVersion=S.version;
}

// ---------- layout ----------
let tub={};
function layout(){
  VW=window.innerWidth;VH=window.innerHeight;DPR=Math.min(2,window.devicePixelRatio||1);
  for(const e of [bg,cv]){e.width=Math.round(VW*DPR);e.height=Math.round(VH*DPR);e.style.width=VW+'px';e.style.height=VH+'px';}
  const uiBottom=Math.max(96,VH*0.13)+40,top=Math.max(48,VH*0.07);
  // the tub reaches ~3% below the picture; the ears start ~4% into it
  cw=Math.min(VW*0.92,(VH-uiBottom-top)/1.0*D.aspect,560);ch=cw/D.aspect;
  ox=(VW-cw)/2;oy=VH-uiBottom-ch*1.0;
  if(oy<top-ch*0.04)oy=top-ch*0.04;
  const wy=oy+ch*D.waterY;
  tub={x:ox+cw/2,rimY:wy-ch*0.035,TW:cw*0.53,TR:cw*0.12,wy,WX:cw*0.53*0.94,WR:cw*0.12*0.88};
  tub.botY=tub.rimY+ch*0.34;tub.BX=tub.TW*0.86;tub.BR=tub.TR*0.85;
  drawBg();
}
function drawBg(){
  const x=bx;x.setTransform(DPR,0,0,DPR,0,0);
  const floorY=tub.botY-ch*0.06;
  // tiled wall
  x.fillStyle='#f3ede3';x.fillRect(0,0,VW,floorY);
  const T=Math.max(40,Math.min(64,VW/8));
  x.strokeStyle='#dcd2c2';x.lineWidth=1.5;
  for(let yy=floorY;yy>-T;yy-=T){x.beginPath();x.moveTo(0,yy);x.lineTo(VW,yy);x.stroke();}
  for(let xx=(VW/2)%T;xx<VW;xx+=T){x.beginPath();x.moveTo(xx,0);x.lineTo(xx,floorY);x.stroke();}
  // a warm light from the upper left
  const g=x.createRadialGradient(VW*0.15,-VH*0.05,10,VW*0.2,0,VH*0.9);g.addColorStop(0,'rgba(255,236,200,0.55)');g.addColorStop(1,'rgba(255,236,200,0)');
  x.fillStyle=g;x.fillRect(0,0,VW,floorY);
  // floor
  const fg=x.createLinearGradient(0,floorY,0,VH);fg.addColorStop(0,'#d6c3a6');fg.addColorStop(1,'#bfa67f');
  x.fillStyle=fg;x.fillRect(0,floorY,VW,VH-floorY);
  x.fillStyle='rgba(90,70,45,0.18)';x.fillRect(0,floorY,VW,3);
  // a shelf with two bottles and a rubber duck on the floor
  const sy=Math.max(oy+ch*0.12,64);const sx=VW>ch*1.2?ox-cw*0.42:ox+cw*0.84;
  if(sx>8&&sx+90<VW+40){
    x.fillStyle='#c9b08b';x.fillRect(sx-8,sy,110,8);
    bottle(x,sx+8,sy,26,62,'#8fc7c0');bottle(x,sx+44,sy,22,50,'#f1b6a2');
  }
  // soft shadow under the tub
  x.fillStyle='rgba(70,50,30,0.22)';x.beginPath();x.ellipse(tub.x,tub.botY+4,tub.BX*1.12,tub.BR*1.1,0,0,7);x.fill();
}
function bottle(x,X,Y,w,h,col){x.fillStyle=col;x.beginPath();x.roundRect(X,Y-h,w,h,6);x.fill();x.fillStyle='rgba(255,255,255,0.6)';x.fillRect(X+4,Y-h*0.62,w-8,h*0.28);
  x.fillStyle='#7c6c5c';x.fillRect(X+w*0.3,Y-h-8,w*0.4,9);}
function duck(x,X,Y,s,rot=0){x.save();x.translate(X,Y);x.rotate(rot);x.fillStyle='rgba(255,255,255,0.35)';x.beginPath();x.ellipse(0,0,s*0.95,s*0.16,0,0,7);x.fill();
  x.fillStyle='#f6c945';x.beginPath();x.ellipse(0,-s*0.38,s*0.78,s*0.42,0,0,7);x.fill();x.beginPath();x.arc(s*0.32,-s*0.9,s*0.32,0,7);x.fill();
  x.fillStyle='#e57b2e';x.beginPath();x.ellipse(s*0.68,-s*0.86,s*0.18,s*0.09,0,0,7);x.fill();x.fillStyle='#3a2c20';x.beginPath();x.arc(s*0.4,-s*0.98,s*0.05,0,7);x.fill();x.restore();}

// ---------- cat pose (rise, shake, breath) ----------
const M={sneezeT:0,pinTool:false,expr:'calm',prev:'calm',fade:1,rise:0,shakeAng:0,shakeX:0,breath:0,headTilt:0,headY:0,bubble:'',bubbleT:0,purr:0,bob:0};
function catRiseCss(){return -M.rise*0.09*ch;}
function toPic(px,py){return[(px-ox)/cw,(py-oy-catRiseCss())/ch];}
function picToCss(x,y){return[ox+x*cw,oy+y*ch+catRiseCss()];}
function catTransform(ctx){
  const piv=[tub.x,tub.wy];
  ctx.translate(piv[0]+M.shakeX,piv[1]+catRiseCss());ctx.rotate(M.shakeAng);ctx.scale(1+M.breath*0.4,1-M.breath);
  ctx.translate(-piv[0],-piv[1]);
}

// ---------- particles ----------
const P=[];
function spawn(o){if(P.length<900)P.push(Object.assign({life:1,age:0,vx:0,vy:0,r:2},o));}
function stepParticles(dt){
  for(let i=P.length-1;i>=0;i--){const p=P[i];p.age+=dt;
    if(p.type==='lens'){p.y+=p.vy*dt;p.vy+=6*dt;}
    else if(p.type==='bubble'){p.x+=p.vx*dt+Math.sin(p.age*6+p.ph)*0.4;p.y+=p.vy*dt;}
    else if(p.type==='run'||p.type==='slide'){p.y+=p.vy*dt;p.vy=Math.min(p.vy+260*dt,p.type==='slide'?120:240);p.x+=p.vx*dt;if(p.y>tub.wy-2){p.age=p.life;if(p.type==='slide')spawn({type:'ring',x:p.x,y:tub.wy+rnd()*tub.WR*0.5,life:0.6,r:3});}}
    else{p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.g)p.vy+=p.g*dt;if(p.drag){p.vx*=1-p.drag*dt;p.vy*=1-p.drag*dt;}}
    if(p.age>=p.life)P.splice(i,1);}
}
function drawParticles(ctx,layer){
  for(const p of P){if((p.type==='lens')!==(layer==='lens'))continue;
    const a=1-p.age/p.life;
    if(p.type==='drop'||p.type==='flick'){ctx.strokeStyle=`rgba(220,240,255,${0.85*a})`;ctx.lineWidth=p.r;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-p.vx*0.018,p.y-p.vy*0.018);ctx.stroke();}
    else if(p.type==='splash'){ctx.fillStyle=`rgba(230,245,255,${0.9*a})`;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill();}
    else if(p.type==='run'){ctx.fillStyle=`rgba(225,242,255,${0.7*a})`;ctx.beginPath();ctx.ellipse(p.x,p.y,p.r*0.7,p.r*1.3,0,0,7);ctx.fill();ctx.fillStyle=`rgba(255,255,255,${0.9*a})`;ctx.beginPath();ctx.arc(p.x-p.r*0.2,p.y-p.r*0.4,p.r*0.25,0,7);ctx.fill();}
    else if(p.type==='slide'){const g=ctx.createRadialGradient(p.x-p.r*0.3,p.y-p.r*0.3,1,p.x,p.y,p.r);g.addColorStop(0,`rgba(255,255,255,${a})`);g.addColorStop(1,p.dirty?`rgba(150,132,108,${0.9*a})`:`rgba(210,218,230,${0.9*a})`);ctx.fillStyle=g;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill();}
    else if(p.type==='bubble'){ctx.strokeStyle=`rgba(255,255,255,${0.85*a})`;ctx.lineWidth=1.2;ctx.fillStyle=`rgba(200,230,255,${0.18*a})`;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill();ctx.stroke();ctx.fillStyle=`rgba(255,255,255,${0.9*a})`;ctx.beginPath();ctx.arc(p.x-p.r*0.35,p.y-p.r*0.35,p.r*0.22,0,7);ctx.fill();}
    else if(p.type==='air'){ctx.strokeStyle=`rgba(255,255,255,${0.55*a})`;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-p.vx*0.05,p.y-p.vy*0.05);ctx.stroke();}
    else if(p.type==='tuft'){ctx.strokeStyle=`rgba(255,250,240,${0.9*a})`;ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.quadraticCurveTo(p.x+4,p.y-5,p.x+8*Math.cos(p.age*5),p.y-9);ctx.stroke();}
    else if(p.type==='spark'){const s=p.r*(0.4+0.6*Math.sin(Math.PI*p.age/p.life));ctx.fillStyle=`rgba(255,255,240,${a})`;ctx.beginPath();ctx.moveTo(p.x,p.y-s*2);ctx.lineTo(p.x+s*0.45,p.y);ctx.lineTo(p.x,p.y+s*2);ctx.lineTo(p.x-s*0.45,p.y);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(p.x-s*2,p.y);ctx.lineTo(p.x,p.y+s*0.45);ctx.lineTo(p.x+s*2,p.y);ctx.lineTo(p.x,p.y-s*0.45);ctx.closePath();ctx.fill();}
    else if(p.type==='ring'){ctx.strokeStyle=`rgba(255,255,255,${0.7*a})`;ctx.lineWidth=1.2;ctx.beginPath();ctx.ellipse(p.x,p.y,p.r+p.age*30,(p.r+p.age*30)*0.3,0,0,7);ctx.stroke();}
    else if(p.type==='anger'){ctx.strokeStyle=`rgba(214,64,40,${a})`;ctx.lineWidth=3;ctx.lineCap='round';const s=p.r;ctx.beginPath();
      for(const[dx,dy]of[[-1,-1],[1,-1],[-1,1],[1,1]]){ctx.moveTo(p.x+dx*s*0.3,p.y+dy*s*1.1);ctx.quadraticCurveTo(p.x+dx*s*0.35,p.y+dy*s*0.35,p.x+dx*s*1.1,p.y+dy*s*0.3);}ctx.stroke();}
    else if(p.type==='lens'){ // a water drop on the glass: lit from above, a dark lower lip, a bright spot, a short trail
      ctx.save();const r=p.r;ctx.fillStyle=`rgba(190,215,230,${0.16*a})`;ctx.beginPath();ctx.ellipse(p.x,p.y-r*1.4,r*0.32,r*1.2,0,0,7);ctx.fill();
      const g=ctx.createLinearGradient(p.x,p.y-r,p.x,p.y+r);g.addColorStop(0,`rgba(255,255,255,${0.32*a})`);g.addColorStop(0.55,`rgba(180,205,220,${0.12*a})`);g.addColorStop(1,`rgba(60,75,90,${0.38*a})`);
      ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(p.x,p.y,r*0.9,r,0,0,7);ctx.fill();
      ctx.fillStyle=`rgba(255,255,255,${0.85*a})`;ctx.beginPath();ctx.ellipse(p.x-r*0.25,p.y-r*0.5,r*0.2,r*0.12,-0.5,0,7);ctx.fill();
      ctx.fillStyle=`rgba(255,255,255,${0.4*a})`;ctx.beginPath();ctx.ellipse(p.x+r*0.15,p.y+r*0.62,r*0.35,r*0.1,0,0,7);ctx.fill();ctx.restore();}
  }
}

// ---------- tub and water ----------
function drawTubBack(ctx){
  const t=tub;
  // inside of the tub (back wall), then the water surface
  const g=ctx.createLinearGradient(0,t.rimY-t.TR,0,t.wy);g.addColorStop(0,'#7a4f2c');g.addColorStop(1,'#5e3b20');
  ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(t.x,t.rimY,t.TW,t.TR,0,0,7);ctx.fill();
  const murk=S.tubDirt;
  ctx.fillStyle=`rgb(${lerp(178,170,murk)|0},${lerp(222,160,murk)|0},${lerp(232,130,murk)|0})`;ctx.beginPath();ctx.ellipse(t.x,t.wy,t.WX,t.WR,0,0,7);ctx.fill();
  // back rim
  ctx.strokeStyle='#c99662';ctx.lineWidth=Math.max(5,cw*0.016);ctx.beginPath();ctx.ellipse(t.x,t.rimY,t.TW,t.TR,0,Math.PI,2*Math.PI);ctx.stroke();
}
function drawTubFront(ctx,time){
  const t=tub,murk=S.tubDirt;
  // water in front of her body: the near half of the surface, see-through
  ctx.save();ctx.beginPath();ctx.ellipse(t.x,t.wy,t.WX,t.WR,0,0,Math.PI);ctx.closePath();ctx.clip();
  ctx.fillStyle=`rgba(${lerp(170,165,murk)|0},${lerp(215,155,murk)|0},${lerp(228,125,murk)|0},0.66)`;ctx.fillRect(t.x-t.WX,t.wy,t.WX*2,t.WR*1.1);
  ctx.strokeStyle='rgba(255,255,255,0.55)';ctx.lineWidth=1.4;
  for(let i=0;i<4;i++){const yy=t.wy+t.WR*(0.15+i*0.2)+Math.sin(time*1.6+i)*1.5,w=t.WX*(0.9-i*0.15);ctx.beginPath();ctx.ellipse(t.x+Math.sin(time*0.9+i*2)*6,yy,w*0.5,2,0,0,7);ctx.stroke();}
  ctx.restore();
  // waterline on her body
  ctx.strokeStyle='rgba(255,255,255,0.6)';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(t.x,t.wy,t.WX*0.62,t.WR*0.18,0,0,Math.PI);ctx.stroke();
  // foam that slid off her floats on the water
  const nf=Math.round(S.tubFoam*60),rr=C.rng(5);
  for(let i=0;i<nf;i++){const a=rr()*Math.PI,d=0.45+rr()*0.5,x=t.x+Math.cos(a)*t.WX*d*(rr()<0.5?1:-1),y=t.wy+Math.sin(a)*t.WR*d*0.8+Math.sin(time+i)*1;
    const r=3+rr()*7;ctx.fillStyle=murk>0.3?`rgba(${lerp(250,170,murk)|0},${lerp(250,155,murk)|0},${lerp(246,130,murk)|0},0.95)`:'rgba(252,252,248,0.95)';ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();}
  // a rubber duck bobbing on the near side of the water
  duck(ctx,t.x-t.WX*0.62,t.wy+t.WR*0.62+Math.sin(time*1.7)*1.5,cw*0.075,Math.sin(time*1.3)*0.06);
  // front wall: staves and two iron hoops
  ctx.save();ctx.beginPath();ctx.ellipse(t.x,t.rimY,t.TW,t.TR,0,0,Math.PI);ctx.lineTo(t.x-t.BX,t.botY);ctx.ellipse(t.x,t.botY,t.BX,t.BR,0,Math.PI,0,true);ctx.closePath();
  const g=ctx.createLinearGradient(t.x-t.TW,0,t.x+t.TW,0);g.addColorStop(0,'#7d5130');g.addColorStop(0.3,'#b5814f');g.addColorStop(0.55,'#c2905c');g.addColorStop(1,'#80532f');
  ctx.fillStyle=g;ctx.fill();ctx.clip();
  ctx.strokeStyle='rgba(70,40,20,0.35)';ctx.lineWidth=1.5;
  for(let i=-6;i<=6;i++){const u=i/6.5,x0=t.x+u*t.TW,x1=t.x+u*t.BX;ctx.beginPath();ctx.moveTo(x0,t.rimY+t.TR*Math.sqrt(1-u*u));ctx.lineTo(x1,t.botY+t.BR*Math.sqrt(1-u*u));ctx.stroke();}
  for(const f of [0.28,0.78]){const y=lerp(t.rimY,t.botY,f),w=lerp(t.TW,t.BX,f),r=lerp(t.TR,t.BR,f);
    ctx.strokeStyle='#4f4b46';ctx.lineWidth=Math.max(6,cw*0.022);ctx.beginPath();ctx.ellipse(t.x,y,w,r,0,0.05,Math.PI-0.05);ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,0.25)';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(t.x,y-2,w,r,0,0.3,Math.PI-0.3);ctx.stroke();}
  ctx.restore();
  ctx.strokeStyle='#d9a673';ctx.lineWidth=Math.max(6,cw*0.018);ctx.beginPath();ctx.ellipse(t.x,t.rimY,t.TW,t.TR,0,0,Math.PI);ctx.stroke();
}

// ---------- tools ----------
const ptr={down:false,x:0,y:0,lx:0,ly:0,acc:0,touch:false,over:false,id:-1};
function effectPoint(){return[ptr.x,ptr.y-(ptr.touch?36:0)];}
function drawTool(ctx,tool,x,y,time,active){
  ctx.save();
  if(tool==='shower'){
    const hx=x+46,hy=y-92;
    ctx.strokeStyle='#9aa3a8';ctx.lineWidth=7;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(hx+10,hy-12);ctx.bezierCurveTo(hx+60,hy-60,VW+10,hy-20,VW+60,-40);ctx.stroke();
    ctx.strokeStyle='#c7ced2';ctx.lineWidth=3;ctx.stroke();
    ctx.translate(hx,hy);ctx.rotate(Math.atan2(y-hy,x-hx)-Math.PI/2);
    const g=ctx.createLinearGradient(-22,0,22,0);g.addColorStop(0,'#aab3b8');g.addColorStop(0.5,'#f2f5f6');g.addColorStop(1,'#98a1a6');
    ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,0,22,9,0,0,7);ctx.fill();ctx.fillStyle='#8b9499';ctx.fillRect(-6,-26,12,20);
    ctx.fillStyle='#5c666b';for(let i=-2;i<=2;i++)for(let j=-1;j<=1;j++){ctx.beginPath();ctx.arc(i*6.5,j*3.2+2,1.2,0,7);ctx.fill();}
  }else if(tool==='sponge'){
    const s=active?1+0.06*Math.sin(time*30):1;ctx.translate(x,y);ctx.scale(s,1/s);
    ctx.fillStyle='rgba(60,30,30,0.18)';ctx.beginPath();ctx.ellipse(3,5,30,26,0,0,7);ctx.fill();
    for(let i=0;i<22;i++){const a=i/22*Math.PI*2,r=24+4*Math.sin(i*2.7);ctx.fillStyle=i%2?'#f39ab0':'#f7b6c6';ctx.beginPath();ctx.ellipse(Math.cos(a)*r*0.55,Math.sin(a)*r*0.5,12,9,a,0,7);ctx.fill();}
    ctx.fillStyle='#f5a7ba';ctx.beginPath();ctx.arc(0,0,15,0,7);ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,0.55)';ctx.lineWidth=1;for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(-14,i*5);ctx.quadraticCurveTo(0,i*5+4,14,i*5);ctx.stroke();}
  }else if(tool==='dryer'){
    const sd=x>VW*0.55?-1:1,hx=x+86*sd,hy=y-16;ctx.translate(hx,hy);const a=Math.atan2(y-hy,x-hx);ctx.rotate(a);
    ctx.fillStyle='#7fc7b4';ctx.beginPath();ctx.roundRect(-8,-20,46,40,18);ctx.fill();
    ctx.fillStyle='#6ab09d';ctx.beginPath();ctx.moveTo(-8,-14);ctx.lineTo(-40,-11);ctx.lineTo(-40,11);ctx.lineTo(-8,14);ctx.closePath();ctx.fill();
    ctx.fillStyle='#3e5f57';ctx.fillRect(-44,-12,6,24);
    ctx.rotate(-a);ctx.fillStyle='#6ab09d';ctx.beginPath();ctx.roundRect(sd>0?4:-18,8,14,40,6);ctx.fill();
  }
  ctx.restore();
}
function toolFx(tool,x,y,dt,onCat){
  if(tool==='shower'){
    const hx=x+46,hy=y-92;
    for(let i=0;i<7;i++){const tx=x+(rnd()-0.5)*cw*0.09,ty=y+(rnd()-0.5)*cw*0.05,T=0.09+rnd()*0.03;
      spawn({type:'drop',x:hx+(rnd()-0.5)*20,y:hy+(rnd()-0.5)*6,vx:(tx-hx)/T,vy:(ty-hy)/T,life:T,r:1.4+rnd()*0.8,end:true});}
    for(let i=0;i<3;i++)spawn({type:'splash',x:x+(rnd()-0.5)*cw*0.08,y:y+(rnd()-0.5)*cw*0.04,vx:(rnd()-0.5)*160,vy:-60-rnd()*120,g:700,life:0.35,r:1.2+rnd()*1.6});
    if(onCat&&rnd()<dt*14)spawn({type:'run',x:x+(rnd()-0.5)*cw*0.1,y:y+cw*0.03,vx:(rnd()-0.5)*6,vy:20,life:2.5,r:2.2+rnd()*1.5});
  }else if(tool==='sponge'){
    if(onCat&&rnd()<dt*20)spawn({type:'bubble',x:x+(rnd()-0.5)*40,y:y-10,vx:(rnd()-0.5)*20,vy:-30-rnd()*40,life:1.6+rnd(),r:3+rnd()*7,ph:rnd()*6});
  }else if(tool==='dryer'){
    const sd=x>VW*0.55?-1:1,hx=x+42*sd,hy=y-16;
    for(let i=0;i<2;i++){const T=0.18;spawn({type:'air',x:hx,y:hy+(rnd()-0.5)*14,vx:(x-hx)/T+(rnd()-0.5)*80,vy:(y-hy)/T+(rnd()-0.5)*80,life:T*1.6,r:1});}
  }
}

// ---------- sound: water, scrub, dryer and purr synthesised; meows and the hiss are real recordings (assets/sfx, CC0 / public domain, see README) ----------
const SFX=['hiss','meow-ask','meow-startle','meow-cute'];
const audio={on:true,ctx:null,sfx:{},sfxT:{},played:[],
  init(){if(this.ctx||!this.on)return;try{const ctx=new (window.AudioContext||window.webkitAudioContext)();this.ctx=ctx;
    const n=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;this.noise=n;
    const loop=(type,f,q)=>{const s=ctx.createBufferSource();s.buffer=n;s.loop=true;const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;const g=ctx.createGain();g.gain.value=0;s.connect(b).connect(g).connect(ctx.destination);s.start();return{g,b};};
    this.water=loop('bandpass',2600,0.5);this.rub=loop('bandpass',1100,1.1);
    this.dry=loop('lowpass',2000,0.4);const o=ctx.createOscillator();o.type='sawtooth';o.frequency.value=186;const ol=ctx.createBiquadFilter();ol.type='lowpass';ol.frequency.value=500;this.hum=ctx.createGain();this.hum.gain.value=0;o.connect(ol).connect(this.hum).connect(ctx.destination);o.start();
    const ps=ctx.createBufferSource();ps.buffer=n;ps.loop=true;const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=260;const chop=ctx.createGain();chop.gain.value=0.5;const lfo=ctx.createOscillator();lfo.frequency.value=24;const lg=ctx.createGain();lg.gain.value=0.5;lfo.connect(lg).connect(chop.gain);
    this.purrG=ctx.createGain();this.purrG.gain.value=0;ps.connect(lp).connect(chop).connect(this.purrG).connect(ctx.destination);ps.start();lfo.start();
    // fetched only after the first tap; the callback form of decodeAudioData is the one old iOS Safari understands
    for(const nm of SFX)fetch(`assets/sfx/${nm}.mp3`).then(r=>r.arrayBuffer()).then(b=>new Promise((ok,no)=>ctx.decodeAudioData(b,ok,no))).then(buf=>{this.sfx[nm]=buf;}).catch(()=>{});
  }catch(e){this.ctx=null;}},
  play(name,vol=1,gap=0){this.played.push(name);if(!this.ctx||!this.on||!this.sfx[name])return false;const ctx=this.ctx,t=ctx.currentTime;if(gap&&t<(this.sfxT[name]??-1e9)+gap)return false;
    if(ctx.state==='suspended')ctx.resume();const s=ctx.createBufferSource();s.buffer=this.sfx[name];s.playbackRate.value=0.94+Math.random()*0.12;
    const g=ctx.createGain();g.gain.value=vol;s.connect(g).connect(ctx.destination);s.start(t);this.sfxT[name]=t;return true;},
  set(node,v,tc=0.05){if(!this.ctx)return;node.gain.setTargetAtTime(this.on?v:0,this.ctx.currentTime,tc);},
  loops(tool,on,move,purr){if(!this.ctx)return;
    this.set(this.water.g,on&&tool==='shower'?0.16:0);this.set(this.dry.g,on&&tool==='dryer'?0.12:0);this.set(this.hum,on&&tool==='dryer'?0.03:0);
    this.set(this.rub.g,on&&tool==='sponge'?Math.min(0.14,move*2.2):0,0.03);
    const t=this.ctx.currentTime,br=0.6+0.4*Math.sin(t*6.2832*0.9);this.set(this.purrG,purr*0.45*br,0.08);},
  blip(){if(!this.ctx||!this.on)return;const ctx=this.ctx,o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime,f=1500+Math.random()*1700;
    o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*1.6,t+0.05);g.gain.setValueAtTime(0.05,t);g.gain.exponentialRampToValueAtTime(0.001,t+0.07);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+0.08);},
  burst(f,dur,vol,delay=0){if(!this.ctx||!this.on)return;const ctx=this.ctx,s=ctx.createBufferSource();s.buffer=this.noise;const b=ctx.createBiquadFilter();b.type='bandpass';b.frequency.value=f;b.Q.value=0.9;
    const g=ctx.createGain();const t=ctx.currentTime+delay;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(0.001,t+dur);s.connect(b).connect(g).connect(ctx.destination);s.start(t,Math.random());s.stop(t+dur+0.02);},
  // 「阿——嚏」: a breath drawn in (rising soft noise), then a sharp burst, all synthesised
  sneeze(){this.played.push('sneeze');if(!this.ctx||!this.on)return;const ctx=this.ctx,t=ctx.currentTime;if(ctx.state==='suspended')ctx.resume();
    const s=ctx.createBufferSource();s.buffer=this.noise;const b=ctx.createBiquadFilter();b.type='bandpass';b.Q.value=1.4;b.frequency.setValueAtTime(700,t);b.frequency.linearRampToValueAtTime(1500,t+0.42);
    const g=ctx.createGain();g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.07,t+0.38);g.gain.exponentialRampToValueAtTime(0.0001,t+0.46);s.connect(b).connect(g).connect(ctx.destination);s.start(t,Math.random());s.stop(t+0.5);
    this.burst(3200,0.2,0.5,0.47);this.burst(1500,0.28,0.32,0.47);this.burst(6000,0.12,0.18,0.48);},
  chime(){if(!this.ctx||!this.on)return;const ctx=this.ctx;[659,880,1175].forEach((f,i)=>{const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+i*0.09;o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.12,t+0.02);g.gain.exponentialRampToValueAtTime(0.001,t+0.35);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+0.4);});this.played.push('chime');}
};
const haptics={calls:[],vibe(p){this.calls.push(p);try{navigator.vibrate&&navigator.vibrate(p);}catch(e){}}};
const HAPTIC={sneeze:[20,420,70],hiss:[60,40,60],shake:[40,30,40,30,40,30,70],step:[30,60,30],shock:45};

// ---------- events from the core ----------
let lastAnnoyedMeow=-9,lastComfy=false;
function say(text,t=1.2){M.bubble=text;M.bubbleT=t;}
function onEvents(evs){
  for(const e of evs){
    if(e.type==='complain'){say('喵呜……',1.2);audio.play('meow-ask',0.7);haptics.vibe(HAPTIC.shock);}
    else if(e.type==='hiss'){say('哈——！',1.1);audio.play('hiss',0.9);haptics.vibe(HAPTIC.hiss);const [x,y]=picToCss(D.head.cx+D.head.rx*0.9,D.head.cy-D.head.ry*0.9);spawn({type:'anger',x,y,life:0.9,r:12});}
    else if(e.type==='shock'){say('？！',0.9);audio.play('meow-startle',0.6,3);haptics.vibe(HAPTIC.shock);}
    else if(e.type==='shake'){say('甩！',1);audio.play('meow-startle',0.7);haptics.vibe(HAPTIC.shake);for(let i=0;i<5;i++)audio.burst(900+i*300,0.18,0.35,i*0.12);
      for(let i=0;i<70;i++){const a=rnd()*Math.PI*2,[x,y]=picToCss(0.5+Math.cos(a)*0.3,0.45+Math.sin(a)*0.25);spawn({type:'flick',x,y,vx:Math.cos(a)*(400+rnd()*500),vy:Math.sin(a)*(300+rnd()*400)-150,g:900,life:0.7,r:2+rnd()*2});}
      for(let i=0;i<26;i++)spawn({type:'lens',x:rnd()*VW,y:rnd()*VH*0.85,vy:2+rnd()*6,life:2.6+rnd()*1.4,r:8+rnd()*20});}
    else if(e.type==='stepDone'){audio.chime();haptics.vibe(HAPTIC.step);
      const names=['打湿啦','泡泡搓好啦','冲干净啦','吹干啦'];showHint(names[e.step]+(e.step<3?'！下一步：'+['搓泡泡','冲干净','吹干'][e.step]:'！'),false,1.6);
      if(stepSel===e.step&&e.step<3)selectStep(e.step+1);
      for(let i=0;i<24;i++){const [x,y]=picToCss(0.25+rnd()*0.5,0.25+rnd()*0.4);spawn({type:'spark',x,y,life:0.6+rnd()*0.5,r:3+rnd()*4});}}
    else if(e.type==='done'){audio.play('meow-cute',0.8);for(let i=0;i<40;i++){const [x,y]=picToCss(0.15+rnd()*0.7,0.1+rnd()*0.6);spawn({type:'spark',x,y,life:0.8+rnd()*0.8,r:3+rnd()*5});}
      for(let i=0;i<30;i++)spawn({type:'bubble',x:tub.x+(rnd()-0.5)*cw,y:tub.wy,vx:(rnd()-0.5)*30,vy:-40-rnd()*70,life:2.5+rnd(),r:4+rnd()*10,ph:rnd()*6});
      endTimer=1.4;}
    else if(e.type==='sneeze'){say('阿——嚏！',1.4);audio.sneeze();haptics.vibe(HAPTIC.sneeze);lastAnnoyedMeow=time;M.sneezeT=0.9;
      // a little spray from her nose, after the breath in
      setTimeout(()=>{const [x,y]=picToCss(D.head.cx,D.head.cy+D.head.ry*0.3);for(let i=0;i<16;i++){const a=Math.PI*(0.15+rnd()*0.7);spawn({type:'flick',x,y,vx:Math.cos(a)*(rnd()-0.5)*520,vy:Math.sin(a)*(120+rnd()*260),g:900,life:0.55,r:1.5+rnd()*1.5});}},VIEW?0:470);}
    else if(e.type==='flow'){/* foam sliding down is spawned where the water hits */}
  }
}

// ---------- hint & UI ----------
const hintEl=$('hint');let hintT=0,hintTxt='';
function showHint(t,warn,dur){hintEl.textContent=t;hintEl.classList.toggle('warn',!!warn);hintT=dur||0;hintTxt=t;}
const toolBtns=[...document.querySelectorAll('#tools button')];
function selectStep(i){if(i>S.unlocked)return;stepSel=i;toolBtns.forEach((b,j)=>b.setAttribute('aria-pressed',j===i?'true':'false'));}
toolBtns.forEach((b,i)=>b.addEventListener('click',()=>{audio.init();selectStep(i);}));
const moodEl=$('mood'),moodFill=$('moodFill'),moodTxt=$('moodTxt');
let uiCache='';
function updateUI(dt){
  const p=C.progress(S);
  const key=p.map(v=>Math.round(v*100)).join()+'|'+S.unlocked+'|'+S.step+'|'+Math.round(S.annoy*50);
  if(key!==uiCache){uiCache=key;
    toolBtns.forEach((b,i)=>{b.disabled=i>S.unlocked;b.querySelector('.pg i').style.width=Math.min(100,(i<S.step?1:p[i]/C.TH[i])*100)+'%';b.querySelector('.ok').hidden=!(i<S.step);});
    const pat=1-S.annoy;moodFill.style.width=Math.round(pat*100)+'%';
    moodFill.style.backgroundColor=pat>0.45?'#6bb37a':pat>0.2?'#e39b3a':'#d9583b';
    moodTxt.textContent=S.shakeT>0?'炸了':pat>0.7?'还行':pat>0.45?'有点烦':pat>0.2?'很烦':'要炸了';
    moodEl.classList.toggle('low',S.annoy>=0.62);}
  hintT=Math.max(0,hintT-dt);
  if(hintT<=0){
    let t=S.done?'':S.hintT>0?S.lastHint:S.annoy>=0.62&&!S.done?'她快烦了，用浴球挠挠她下巴':STEP_HINT[stepSel];
    const warn=S.hintT>0||S.annoy>=0.62;
    if(stepSel!==Math.min(3,S.step)&&!S.done&&S.hintT<=0&&S.annoy<0.62)t=stepSel<S.step?'这一步做完了，下一步：'+['打湿','搓泡泡','冲干净','吹干'][Math.min(3,S.step)]:STEP_HINT[stepSel];
    if(t!==hintTxt||hintEl.classList.contains('warn')!==warn){hintEl.textContent=t;hintEl.classList.toggle('warn',warn);hintTxt=t;}
    hintEl.hidden=!t||picking;   // the picker is see-through: keep the hint bar from ghosting behind it
  }else hintEl.hidden=picking;
  if(endTimer>0){endTimer-=dt;if(endTimer<=0)showEnd();}
}
function showEnd(){const st=C.stats(S);const m=Math.floor(st.seconds/60),s=st.seconds%60;
  $('eTime').textContent=m?`${m}分${s}秒`:`${s}秒`;$('eShake').textContent=st.shakes;
  // a cat who never hisses (小橘) gets no 「被哈了几次 0」 tile: hers counts the times her face got wet instead
  $('eHiss').textContent=CAT.hissy?st.hisses:st.complaints;$('eHissLab').textContent=CAT.hissy?'被哈了几次':'冲到她脸几次';
  $('eDesc').textContent=`${CAT.name}洗得干干净净，香喷喷的。`+(CAT.hissy||!st.complaints?'':'冲到脸也只是委屈地喵呜一声，一次都没哈你。')+(st.sneezes?`中途湿着晾太久，打了 ${st.sneezes} 个喷嚏。`:'');
  $('end').hidden=false;$('tools').hidden=true;hintEl.hidden=true;endShown=true;}
$('again').addEventListener('click',()=>{reset();});
function reset(){S=C.create(D,seed,CAT);$('moodName').textContent=CAT.name+'的耐心';document.title=CAT.name+'不想洗澡';stepSel=0;selectStep(0);P.length=0;$('end').hidden=true;$('tools').hidden=false;endShown=false;endTimer=-1;uiCache='';compVersion=-1;M.rise=0;bot=null;autoplay=false;}
// ---------- the cat picker ----------
const pickEl=$('pick'),pickGrid=$('pickGrid');
let picking=false,chosen=!!new URLSearchParams(location.search).get('cat');   // chosen: a cat has really been picked (not just the default behind the first-visit picker)
for(const c of LIST){const b=document.createElement('button');b.type='button';b.dataset.cat=c.id;
  b.innerHTML=`<img alt="" src="assets/${c.id}/head-calm.webp?v=${imgV(c.id)}"><b>${c.name}</b><span>${c.temper}</span>`;
  b.addEventListener('click',()=>{audio.init();if(needAsk(c.id))askSwap(c);else chooseCat(c.id);});pickGrid.appendChild(b);}
// mid-bath the picker offers a way back: 「继续洗<她>」, and tapping the same cat also just closes it
function midBath(){return S&&S.startT>=0&&!S.done;}
// swapping to another cat throws this bath away, so it asks once first -- but only once some fur is actually wet
// (「继续洗<她>」 and her own card never ask; before the bath has started there is nothing to lose)
const askEl=$('pickAsk');let askId='';
function needAsk(id){return id!==CAT.id&&midBath()&&(S.step>0||C.progress(S)[0]>0);}
function askSwap(c){askId=c.id;$('pickAskTxt').textContent=`换成${c.name}？这只的进度会清掉`;askEl.hidden=false;$('pickNo').focus();}
$('pickNo').addEventListener('click',()=>{askEl.hidden=true;});
$('pickYes').addEventListener('click',()=>{askEl.hidden=true;chooseCat(askId);});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!askEl.hidden)askEl.hidden=true;});
function openPicker(){askEl.hidden=true;for(const b of pickGrid.children){const cur=chosen&&b.dataset.cat===CAT.id;b.classList.toggle('cur',cur);if(cur)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');}
  pickEl.hidden=false;$('tools').hidden=true;$('end').hidden=true;hintEl.hidden=true;picking=true;ptr.down=false;
  const k=$('pickBack');k.hidden=!midBath();k.textContent=`继续洗${CAT.name}`;}
function closePicker(){askEl.hidden=true;pickEl.hidden=true;picking=false;$('tools').hidden=endShown;if(endShown)$('end').hidden=false;}
$('pickBack').addEventListener('click',()=>closePicker());
function chooseCat(id){
  const c=LIST.find(x=>x.id===id);if(!c)return Promise.resolve();
  if(id===CAT.id&&midBath()){chosen=true;closePicker();return Promise.resolve();}
  return loadCat(id).then(()=>{CAT=c;D=CATS[id];chosen=true;reset();layout();pickEl.hidden=true;picking=false;
    const u=new URL(location.href);u.searchParams.set('cat',id);history.replaceState(null,'',u);});
}
$('swap').addEventListener('click',()=>{audio.init();openPicker();});
$('again2').addEventListener('click',()=>{openPicker();});
const soundBtn=$('sound');
soundBtn.addEventListener('click',()=>{audio.on=!audio.on;soundBtn.textContent=audio.on?'声音 开':'声音 关';soundBtn.setAttribute('aria-pressed',audio.on?'true':'false');if(audio.on)audio.init();});

// ---------- input ----------
cv.addEventListener('pointerdown',e=>{audio.init();if(endShown||picking)return;ptr.down=true;ptr.id=e.pointerId;ptr.touch=e.pointerType!=='mouse';ptr.x=ptr.lx=e.clientX;ptr.y=ptr.ly=e.clientY;ptr.acc=0;try{cv.setPointerCapture(e.pointerId);}catch(_){}started=true;autoplay=false;});
cv.addEventListener('pointermove',e=>{ptr.over=true;ptr.touch=e.pointerType!=='mouse';if(ptr.down&&e.pointerId!==ptr.id)return;ptr.acc+=Math.hypot(e.clientX-ptr.x,e.clientY-ptr.y);ptr.x=e.clientX;ptr.y=e.clientY;});
const up=e=>{if(e&&e.pointerId!==undefined&&e.pointerId!==ptr.id&&ptr.down)return;ptr.down=false;ptr.id=-1;};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);cv.addEventListener('lostpointercapture',up);
cv.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')ptr.over=false;});
window.addEventListener('blur',()=>up());document.addEventListener('visibilitychange',()=>{if(document.hidden)up();});
let keyStroke=0;
window.addEventListener('keydown',e=>{
  if(e.key>='1'&&e.key<='4'){audio.init();selectStep(+e.key-1);}
  if(e.key===' '){e.preventDefault();audio.init();keyStroke=0.6;started=true;}
});

// ---------- per-frame ----------
let last=performance.now(),time=0,keyPath=0;
function simFrame(dt){
  let act=null;
  if(autoplay){if(!bot)bot=C.botCreate();const a=C.botStep(S,bot,dt);if(a){act={tool:a.tool,x:a.x,y:a.y,move:a.move};const st=a.tool==='sponge'?(S.step>=2&&S.step<3?1:Math.min(S.step,1)):a.tool==='dryer'?3:(S.step>=2?2:0);if(st!==stepSel&&st<=S.unlocked)selectStep(Math.min(st,S.unlocked));}}
  else if(keyStroke>0){keyStroke-=dt;keyPath+=dt;const tool=STEP_TOOL[stepSel];const x=0.5+0.22*Math.sin(keyPath*3),y=0.38+0.25*((keyPath*0.35)%1);act={tool,x,y,move:dt*0.9};}
  else if(ptr.down){const [ex,ey]=effectPoint();const [x,y]=toPic(ex,ey);act={tool:STEP_TOOL[stepSel],x,y,move:ptr.acc/ch};ptr.acc=0;}
  let onCat=false;
  if(act){
    const evs=C.apply(S,act.tool,act.x,act.y,dt,act.move);onEvents(evs);
    const [cx,cy]=picToCss(act.x,act.y);M.toolX=cx;M.toolY=cy;M.toolOn=true;M.tool=act.tool;M.move=act.move;
    const gi=Math.floor(act.x*GW),gj=Math.floor(act.y*GH),k=gj*GW+gi;onCat=gi>=0&&gj>=0&&gi<GW&&gj<GH&&S.area[k]>0;
    if(S.shakeT<=0)toolFx(act.tool,cx,cy,dt,onCat);
    // foam sliding down where water hits it; sparkles where it comes off clean; tufts where the dryer fluffs
    if(onCat&&act.tool==='shower'&&S.foam[k]>0.05&&rnd()<dt*22)spawn({type:'slide',x:cx+(rnd()-0.5)*cw*0.08,y:cy+cw*0.02,vx:(rnd()-0.5)*4,vy:10,life:3,r:4+rnd()*6,dirty:S.fd[k]>0.35});
    if(onCat&&act.tool==='shower'&&S.step>=2&&S.foam[k]<0.05&&S.dust[k]<0.1&&rnd()<dt*6)spawn({type:'spark',x:cx+(rnd()-0.5)*cw*0.12,y:cy+(rnd()-0.5)*cw*0.08,life:0.5,r:3+rnd()*3});
    if(onCat&&act.tool==='dryer'&&S.fluff[k]>0.1&&rnd()<dt*14)spawn({type:'tuft',x:cx+(rnd()-0.5)*30,y:cy+(rnd()-0.5)*30,vx:(rnd()-0.5)*40,vy:-20,life:0.8,r:2});
    if(onCat&&act.tool==='sponge'&&act.move>0.002&&rnd()<dt*10)audio.blip();
  }else if(!M.pinTool)M.toolOn=false;
  audio.loops(M.tool,!!act&&S.shakeT<=0,act?act.move/dt:0,M.purr);
  S.hold=picking;   // no catching cold behind the cat picker
  onEvents(C.update(S,dt));
}
function animate(dt){
  const ex=C.expr(S);
  if(ex!==M.expr){M.prev=M.expr;M.expr=ex;M.fade=0;
    if(ex==='annoyed'&&time-lastAnnoyedMeow>6){lastAnnoyedMeow=time;say('喵……',1);audio.play('meow-ask',0.6);}}
  M.fade=Math.min(1,M.fade+dt/0.12);
  M.rise=S.rise;
  if(S.shakeT>0){const k=1-S.shakeT/0.9,env=Math.sin(Math.PI*Math.min(1,k*1.1));M.shakeAng=Math.sin(time*44)*0.11*env;M.shakeX=Math.sin(time*44+1)*cw*0.025*env;}
  else if(S.shiverT>0){const env=Math.min(1,S.shiverT/0.4);M.shakeAng=Math.sin(time*63)*0.006*env;M.shakeX=Math.sin(time*71+2)*cw*0.005*env;}
  else{M.shakeAng*=0.8;M.shakeX*=0.8;}
  // shivering she hunches down a little (shorter, a touch wider)
  M.huddle=lerp(M.huddle||0,S.shiverT>0?1:0,1-Math.exp(-dt*(S.shiverT>0?10:3)));
  M.breath=Math.sin(time*2.4)*0.006+(M.purr>0.5?Math.sin(time*150)*0.0015:0)+M.huddle*0.018;
  M.sneezeT=Math.max(0,M.sneezeT-dt);
  const comfy=ex==='comfy';
  M.purr=lerp(M.purr,comfy?1:0,1-Math.exp(-dt*2));
  if(comfy&&!lastComfy&&!S.done)say('呼噜～',1.2);lastComfy=comfy;
  M.headTilt=lerp(M.headTilt,ex==='hiss'?Math.sin(time*30)*0.02:ex==='comfy'?-0.04:0,1-Math.exp(-dt*8));
  M.headY=lerp(M.headY,ex==='comfy'?-0.008:ex==='hiss'?0.004:0,1-Math.exp(-dt*8));
  // the sneeze: head goes up a touch on the breath in, then snaps down on the 「嚏」
  if(M.sneezeT>0){const k=0.9-M.sneezeT;M.headY+=k<0.45?-0.006*k/0.45:0.014*Math.exp(-(k-0.47)*9)*(k>=0.47?1:0);}
  M.bubbleT=Math.max(0,M.bubbleT-dt);
}

// ---------- render ----------
function drawBubble(ctx,text,x,y,a){
  ctx.save();ctx.globalAlpha=a;ctx.font='600 17px "PingFang SC","Hiragino Sans GB",system-ui,sans-serif';const w=ctx.measureText(text).width+24,h=34;
  x=Math.max(w/2+6,Math.min(VW-w/2-6,x));
  ctx.fillStyle='rgba(255,252,245,0.96)';ctx.strokeStyle='rgba(70,57,45,0.35)';ctx.lineWidth=1.2;
  ctx.beginPath();ctx.roundRect(x-w/2,y-h,w,h,16);ctx.fill();ctx.stroke();
  ctx.beginPath();ctx.moveTo(x-14,y-1);ctx.lineTo(x-22,y+9);ctx.lineTo(x-4,y-1);ctx.fill();
  ctx.fillStyle=text.startsWith('哈')||text==='甩！'||text.startsWith('阿')?'#c9462c':'#46392d';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y-h/2+1);ctx.restore();
}
function drawHead(ctx,name,alpha){
  const im=IM['head-'+name],b=D.heads[name];if(!im||alpha<=0)return;
  ctx.globalAlpha=alpha;ctx.drawImage(im,ox+b[0]/PW*cw,oy+(b[1]/PH+M.headY)*ch,b[2]/PW*cw,b[3]/PH*ch);ctx.globalAlpha=1;
}
function render(){
  if(compVersion!==S.version)composite();
  c.setTransform(DPR,0,0,DPR,0,0);c.clearRect(0,0,VW,VH);
  drawTubBack(c);
  c.save();catTransform(c);
  c.drawImage(comp,ox,oy,cw,ch);
  // head: rotate about the neck
  const nx=ox+D.head.cx*cw,ny=oy+(D.head.cy+D.head.ry)*ch;c.translate(nx,ny);c.rotate(M.headTilt);c.translate(-nx,-ny);
  if(M.fade<1)drawHead(c,M.prev,1);drawHead(c,M.expr,M.fade<1?M.fade:1);
  c.restore();
  // purr marks under the chin
  if(M.purr>0.3){const [x,y]=picToCss(D.head.cx-D.head.rx*1.05,D.head.cy+D.head.ry*0.7),a=M.purr*(0.55+0.45*Math.sin(time*7.5));c.lineWidth=1.8;c.strokeStyle=`rgba(120,70,30,${0.6*a})`;
    for(let i=0;i<3;i++){c.beginPath();c.arc(x,y,6+i*6,Math.PI*0.75,Math.PI*1.25);c.stroke();}}
  drawTubFront(c,time);
  drawParticles(c,'world');
  if(M.toolOn&&S.shakeT<=0)drawTool(c,M.tool,M.toolX,M.toolY,time,true);
  else if(ptr.over&&!ptr.down&&!ptr.touch&&!endShown){const [ex,ey]=effectPoint();c.globalAlpha=0.6;drawTool(c,STEP_TOOL[stepSel],ex,ey,time,false);c.globalAlpha=1;}
  if(M.bubbleT>0&&M.bubble){const [x,y]=picToCss(D.head.cx+D.head.rx*1.25,D.head.cy-D.head.ry*1.05);drawBubble(c,M.bubble,x,Math.max(84,y),Math.min(1,M.bubbleT*4));}
  drawParticles(c,'lens');
}
function frame(now){
  const dt=Math.min(0.05,(now-last)/1000);last=now;
  if(!frozen){time+=dt;simFrame(dt);stepParticles(dt);animate(dt);}
  updateUI(frozen?0:dt);
  render();
  requestAnimationFrame(frame);
}

// ---------- camera views (drive the real core to a moment, then freeze) ----------
function runView(v){
  const B=C.botCreate();const dt=1/60;
  const sim=(sec,until)=>{const evs=C.botRun(S,B,sec,until,dt);return evs;};
  if(v==='wet')sim(60,S=>C.progress(S)[0]>=0.5);
  else if(v==='foam'){sim(120,S=>S.step>=2);sim(0.7);}
  else if(v==='rinse')sim(160,S=>S.step===2&&C.progress(S)[2]>=0.45);
  else if(v==='fluffy')sim(180,S=>S.step===3&&C.progress(S)[3]>=0.45);
  else if(v==='done'){sim(200,S=>S.done);}
  else if(v==='hiss'){for(let i=0;i<3;i++){onEvents(C.apply(S,'shower',D.head.cx,D.head.cy,dt,0));C.update(S,dt);}}
  else if(v==='shake'){let k=0;const kk=S.body.findIndex((b,i)=>b&&!S.under[i]&&Math.floor(i/GW)>GH*0.45);const x=((kk%GW)+0.5)/GW,y=(Math.floor(kk/GW)+0.5)/GH;
    for(;k<60*40;k++){C.apply(S,'shower',x,y,dt,0);const ev=C.update(S,dt);if(ev.some(e=>e.type==='shake')){onEvents(ev);break;}}for(let i=0;i<20;i++)C.update(S,dt);time+=0.33;}
  else if(v==='annoyed'){S.annoy=0.7;}
  else if(v==='sneeze'){sim(60,S=>S.step>=1);for(let k=0;k<60*40;k++){const ev=C.update(S,dt);if(ev.some(e=>e.type==='sneeze')){onEvents(ev);break;}}
    for(let i=0;i<28;i++){C.update(S,dt);time+=dt;animate(dt);}}
  // pick the tool of the step reached
  selectStep(Math.min(S.unlocked,v==='foam'?1:v==='rinse'?2:v==='fluffy'?3:S.step>=4?3:Math.min(S.step,3)));
  if(v==='done'){onEvents([{type:'done'}]);endTimer=0.01;}
  // a still tool for the frozen views, so the screenshot shows what is in your hand
  const pin=(tool,x,y)=>{M.pinTool=true;M.toolOn=true;M.tool=tool;[M.toolX,M.toolY]=picToCss(x,y);};
  if(v==='hiss')pin('shower',D.head.cx,D.head.cy);
  if(v==='foam')pin('sponge',0.62,0.42);
  if(v==='rinse'||v==='fluffy'||v==='wet'){bot=B;autoplay=true;setTimeout(()=>{autoplay=false;frozen=true;viewDone=true;},700);}
  else{for(let i=0;i<10;i++)stepParticles(0.03);animate(1/60);M.fade=1;setTimeout(()=>{frozen=true;viewDone=true;},v==='done'?1600:250);}
}

// ---------- hooks for tests and screenshots ----------
window.__bath={ready:false,get viewDone(){return viewDone;},
  probe(){const p=C.progress(S),st=C.stats(S);return{cat:CAT.id,picking,complaints:st.complaints,step:S.step,unlocked:S.unlocked,stepSel,progress:p,annoy:S.annoy,comfort:S.comfort,expr:C.expr(S),rise:S.rise,shakeT:S.shakeT,
    hisses:st.hisses,shakes:st.shakes,sneezes:st.sneezes,shiverT:S.shiverT,done:S.done,endShown,seconds:st.seconds,hint:hintEl.hidden?'':hintEl.textContent,
    layout:{VW,VH,cat:[ox,oy,cw,ch],tub:[tub.x-tub.TW,tub.rimY-tub.TR,tub.TW*2,tub.botY+tub.BR-(tub.rimY-tub.TR)]},
    sounds:audio.played.slice(),haptics:haptics.calls.slice()};},
  pickCat:chooseCat,get head(){return D.head;},picToCss,toPic,autoplay(on=true){autoplay=on;if(on){bot=C.botCreate();started=true;}},reset};
window.__PLAYTEST__={get ready(){return window.__bath.ready;},snapshot:()=>window.__bath.probe(),reset,setSeed(n){seed=n;reset();},step(ms){const n=Math.round(ms/16.67);for(let i=0;i<n;i++){simFrame(1/60);stepParticles(1/60);animate(1/60);}}};

loadCat(CAT.id).then(()=>{
  makeTextures();S=C.create(D,seed,CAT);$('moodName').textContent=CAT.name+'的耐心';if(qs.get('cat'))document.title=CAT.name+'不想洗澡';layout();window.addEventListener('resize',layout);
  selectStep(0);
  // first visit: pick a cat (skipped when the address already names one, and for the camera views)
  if(!VIEW&&!qs.get('cat'))openPicker();
  if(VIEW&&VIEW!=='dusty')runView(VIEW);else if(VIEW==='dusty'){setTimeout(()=>{frozen=true;viewDone=true;},250);}
  window.__bath.ready=true;requestAnimationFrame(frame);
}).catch(e=>{$('nocv').hidden=false;$('nocv').textContent='猫的照片没加载出来，刷新一下试试。';console.error(e);});
})();
