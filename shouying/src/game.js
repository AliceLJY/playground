// 收萤 page: drawing, sound, overlays and input. Rules live in core.js (ShouyingCore).
(function(){
'use strict';
const K=window.ShouyingCore,LEVELS=K.LEVELS,ROUND=K.ROUND;
const $=id=>document.getElementById(id);
const stage=$('stage'),cv=$('c'),ctx=cv.getContext('2d'),hud=$('hud');
const store={get(k){try{return localStorage.getItem(k);}catch(e){return null;}},set(k,v){try{localStorage.setItem(k,v);}catch(e){}}};
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd=(a,b)=>a+Math.random()*(b-a);
const Q=new URLSearchParams(location.search);
let W=390,H=664,DPR=1,dims=null,bg=null,spr={};
let lv=Math.min(LEVELS.length,Math.max(1,+store.get('shouying.lv')||1));
const bestKey=n=>'shouying.best.'+n;
const bests=LEVELS.map((_,i)=>+store.get(bestKey(i+1))||0);
let game=null,running=false,paused=false,frozen=false,viewing=false,endedAt=-1e9,fx=[],txt=[],multFlash=0,hint=1,seed=(Math.random()*1e9)|0;

/* ---------- sound (Web Audio, starts on the first tap) ---------- */
let ac=null,sOn=store.get('shouying.snd')!=='0';
const ICON_ON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const ICON_OFF='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
function drawSnd(){$('snd').innerHTML=sOn?ICON_ON:ICON_OFF;$('snd').setAttribute('aria-pressed',String(sOn));}
function audio(){
  if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)();}catch(e){ac=null;}}
  if(ac&&ac.state==='suspended')ac.resume().catch(()=>{});
}
function tone(f,d,type,v,slide,delay){
  if(!sOn||!ac)return;
  try{
    const t=ac.currentTime+(delay||0),o=ac.createOscillator(),g=ac.createGain();
    o.type=type||'sine';o.frequency.setValueAtTime(f,t);
    if(slide)o.frequency.exponentialRampToValueAtTime(f*slide,t+d);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v||.15,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+d);
    o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+d+.05);
  }catch(e){}
}
const PENT=[523.25,587.33,659.25,783.99,880,1046.5,1174.66,1318.51,1567.98,1760,2093];
const sCatch=(n,perfect,gold)=>{const f=PENT[Math.min(n,PENT.length-1)];tone(f,.4,'triangle',.2);tone(f*2,.22,'sine',.05);if(perfect)tone(f*1.5,.3,'sine',.07,0,.06);if(gold){tone(f*1.25,.35,'triangle',.12,0,.08);tone(f*1.5,.35,'triangle',.12,0,.16);}};
const sBurn=()=>{tone(180,.4,'sawtooth',.11,.45);tone(90,.3,'square',.05,.6);};
const sMiss=()=>tone(260,.14,'sine',.07,.7);
const sEnd=()=>[0,2,4,7].forEach((i,k)=>tone(PENT[i],.5,'triangle',.14,0,k*.11));
$('snd').addEventListener('click',e=>{e.stopPropagation();sOn=!sOn;store.set('shouying.snd',sOn?'1':'0');if(sOn)audio();drawSnd();});
drawSnd();

