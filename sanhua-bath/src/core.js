// 三花不想洗澡 — bath state, no DOM. A 48×60 grid over the cat picture holds, per cell: wet, foam, how dirty the foam
// is, dust and fluff. Tools only touch cells within a radius of the finger. The cat's mood (annoyed / comfortable)
// decides her face, whether she stands up in the tub and when she shakes water at you. Numbers are in SPEC.md.
(function(root){
'use strict';
const GW=48,GH=60,R=0.07,SIG=R/2;
const TH=[0.85,0.85,0.90,0.92];   // progress needed to finish each step
const TOOL_STEP={shower:0,sponge:1,dryer:3};
// left soaked with nobody touching her, she gets cold: the first sneeze after CHILL[0] s, then one every CHILL[1] s
const CHILL=[20,12],SHIVER=1.6;
function rng(seed){let a=seed>>>0||1;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const clamp=(v,a,b)=>v<a?a:v>b?b:v;

// data: {aspect, waterY, head:{cx,cy,rx,ry}, mask: rows of '0'/'1'/'2' (0 nothing, 1 cat area, 2 body cell that counts)}
function create(data,seed,temper){
  temper=temper||{};
  const n=GW*GH,S={data,GW,GH,anger:temper.anger||1,hissy:temper.hissy!==false,complaints:0,
    wet:new Float32Array(n),foam:new Float32Array(n),fd:new Float32Array(n),dust:new Float32Array(n),fluff:new Float32Array(n),
    area:new Uint8Array(n),fur:new Uint8Array(n),body:new Uint8Array(n),under:new Uint8Array(n),
    step:0,unlocked:0,annoy:0.15,comfort:0,rise:0,hissT:0,hissCd:0,shakeT:0,shockT:0,
    hisses:0,shakes:0,sneezes:0,chill:0,chillNext:CHILL[0],shiverT:0,hold:false,fill:null,tubFoam:0,tubDirt:0,t:0,startT:-1,endT:-1,finishing:0,done:false,version:0,touched:false,
    lastHint:'',hintT:0,headHitT:0,chinT:0};
  const rnd=rng(seed||7);
  // smooth dust blotches: sum of a few random bumps
  const blobs=[];for(let k=0;k<14;k++)blobs.push([rnd(),0.3+rnd()*0.7,0.05+rnd()*0.12,0.25+rnd()*0.4]);
  for(let j=0;j<GH;j++)for(let i=0;i<GW;i++){
    const k=j*GW+i,m=data.mask[j][i],y=(j+0.5)/GH,x=(i+0.5)/GW;
    S.area[k]=m!=='0'?1:0;S.fur[k]=m==='1'||m==='2'?1:0;S.body[k]=m==='2'?1:0;
    if(S.area[k]&&y>data.waterY){S.under[k]=1;S.wet[k]=1;continue;}
    // dust on every cat cell above the water except the head (cells past the outline have no fur, so it never shows there)
    if(S.fur[k]&&!inHead(S,x,y)){let d=0.42;for(const b of blobs){const dx=(x-b[0])*data.aspect,dy=y-b[1];d+=b[3]*Math.exp(-(dx*dx+dy*dy)/(b[2]*b[2]));}S.dust[k]=clamp(d+0.08*(rnd()-0.5),0.3,0.95);}
  }
  S.nBody=S.body.reduce((a,b)=>a+b,0);
  return S;
}
// head = ellipse below its centre, and everything between the cheeks above it (so the ears count as head)
function inHead(S,x,y){const h=S.data.head,dx=(x-h.cx)/h.rx,dy=(y-h.cy)/h.ry;return y<h.cy?Math.abs(dx)<=1&&y>h.top:dx*dx+dy*dy<=1;}
function inChin(S,x,y){const h=S.data.head;return inHead(S,x,y)&&y>h.cy+h.ry*0.15;}
function hint(S,txt){S.lastHint=txt;S.hintT=1.6;}

// x,y in picture units (x 0..1 across, y 0..1 down); move = finger travel this frame in picture-height units
function apply(S,tool,x,y,dt,move){
  const ev=[];
  if(S.done||S.shakeT>0||S.finishing)return ev;
  if(TOOL_STEP[tool]>S.unlocked)return ev;
  if(S.startT<0)S.startT=S.t;
  S.touched=true;
  const head=inHead(S,x,y),A=S.data.aspect;
  if(head){
    S.headHitT=0.15;
    if(tool==='shower'){S.annoy+=0.9*dt*S.anger;
      if(S.hissCd<=0){S.hissCd=1.2;if(S.hissy){S.hissT=1;S.hisses++;ev.push({type:'hiss'});}else{S.shockT=1;S.complaints++;ev.push({type:'complain'});}}
      else S.hissCd=Math.max(S.hissCd,0.5);}
    else if(tool==='dryer'){S.annoy+=0.6*dt*S.anger;if(S.shockT<=0)ev.push({type:'shock'});S.shockT=0.8;}
    else if(tool==='sponge'&&move>0){
      if(inChin(S,x,y)){S.comfort+=0.6*dt*Math.min(1,move/dt/0.4)+0.3*dt;S.annoy-=0.35*dt;S.chinT=0.3;}
      else{S.comfort+=0.3*dt;S.annoy-=0.12*dt;}
    }
  }else if(tool==='shower')S.annoy+=0.06*dt*S.anger;
  else if(tool==='dryer')S.annoy+=0.07*dt*S.anger;
  const i0=Math.max(0,Math.floor((x-R/A)*GW)),i1=Math.min(GW-1,Math.floor((x+R/A)*GW));
  const j0=Math.max(0,Math.floor((y-R)*GH)),j1=Math.min(GH-1,Math.floor((y+R)*GH));
  let changed=false,dry=0,blocked=0,soapy=0,flowed=0;
  const order=[];for(let j=j1;j>=j0;j--)order.push(j);   // bottom rows first so foam pushed down is not rinsed twice in one call
  for(const j of order)for(let i=i0;i<=i1;i++){
    const k=j*GW+i;if(!S.area[k]||S.under[k])continue;
    const cx=(i+0.5)/GW,cy=(j+0.5)/GH;if(inHead(S,cx,cy))continue;
    const dx=(cx-x)*A,dy=cy-y,d2=dx*dx+dy*dy;if(d2>R*R)continue;
    const w=Math.exp(-d2/(2*SIG*SIG));
    if(tool==='shower'){
      if(S.wet[k]<1){S.wet[k]=Math.min(1,S.wet[k]+5*dt*w);S.fluff[k]=Math.max(0,S.fluff[k]-5*dt*w);changed=true;}
      if(S.foam[k]>0){
        const rem=Math.min(S.foam[k],3.5*dt*w),c=S.fd[k];S.foam[k]-=rem;if(S.foam[k]<1e-4){S.foam[k]=0;}
        const push=rem*0.35,kb=k+GW;
        if(j+1<GH&&S.fur[kb]&&!S.under[kb]&&!inHead(S,cx,cy+1/GH)){const f=S.foam[kb];S.foam[kb]=Math.min(1,f+push);S.fd[kb]=(S.fd[kb]*f+c*push)/Math.max(1e-6,f+push);}
        else{S.tubFoam=Math.min(1,S.tubFoam+push*0.02);}
        S.tubDirt=Math.min(1,S.tubDirt+rem*c*0.004);flowed+=rem;changed=true;
      }
    }else if(tool==='sponge'){
      if(move<=0||!S.fur[k])continue;
      if(S.wet[k]<0.4){dry++;continue;}
      const a=Math.min(1,move*w*6);
      const f=S.foam[k];S.foam[k]=Math.min(1,f+a*(1.1-f));
      const tr=Math.min(S.dust[k],a*1.6);S.dust[k]-=tr;
      S.fd[k]=clamp((S.fd[k]*f+tr*1.6)/Math.max(1e-6,S.foam[k]),0,1);
      if(f>0.3)soapy++;changed=true;
    }else if(tool==='dryer'){
      if(S.foam[k]>0.08){blocked++;continue;}
      const wv=S.wet[k];S.wet[k]=Math.max(0,wv-2.5*dt*w);
      if(S.wet[k]<0.3)S.fluff[k]=Math.min(1,S.fluff[k]+3*dt*w);
      changed=true;
    }
  }
  if(soapy&&!head)S.comfort+=0.25*dt;
  if(dry&&!changed&&!head)hint(S,'先用花洒打湿再搓');
  if(blocked&&!changed&&!head)hint(S,'这里还有泡沫，先冲干净');
  if(flowed>0)ev.push({type:'flow',amount:flowed});
  if(changed)S.version++;
  S.annoy=clamp(S.annoy,0,1);S.comfort=clamp(S.comfort,0,1);
  return ev;
}

// soaked = the fur above the water is more than half wet on average
function soaked(S){let w=0,n=0;for(let k=0;k<S.wet.length;k++)if(S.body[k]&&!S.under[k]){w+=S.wet[k];n++;}return n>0&&w/n>0.5;}
function progress(S){
  let p=[0,0,0,0];
  for(let k=0;k<S.wet.length;k++){if(!S.body[k]||S.under[k])continue;
    if(S.wet[k]>0.6||S.fluff[k]>0.7)p[0]++;
    if((S.foam[k]>0.5&&S.dust[k]<0.2)||(S.foam[k]<0.08&&S.dust[k]<0.12&&S.step>=2)||S.fluff[k]>0.7)p[1]++;
    if(S.foam[k]<0.08&&S.dust[k]<0.12)p[2]++;
    if(S.fluff[k]>0.7)p[3]++;}
  const n=Math.max(1,S.nBody);return p.map(v=>v/n);
}

// once per frame after apply(); returns events
function update(S,dt){
  const ev=[];S.t+=dt;
  const cross=S.annoy>=1;
  if(!S.touched){S.annoy-=(S.comfort>0.5?0.16:0.08)*dt;S.comfort-=0.1*dt;}
  else if(S.comfort>0.5)S.annoy-=0.04*dt;
  // getting cold: only while she is soaked, nobody touches her and the game is not paused (S.hold, e.g. the cat picker)
  S.shiverT=Math.max(0,S.shiverT-dt);
  if(S.touched||S.done||S.finishing||S.startT<0||S.shakeT>0||!soaked(S)){S.chill=0;S.chillNext=CHILL[0];}
  else if(!S.hold){S.chill+=dt;
    if(S.chill>=S.chillNext){S.chillNext+=CHILL[1];S.sneezes++;S.shiverT=SHIVER;
      S.annoy=Math.min(0.9,S.annoy+0.12*S.anger);   // a dent in her patience, never a shake by itself
      S.lastHint='湿着太久，她冷得打喷嚏了，快接着洗';S.hintT=3;ev.push({type:'sneeze'});}}
  S.touched=false;
  S.annoy=clamp(S.annoy,0,1);S.comfort=clamp(S.comfort,0,1);
  S.hissT=Math.max(0,S.hissT-dt);S.hissCd=Math.max(0,S.hissCd-dt);S.shockT=Math.max(0,S.shockT-dt);
  S.hintT=Math.max(0,S.hintT-dt);S.headHitT=Math.max(0,S.headHitT-dt);S.chinT=Math.max(0,S.chinT-dt);
  if(S.shakeT>0){S.shakeT=Math.max(0,S.shakeT-dt);}
  else if(cross&&!S.done&&!S.finishing){S.shakeT=0.9;S.annoy=0.35;S.shakes++;ev.push({type:'shake'});
    // a shake flings a little foam off and dries nothing; the cells near the outline lose some foam
    for(let k=0;k<S.foam.length;k++)if(S.foam[k]>0){S.foam[k]*=0.85;}S.version++;}
  const riseT=S.annoy>=0.8?0.5+0.5*(S.annoy-0.8)/0.2:0;
  S.rise+=(riseT-S.rise)*Math.min(1,dt*6);
  S.tubFoam=Math.max(0,S.tubFoam-0.01*dt);
  const p=progress(S);
  if(!S.finishing&&!S.done){
    while(S.step<4&&p[S.step]>=TH[S.step]){
      ev.push({type:'stepDone',step:S.step});S.fill={step:S.step,t:0.6};S.step++;S.unlocked=Math.max(S.unlocked,Math.min(3,S.step));
      if(S.step===4){S.finishing=1.2;ev.push({type:'finishing'});break;}
    }
    if(S.step===2&&S.hintT<=0&&p[2]>0.6&&p[2]<TH[2]){
      // rinsed, but dust is left where nobody scrubbed
      let left=0;for(let k=0;k<S.dust.length;k++)if(S.body[k]&&!S.under[k]&&S.foam[k]<0.08&&S.dust[k]>=0.12)left++;
      if(left>0)hint(S,'有的地方灰还在，切回浴球再搓一搓');
    }
  }
  // the last few cells of a finished step fill in by themselves (water runs over them, foam spreads), so nobody
  // has to hunt for a missed spot
  if(S.fill){
    const f=Math.min(1,dt/S.fill.t),st=S.fill.step;S.fill.t-=dt;
    for(let k=0;k<S.wet.length;k++){if(!S.area[k]||S.under[k])continue;
      if(st===0){S.wet[k]+=(1-S.wet[k])*f;}
      else if(st===1){if(!S.fur[k])continue;const tr=S.dust[k]*f;S.dust[k]-=tr;const fo=S.foam[k],nf=fo+(Math.max(fo,0.8)-fo)*f;S.foam[k]=nf;S.fd[k]=clamp((S.fd[k]*fo+tr*1.6)/Math.max(1e-6,nf),0,1);S.wet[k]=Math.max(S.wet[k],0.5);}
      else if(st===2){S.foam[k]*=1-f;S.dust[k]*=1-f;}}
    S.version++;if(S.fill.t<=0)S.fill=null;
  }
  if(S.finishing>0){
    const f=Math.min(1,dt/S.finishing);S.finishing-=dt;
    for(let k=0;k<S.wet.length;k++)if(S.area[k]&&!S.under[k]){S.foam[k]*=1-f;S.dust[k]*=1-f;S.wet[k]*=1-f;S.fluff[k]+=(1-S.fluff[k])*f;}
    S.version++;
    if(S.finishing<=0){S.finishing=0;S.done=true;S.endT=S.t;S.annoy=0;S.comfort=0.8;ev.push({type:'done'});}
  }
  return ev;
}

// ---------- a simple player, shared by the tests, the camera views and autoplay ----------
// sweeps the body in rows (top→bottom, so rinsed foam is pushed into rows it will visit next), scratches her chin when
// she gets cross, and goes back with the sponge to rinsed-but-dusty spots.
function botCreate(){return{path:null,idx:0,x:0.5,y:0.4,chin:0,tool:'shower',mode:''};}
function cellDone(S,k,mode){
  if(mode==='wet')return S.wet[k]>0.85||S.fluff[k]>0.7;
  if(mode==='foam')return S.foam[k]>0.7&&S.dust[k]<0.15;
  if(mode==='rinse')return S.foam[k]<0.05;
  if(mode==='scrub-dust')return S.dust[k]<0.1;
  if(mode==='dry')return S.fluff[k]>0.85;
  return true;
}
function botPath(S,mode){
  const pts=[],rowStep=2;let flip=false;
  for(let j=0;j<GH;j+=rowStep){
    const row=[];
    for(let i=0;i<GW;i++){const k=j*GW+i;if(S.body[k]&&!S.under[k]){
      let todo=false;for(let jj=j;jj<Math.min(GH,j+rowStep);jj++){const kk=jj*GW+i;if(S.body[kk]&&!S.under[kk]&&!cellDone(S,kk,mode))todo=true;}
      if(todo)row.push([(i+0.5)/GW,(j+1)/GH]);}}
    if(!row.length)continue;
    if(flip)row.reverse();flip=!flip;
    for(let q=0;q<row.length;q+=2)pts.push(row[q]);
  }
  return pts;
}
function botStep(S,B,dt){
  if(S.done||S.finishing||S.shakeT>0)return null;
  const h=S.data.head;
  if(B.chin>0||S.annoy>0.62){
    if(B.chin<=0)B.chin=2.5;B.chin-=dt;if(S.annoy<0.25)B.chin=0;
    const a=S.t*9,x=h.cx+Math.cos(a)*h.rx*0.35,y=h.cy+h.ry*0.62+Math.sin(a)*h.ry*0.12;
    const move=Math.hypot((x-B.x)*S.data.aspect,y-B.y);B.x=x;B.y=y;B.path=null;
    return{tool:'sponge',x,y,move};
  }
  let mode,tool;
  if(S.step===0){mode='wet';tool='shower';}
  else if(S.step===1){mode='foam';tool='sponge';}
  else if(S.step===2){
    let dusty=false;for(let k=0;k<S.dust.length;k++)if(S.body[k]&&!S.under[k]&&S.dust[k]>=0.12){dusty=true;break;}
    if(dusty){mode='scrub-dust';tool='sponge';}else{mode='rinse';tool='shower';}
  }else{mode='dry';tool='dryer';}
  if(!B.path||B.idx>=B.path.length||B.mode!==mode){B.path=botPath(S,mode);B.idx=0;B.mode=mode;if(!B.path.length)return null;}
  const tgt=B.path[B.idx],sp=0.9*dt;
  const dx=(tgt[0]-B.x)*S.data.aspect,dy=tgt[1]-B.y,d=Math.hypot(dx,dy);
  if(d>0.12){B.x=tgt[0];B.y=tgt[1];B.idx++;return{tool,x:B.x,y:B.y,move:0,lift:true};}   // lift the finger for long jumps (never drag across her face)
  if(d<=sp){B.x=tgt[0];B.y=tgt[1];B.idx++;}else{B.x+=dx/d*sp/S.data.aspect;B.y+=dy/d*sp;}
  B.tool=tool;
  return{tool,x:B.x,y:B.y,move:Math.min(d,sp)};
}
// run the bot for `seconds` of game time at a fixed step; stop early when until(S) is true
function botRun(S,B,seconds,until,dt){
  dt=dt||1/60;const evs=[];
  for(let t=0;t<seconds;t+=dt){
    const a=botStep(S,B,dt);
    if(a)for(const e of apply(S,a.tool,a.x,a.y,dt,a.move))evs.push(e);
    for(const e of update(S,dt))evs.push(e);
    if(until&&until(S))break;
  }
  return evs;
}
function expr(S){
  if(S.hissT>0)return'hiss';
  if(S.shakeT>0)return S.hissy?'hiss':'shock';
  if(S.shockT>0)return'shock';
  if(S.shiverT>0)return'annoyed';
  if(S.done)return'comfy';
  if(S.annoy>=0.55)return'annoyed';
  if(S.comfort>0.6)return'comfy';
  return'calm';
}
function stats(S){return{seconds:S.startT<0?0:Math.round(((S.done?S.endT:S.t)-S.startT)),hisses:S.hisses,shakes:S.shakes,complaints:S.complaints,sneezes:S.sneezes};}
const API={GW,GH,R,TH,TOOL_STEP,CHILL,SHIVER,soaked,create,apply,update,progress,expr,stats,inHead,inChin,rng,botCreate,botStep,botRun};
if(typeof module!=='undefined')module.exports=API;else root.BathCore=API;
})(typeof window!=='undefined'?window:globalThis);