/* ---------- sprites & background ---------- */
function glowSprite(core,halo,size){
  const c=document.createElement('canvas'),s=Math.round(size*DPR);c.width=c.height=s;
  const g=c.getContext('2d'),h=s/2,gr=g.createRadialGradient(h,h,0,h,h,h);
  gr.addColorStop(0,'#fff');gr.addColorStop(.08,core);gr.addColorStop(.25,halo);gr.addColorStop(1,'rgba(0,0,0,0)');
  g.fillStyle=gr;g.fillRect(0,0,s,s);return c;
}
function makeSprites(){
  spr.f=glowSprite('#ecff9e','rgba(217,255,107,.35)',46);
  spr.g=glowSprite('#ffe27a','rgba(255,206,70,.42)',64);
  spr.e=glowSprite('#ff9a7d','rgba(255,91,69,.4)',46);
}
function makeBg(){
  const c=document.createElement('canvas');c.width=Math.round(W*DPR);c.height=Math.round(H*DPR);
  const g=c.getContext('2d');g.scale(DPR,DPR);
  const gr=g.createLinearGradient(0,0,0,H);
  gr.addColorStop(0,'#081c20');gr.addColorStop(.55,'#0d2e30');gr.addColorStop(1,'#14403a');
  g.fillStyle=gr;g.fillRect(0,0,W,H);
  const m=g.createRadialGradient(W*.78,H*.2,0,W*.78,H*.2,W*.55);
  m.addColorStop(0,'rgba(255,233,194,.10)');m.addColorStop(1,'rgba(255,233,194,0)');
  g.fillStyle=m;g.fillRect(0,0,W,H);
  g.fillStyle='rgba(255,240,215,.85)';g.beginPath();g.arc(W*.78,H*.2,11,0,7);g.fill();
  let sd=7;const sr=()=>(sd=(sd*16807)%2147483647)/2147483647;
  for(let i=0;i<70;i++){g.globalAlpha=.15+sr()*.45;g.fillStyle='#f3ecd8';g.fillRect(sr()*W,sr()*H*.7,1.2,1.2);}
  g.globalAlpha=1;
  // Lingnan rooftops: wok-ear gables and pitched roofs with upturned eaves, a few lit windows
  const base=H-Math.max(56,H*.085);
  g.fillStyle='#051416';
  let x=-10;
  while(x<W+10){
    const w=50+sr()*70,h=18+sr()*36,y=base-h;
    g.beginPath();g.moveTo(x,H);g.lineTo(x,y);
    if(sr()<.45){const e=24+w*.08;g.lineTo(x,y-3);g.quadraticCurveTo(x+w*.2,y-3,x+w*.24,y-e*.55);g.bezierCurveTo(x+w*.27,y-e*1.15,x+w*.73,y-e*1.15,x+w*.76,y-e*.55);g.quadraticCurveTo(x+w*.8,y-3,x+w,y-3);g.lineTo(x+w,y);}
    else{g.lineTo(x-4,y+3);g.quadraticCurveTo(x+w*.25,y-4,x+w*.5,y-14);g.quadraticCurveTo(x+w*.75,y-4,x+w+4,y+3);g.lineTo(x+w,y);}
    g.lineTo(x+w,H);g.closePath();g.fill();
    if(sr()<.6){g.fillStyle='rgba(255,207,122,.55)';g.fillRect(x+w*.35,y+h*.35,5,7);if(sr()<.5)g.fillRect(x+w*.6,y+h*.35,5,7);g.fillStyle='#051416';}
    x+=w+sr()*6;
  }
  g.fillStyle='rgba(217,255,107,.05)';g.fillRect(0,H-18,W,1);
  bg=c;
}

/* ---------- layout ---------- */
function resize(){
  const r=stage.getBoundingClientRect();
  W=Math.max(300,r.width);H=Math.max(240,r.height);DPR=Math.min(2,window.devicePixelRatio||1);
  cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);
  dims={W,H,top:hud.getBoundingClientRect().bottom-r.top+12,bot:H-Math.max(64,H*.1)-10};
  makeSprites();makeBg();
  if(game)game.layout(dims);
}
const ro=new ResizeObserver(resize);ro.observe(stage);
resize();

/* ---------- game flow ---------- */
// One line on the play screen at the start of each level, saying what this level asks for or what is new in it (AGENTS.md).
const LEVEL_HINTS=['萤火飞进灯圈时，点那个圈','萤火更快更密，圈里有红火星时别点','灯圈会飘，红火星一开局就有','萤火绕着飞，圈更小，看准了再点','点空圈也扣 1 秒，别乱点'];
function attract(){game=K.create({seed:(Math.random()*1e9)|0,level:lv,live:false,dims});running=false;}
function start(){
  audio();
  game=K.create({seed,level:lv,live:true,dims});seed=(Math.random()*1e9)|0;
  running=true;paused=false;fx=[];txt=[];multFlash=0;hint=1;
  $('hint').textContent='第'+lv+'关 · '+LEVELS[lv-1].n+' · '+LEVEL_HINTS[lv-1];
  $('ovStart').hidden=true;$('ovEnd').hidden=true;
  tone(PENT[0],.25,'triangle',.12);tone(PENT[4],.3,'triangle',.12,0,.1);
}
function end(){
  running=false;endedAt=performance.now();sEnd();
  const s=game.state,i=lv-1,isNew=s.score>bests[i]&&s.score>0;
  if(isNew){bests[i]=s.score;if(!viewing)store.set(bestKey(lv),String(s.score));}
  $('eTitle').textContent='时间到 · 第'+lv+'关 '+LEVELS[i].n;
  $('eScore').textContent=s.score.toLocaleString('zh-CN');
  $('eCombo').textContent=s.bestCombo;$('eCaught').textContent=s.caught;$('eBest').textContent=bests[i].toLocaleString('zh-CN');
  $('eNew').textContent=isNew?'新纪录':'';
  $('ovEnd').hidden=false;
  if(!frozen)setTimeout(()=>$('bAgain').focus({preventScroll:true}),50);
}
function renderLv(){
  $('lvs').innerHTML=LEVELS.map((c,i)=>'<button type="button" data-lv="'+(i+1)+'" aria-pressed="'+(i+1===lv)+'"><b>'+(i+1)+'</b><span>'+c.n+'</span><i>'+(bests[i]?bests[i].toLocaleString('zh-CN'):'—')+'</i></button>').join('');
  $('lvDesc').textContent='第'+lv+'关 · '+LEVELS[lv-1].n+'：'+LEVELS[lv-1].d;
}
function setLevel(n){lv=n;store.set('shouying.lv',String(lv));attract();renderLv();}
$('lvs').addEventListener('click',e=>{const b=e.target.closest('button[data-lv]');if(b){audio();setLevel(+b.dataset.lv);}});
$('bStart').addEventListener('click',start);
// The round ends mid-tapping and these buttons appear right under the thumb: ignore taps for the first 0.6 s.
const settled=()=>performance.now()-endedAt>600;
$('bAgain').addEventListener('click',()=>{if(settled())start();});
$('bMenu').addEventListener('click',()=>{if(!settled())return;$('ovEnd').hidden=true;attract();renderLv();$('ovStart').hidden=false;});
$('bResume').addEventListener('click',()=>{audio();paused=false;$('ovPause').hidden=true;last=performance.now();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running&&!paused&&!frozen){paused=true;$('ovPause').hidden=false;}});

/* ---------- input ---------- */
cv.addEventListener('pointerdown',e=>{
  e.preventDefault();
  if(!running||paused||frozen)return;
  const r=cv.getBoundingClientRect();game.tap(e.clientX-r.left,e.clientY-r.top);
},{passive:false});
['dblclick','gesturestart','contextmenu'].forEach(t=>stage.addEventListener(t,e=>e.preventDefault()));
stage.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});

/* ---------- events from the rules -> effects and sound ---------- */
function burst(x,y,c,n){for(let i=0;i<n;i++){const a=rnd(0,6.28),s=rnd(40,170);fx.push({type:'p',x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,age:0,life:rnd(.35,.7),c});}}
function ring(x,y,r,c,life,delay){fx.push({type:'ring',x,y,r,age:-(delay||0),life,c});}
function handle(e){
  const R=game.state.R;
  if(e.type==='none')ring(e.x,e.y,6,'rgba(243,236,216,.35)',.35);
  else if(e.type==='burn'){
    for(const p of e.embers)burst(p.x,p.y,'#ff5b45',14);
    txt.push({x:e.x,y:e.y-R*.2,s:'烫！-'+e.sec+'秒',c:'#ff5b45',age:0,size:22});
    ring(e.x,e.y,R,'#ff5b45',.5);sBurn();try{navigator.vibrate&&navigator.vibrate(60);}catch(err){}
  }else if(e.type==='miss'){
    sMiss();txt.push({x:e.x,y:e.y,s:e.sec?'空 -'+e.sec+'秒':'空',c:'rgba(243,236,216,.6)',age:0,size:18});
    ring(e.x,e.y,R*.9,'rgba(243,236,216,.4)',.3);
  }else if(e.type==='catch'){
    for(const f of e.flies)burst(f.x,f.y,f.kind==='g'?'#ffd34d':'#d9ff6b',f.perfect?16:10);
    if(e.multUp)multFlash=1;
    txt.push({x:e.x,y:e.y-R*.15,s:'+'+e.gain,c:e.gold?'#ffd34d':'#ecff9e',age:0,size:26});
    if(e.perfect)txt.push({x:e.x,y:e.y+R*.45,s:'正中',c:'#f3ecd8',age:0,size:15});
    if(e.gold)txt.push({x:e.x,y:e.y+R*.85,s:'+3秒',c:'#ffd34d',age:0,size:15});
    ring(e.x,e.y,R,e.gold?'#ffd34d':'#d9ff6b',.55);ring(e.x,e.y,R*.6,'#f3ecd8',.5,.08);
    sCatch(e.combo-1,e.perfect,e.gold);
  }else if(e.type==='over')end();
}

/* ---------- update & draw ---------- */
function update(dt){
  if(paused||frozen)return;
  game.step(dt);
  const ev=game.state.events.splice(0);for(const e of ev)handle(e);
  if(running&&game.state.el>4)hint=Math.max(0,hint-dt*.6);
  for(let i=fx.length-1;i>=0;i--){const p=fx[i];p.age+=dt;if(p.type==='p'){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.93;p.vy*=.93;}if(p.age>p.life)fx.splice(i,1);}
  for(let i=txt.length-1;i>=0;i--){const t=txt[i];t.age+=dt;if(t.age>.9)txt.splice(i,1);}
  multFlash=Math.max(0,multFlash-dt*1.6);
}
const scEl=$('sc'),ttEl=$('tt'),barI=document.querySelector('#bar i'),barEl=$('bar'),hintEl=$('hint');
let shownScore=-1,shownT=-1;
function draw(){
  const s=game.state,R=s.R;
  ctx.setTransform(DPR,0,0,DPR,0,0);
  if(bg)ctx.drawImage(bg,0,0,W,H);
  if(s.live&&s.mult>1){
    ctx.save();ctx.globalAlpha=.1+multFlash*.22;
    ctx.fillStyle='#f3ecd8';ctx.textAlign='center';ctx.textBaseline='middle';
    const fsz=Math.min(W*.5,H*.3);ctx.font='800 '+fsz+'px system-ui, sans-serif';
    const k=1+(reduce?0:multFlash*.08);ctx.translate(W/2,(s.top+s.bot)/2);ctx.scale(k,k);
    ctx.fillText('×'+s.mult,0,0);ctx.restore();
  }
  for(const l of s.lan){
    if(l.a<=0)continue;
    const lit=l.lit&&!l.ember,hot=l.ember||l.hot>0;
    const col=hot?'#ff5b45':lit?'#d9ff6b':'rgba(255,233,194,.55)';
    const sc=.7+.3*Math.min(1,l.a)+l.pulse*.15;
    ctx.save();ctx.globalAlpha=Math.min(1,l.a);ctx.translate(l.x,l.y);ctx.scale(sc,sc);
    const g=ctx.createRadialGradient(0,0,0,0,0,R*1.15);
    g.addColorStop(0,hot?'rgba(255,91,69,.20)':lit?'rgba(217,255,107,.22)':'rgba(255,233,194,.07)');g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,R*1.15,0,7);ctx.fill();
    ctx.strokeStyle=col;ctx.lineWidth=lit||hot?2.6:1.5;
    ctx.setLineDash(lit||hot?[]:[5,7]);ctx.lineDashOffset=-l.age*10;
    ctx.beginPath();ctx.arc(0,0,R,0,7);ctx.stroke();
    ctx.setLineDash([]);ctx.globalAlpha*=.4;ctx.lineWidth=1;
    ctx.beginPath();ctx.arc(0,0,R*.42,0,7);ctx.stroke();
    ctx.globalAlpha=Math.min(1,l.a);
    ctx.fillStyle=col;ctx.fillRect(-4,-R-5,8,4);ctx.fillRect(-1,R+1,2,8);
    ctx.beginPath();ctx.arc(0,0,2.4,0,7);ctx.fill();
    ctx.restore();
  }
  ctx.lineCap='round';
  for(const f of s.flies){
    const c=f.kind==='e'?'255,91,69':f.kind==='g'?'255,211,77':'217,255,107';
    for(let i=2;i<f.tr.length;i+=2){
      ctx.strokeStyle='rgba('+c+','+(i/f.tr.length*.35)+')';ctx.lineWidth=i/f.tr.length*3;
      ctx.beginPath();ctx.moveTo(f.tr[i-2],f.tr[i-1]);ctx.lineTo(f.tr[i],f.tr[i+1]);ctx.stroke();
    }
    const z=f.kind==='g'?64:46,flick=f.kind==='f'?.82+.18*Math.sin(f.ph*3):1;
    ctx.globalAlpha=flick;ctx.drawImage(spr[f.kind],f.x-z/2,f.y-z/2,z,z);ctx.globalAlpha=1;
    if(f.kind==='e'){
      ctx.save();ctx.translate(f.x,f.y);ctx.rotate(f.rot);ctx.strokeStyle='#ffb3a3';ctx.lineWidth=2;
      ctx.beginPath();for(let k=0;k<4;k++){ctx.moveTo(0,0);ctx.lineTo(Math.cos(k*1.571)*8,Math.sin(k*1.571)*8);}ctx.stroke();ctx.restore();
    }
  }
  for(const p of fx){
    if(p.age<0)continue;const k=p.age/p.life;
    if(p.type==='ring'){ctx.strokeStyle=p.c;ctx.globalAlpha=1-k;ctx.lineWidth=3*(1-k)+.5;ctx.beginPath();ctx.arc(p.x,p.y,p.r*(1+k*.6),0,7);ctx.stroke();}
    else{ctx.fillStyle=p.c;ctx.globalAlpha=1-k;ctx.beginPath();ctx.arc(p.x,p.y,2.2*(1-k)+.6,0,7);ctx.fill();}
  }
  ctx.globalAlpha=1;ctx.textAlign='center';ctx.textBaseline='middle';
  for(const t of txt){
    const k=t.age/.9;ctx.globalAlpha=k<.7?1:1-(k-.7)/.3;
    ctx.font='800 '+t.size+'px system-ui, "PingFang SC", sans-serif';
    ctx.fillStyle=t.c;ctx.fillText(t.s,t.x,t.y-k*36);
  }
  ctx.globalAlpha=1;
  const score=s.live?s.score:0,tl=s.live?s.t:ROUND;
  if(shownScore!==score){shownScore=score;scEl.textContent=score.toLocaleString('zh-CN');}
  const ts=Math.ceil(tl);if(shownT!==ts){shownT=ts;ttEl.textContent=ts;}
  barI.style.transform='scaleX('+(tl/ROUND)+')';
  barEl.classList.toggle('low',running&&tl<10);
  hintEl.style.opacity=running?hint:0;
}
let last=performance.now();
function loop(now){
  const dt=Math.min(.05,(now-last)/1000);last=now;
  update(dt);draw();requestAnimationFrame(loop);
}

/* ---------- fixed views: ?view=hero | stress | over, with optional &seed= ---------- */
function fixedView(v){
  const plan={hero:{level:1,pilot:'precise',at:20},stress:{level:5,pilot:'human',at:40},over:{level:3,pilot:'human',at:99}}[v];
  if(!plan)return false;
  viewing=true;lv=plan.level;seed=+Q.get('seed')||7;start();hint=0; // an autopilot's score is never saved as the visitor's best
  const pl=K.pilot(plan.pilot,seed);let n=0;
  while(running&&game.state.el<plan.at&&n++<120*90){pl(game);game.step(K.CFG.step);for(const e of game.state.events.splice(0))if(e.type==='over'||e.type==='catch')handle(e);fx=[];txt=[];}
  frozen=plan.at<99;document.documentElement.dataset.view=v;
  document.documentElement.dataset.viewLevel=String(lv);document.documentElement.dataset.viewEl=game.state.el.toFixed(2);
  return true;
}

/* ---------- playtest hook (optional; normal play never depends on it) ---------- */
window.__PLAYTEST__={
  ready:true,
  snapshot:()=>{const s=game.state;return{level:s.level,live:s.live,phase:s.phase,t:+s.t.toFixed(2),el:+s.el.toFixed(2),score:s.score,combo:s.combo,mult:s.mult,caught:s.caught,burns:s.burns,misses:s.misses,flies:s.flies.length,rings:s.lan.map(l=>({x:Math.round(l.x),y:Math.round(l.y),st:l.st,lit:!!l.lit,ember:!!l.ember})),R:+s.R.toFixed(1)};},
  reset:()=>{start();},
  setSeed:n=>{seed=n|0;},
  step:ms=>{const n=Math.round(ms/1000/K.CFG.step);for(let i=0;i<n;i++)game.step(K.CFG.step);for(const e of game.state.events.splice(0))handle(e);draw();}
};

renderLv();
if(!fixedView(Q.get('view')))attract();
requestAnimationFrame(loop);
})();
