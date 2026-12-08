// node tests for 三花不想洗澡: node tests/core.test.cjs
const fs=require('fs'),path=require('path'),assert=require('assert');
const C=require('../src/core.js');
const win={};
new Function('window',fs.readFileSync(path.join(__dirname,'../src/cats/index.js'),'utf8'))(win);
const LIST=win.BathCatList,ready=LIST.filter(c=>fs.existsSync(path.join(__dirname,`../src/cats/${c.id}.js`)));
for(const c of ready)new Function('window',fs.readFileSync(path.join(__dirname,`../src/cats/${c.id}.js`),'utf8'))(win);
const D=win.BathCats.sanhua;
let fails=0,n=0;
function t(name,fn){n++;try{fn();console.log('ok  ',name);}catch(e){fails++;console.log('FAIL',name,'\n     ',e.message);}}
const body=S=>{const r=[];for(let k=0;k<S.wet.length;k++)if(S.body[k]&&!S.under[k])r.push(k);return r;};
const cellXY=k=>[((k%C.GW)+0.5)/C.GW,(Math.floor(k/C.GW)+0.5)/C.GH];
function centre(S){ // a body cell in the middle of the chest
  let best=null,bd=9;for(const k of body(S)){const[x,y]=cellXY(k),d=Math.hypot(x-0.5,y-0.45);if(d<bd){bd=d;best=k;}}return cellXY(best);}

t('data: body cells exist, head is above the water, aspect sane',()=>{
  const S=C.create(D,7);assert(S.nBody>300,'body cells '+S.nBody);assert(D.head.cy<D.waterY);assert(D.aspect>0.6&&D.aspect<0.9);
  for(const k of body(S))assert(S.dust[k]>=0.3,'every body cell starts dusty');
});
t('1 shower only touches cells within the radius',()=>{
  const S=C.create(D,7),[x,y]=centre(S);const before=Float32Array.from(S.wet);
  C.apply(S,'shower',x,y,0.1,0);
  let near=0;for(let k=0;k<S.wet.length;k++){if(S.wet[k]===before[k])continue;const[cx,cy]=cellXY(k);const d=Math.hypot((cx-x)*D.aspect,cy-y);assert(d<=C.R+1e-9,'changed cell outside radius: '+d.toFixed(3));near++;}
  assert(near>10,'changed '+near);
});
t('2a sponge on dry fur makes no foam',()=>{
  const S=C.create(D,7);S.unlocked=1;const[x,y]=centre(S);
  for(let q=0;q<60;q++)C.apply(S,'sponge',x+0.03*Math.sin(q),y,1/60,0.02);
  assert.strictEqual(S.foam.reduce((a,b)=>a+b,0),0);
});
t('2b rinsing without scrubbing leaves the dust: rinse progress < 10%',()=>{
  const S=C.create(D,7),B=C.botCreate();
  C.botRun(S,B,60,S=>S.step>=1);assert.strictEqual(S.step,1,'wetting finished');
  S.unlocked=2;S.step=2; // cheat past scrubbing
  for(let k=0;k<20;k++)for(const kk of body(S)){const[x,y]=cellXY(kk);if(kk%7===0)C.apply(S,'shower',x,y,1/30,0);}
  const p=C.progress(S);assert(p[2]<0.1,'rinse progress '+p[2].toFixed(3));
});
t('3 the bot finishes the bath within 3 minutes of game time; every value stays in 0..1',()=>{
  const S=C.create(D,7),B=C.botCreate();const evs=C.botRun(S,B,180,S=>S.done);
  assert(S.done,'not done; step '+S.step+' progress '+C.progress(S).map(v=>v.toFixed(2)));
  for(const a of ['wet','foam','fd','dust','fluff'])for(const v of S[a])assert(v>=-1e-6&&v<=1+1e-6,a+' out of range '+v);
  const st=C.stats(S);console.log('      bath took',st.seconds,'s, hissed',st.hisses,', shook',st.shakes,', steps',evs.filter(e=>e.type==='stepDone').length);
  assert(st.seconds<=180);
});
t('4 water on the face → hiss within 0.1 s, at most once per 1.2 s',()=>{
  const S=C.create(D,7),h=D.head;let ev=[];
  for(let q=0;q<6;q++){ev=ev.concat(C.apply(S,'shower',h.cx,h.cy,1/60,0));C.update(S,1/60);}
  assert.strictEqual(C.expr(S),'hiss');assert.strictEqual(S.hisses,1);assert.strictEqual(ev.filter(e=>e.type==='hiss').length,1);
  for(let q=0;q<60;q++){C.apply(S,'shower',h.cx,h.cy,1/60,0);C.update(S,1/60);}
  assert(S.hisses<=2,'hisses after 1.1 s more: '+S.hisses);
});
t('5a spraying her body without a break: airplane ears, then standing up, then a shake that resets to 0.35',()=>{
  const S=C.create(D,7),[x,y]=centre(S);let ears=-1,stand=-1,shake=-1;
  for(let q=0;q<60*40&&shake<0;q++){C.apply(S,'shower',x+0.1*Math.sin(q/20),y,1/60,0);const ev=C.update(S,1/60);
    if(ears<0&&C.expr(S)==='annoyed')ears=S.t;if(stand<0&&S.rise>0.3)stand=S.t;if(ev.some(e=>e.type==='shake'))shake=S.t;}
  assert(ears>0&&stand>ears&&shake>stand,`order ears ${ears} stand ${stand} shake ${shake}`);
  assert(Math.abs(S.annoy-0.35)<1e-6);assert.strictEqual(S.shakes,1);
});
t('5b chin scratches every few seconds keep her from shaking through a whole bath',()=>{
  const S=C.create(D,7),B=C.botCreate();C.botRun(S,B,180,S=>S.done);assert(S.done);assert.strictEqual(S.shakes,0,'shakes '+S.shakes);
});
t('5c a shake blocks input for 0.9 s',()=>{
  const S=C.create(D,7);S.annoy=1;C.update(S,1/60);assert(S.shakeT>0);
  const[x,y]=centre(S);const before=S.wet.reduce((a,b)=>a+b,0);C.apply(S,'shower',x,y,0.1,0);
  assert.strictEqual(S.wet.reduce((a,b)=>a+b,0),before);
});
t('6 rinsed foam slides into the cell below (it rises, then falls)',()=>{
  const S=C.create(D,7);const[x,y]=centre(S);
  for(const k of body(S)){S.wet[k]=1;S.foam[k]=1;S.fd[k]=0.5;S.dust[k]=0;}
  const k0=Math.floor(y*C.GH)*C.GW+Math.floor(x*C.GW),kb=k0+C.GW;
  for(const k of body(S))if(k!==kb&&k!==k0)S.foam[k]=1;S.foam[kb]=0.3;
  // rinse only the upper cell with a narrow pass: aim a little above it so the lower cell is outside the radius
  const up=y-C.R*0.9;C.apply(S,'shower',x,up,1/30,0);
  const mid=S.foam[kb];assert(mid>0.3,'foam below rose: '+mid.toFixed(3));
  for(let q=0;q<40;q++)C.apply(S,'shower',x,(Math.floor(kb/C.GW)+0.5)/C.GH,1/30,0);
  assert(S.foam[kb]<mid,'then rinsed away');
});
t('7 dryer will not fluff foamy fur; sponge on the chin calms her',()=>{
  const S=C.create(D,7);S.unlocked=3;const[x,y]=centre(S);
  for(const k of body(S)){S.wet[k]=1;S.foam[k]=0.8;}
  for(let q=0;q<60;q++)C.apply(S,'dryer',x,y,1/60,0);assert.strictEqual(S.fluff.reduce((a,b)=>a+b,0),0);
  const T=C.create(D,7);T.unlocked=1;T.annoy=0.7;const h=D.head;
  for(let q=0;q<120;q++){C.apply(T,'sponge',h.cx+0.02*Math.sin(q/3),h.cy+h.ry*0.6,1/60,0.01);C.update(T,1/60);}
  assert(T.annoy<0.4,'annoy '+T.annoy.toFixed(2));assert(T.comfort>0.5,'comfort '+T.comfort.toFixed(2));
});
t('8 stroke cost < 0.5 ms',()=>{
  const S=C.create(D,7);S.unlocked=3;const[x,y]=centre(S);const t0=process.hrtime.bigint();
  for(let q=0;q<1000;q++)C.apply(S,['shower','sponge','dryer'][q%3],x+0.1*Math.sin(q),y,1/60,0.01);
  const ms=Number(process.hrtime.bigint()-t0)/1e6/1000;assert(ms<0.5,ms.toFixed(3)+' ms');
});
t('9 reset gives fresh stats',()=>{const S=C.create(D,7);const st=C.stats(S);assert.deepStrictEqual(st,{seconds:0,hisses:0,shakes:0,complaints:0,sneezes:0});});
t('10 every cat in the list has its data, a head above the water, and the bot can bathe her within 3 minutes',()=>{
  assert.strictEqual(ready.length,LIST.length,'missing data: '+LIST.filter(c=>!ready.includes(c)).map(c=>c.id));
  for(const c of LIST){const d=win.BathCats[c.id];assert(d.w===D.w&&d.h===D.h,c.id+' picture size');assert(d.head.cy<d.waterY,c.id+' head under water');
    for(const h of ['calm','annoyed','comfy','shock'])assert(d.heads[h],c.id+' lacks head '+h);if(c.hissy)assert(d.heads.hiss,c.id+' hisses but has no hiss face');
    const S=C.create(d,7,c),B=C.botCreate();assert(S.nBody>250,c.id+' body cells '+S.nBody);C.botRun(S,B,180,S=>S.done);assert(S.done,c.id+' not finished, progress '+C.progress(S).map(v=>v.toFixed(2)));}
});
t('11 Xiaoju never hisses: water on her face gets a complaint and a startled face',()=>{
  const c=LIST.find(c=>c.id==='xiaoju'),d=win.BathCats.xiaoju||D,S=C.create(d,7,c),h=d.head;let ev=[];
  for(let q=0;q<90;q++){ev=ev.concat(C.apply(S,'shower',h.cx,h.cy,1/60,0));C.update(S,1/60);}
  assert.strictEqual(S.hisses,0);assert(S.complaints>=1&&ev.some(e=>e.type==='complain'));assert.notStrictEqual(C.expr(S),'hiss');
});
t('12 a short-tempered cat shakes sooner than a patient one under the same spraying',()=>{
  const when=c=>{const S=C.create(D,7,c),[x,y]=centre(S);for(let q=0;q<60*60;q++){C.apply(S,'shower',x,y,1/60,0);if(C.update(S,1/60).some(e=>e.type==='shake'))return S.t;}return 1e9;};
  const lihua=when(LIST.find(c=>c.id==='lihua')),xiaoju=when(LIST.find(c=>c.id==='xiaoju'));
  assert(lihua<xiaoju*0.6,`lihua ${lihua.toFixed(1)} s, xiaoju ${xiaoju.toFixed(1)} s`);
});
// ---- getting cold: left soaked and untouched she sneezes, shivers and loses a little patience ----
function soakedAndLeft(c){const S=C.create(D,7,c),B=C.botCreate();C.botRun(S,B,60,S=>S.step>=1);assert(C.soaked(S),'soaked after wetting');return S;}
function idle(S,sec){const ev=[];for(let q=0;q<Math.round(sec*60);q++)for(const e of C.update(S,1/60))ev.push(e);return ev;}
t('13a soaked and left alone: no sneeze before 20 s, one at 20 s with a shiver, an annoyed face and a hint',()=>{
  const S=soakedAndLeft();let ev=idle(S,19.8);assert.strictEqual(ev.filter(e=>e.type==='sneeze').length,0,'sneezed too early');
  const before=S.annoy;ev=idle(S,0.4);
  assert.strictEqual(ev.filter(e=>e.type==='sneeze').length,1);assert.strictEqual(S.sneezes,1);
  assert(S.shiverT>1.2,'shiver '+S.shiverT);assert.strictEqual(C.expr(S),'annoyed');assert(S.annoy>before+0.08,`annoy ${before.toFixed(2)} -> ${S.annoy.toFixed(2)}`);
  assert(S.hintT>0&&/喷嚏/.test(S.lastHint),'hint '+S.lastHint);
  idle(S,1.7);assert.strictEqual(S.shiverT,0,'shiver ends');assert.notStrictEqual(C.expr(S),'annoyed');
});
t('13b still left alone: another sneeze every 12 s, and the sneezes never make her shake',()=>{
  const S=soakedAndLeft();const ev=idle(S,20.1+12*4);
  assert.strictEqual(ev.filter(e=>e.type==='sneeze').length,5);assert.strictEqual(S.shakes,0);assert(S.annoy<=0.9);
  const L=LIST.find(c=>c.id==='lihua'),T=soakedAndLeft(L);idle(T,19.9);T.annoy=0.95;idle(T,1);assert.strictEqual(T.sneezes,1);assert.strictEqual(T.shakes,0,'short-tempered lihua shook from a sneeze');
});
t('13c no sneeze when dry, before the bath, after it, or while touched now and then',()=>{
  const A=C.create(D,7);assert.strictEqual(idle(A,60).filter(e=>e.type==='sneeze').length,0,'never-touched dry cat');
  const B=C.create(D,7),[x,y]=centre(B);C.apply(B,'shower',x,y,1/60,0);idle(B,60);assert.strictEqual(B.sneezes,0,'one drop of water is not soaked');
  const S=soakedAndLeft(),[cx,cy]=centre(S);
  for(let r=0;r<6;r++){idle(S,15);C.apply(S,'shower',cx,cy,1/60,0);}idle(S,15);assert.strictEqual(S.sneezes,0,'a touch every 15 s resets the chill');
  const E=C.create(D,7),Bt=C.botCreate();C.botRun(E,Bt,180,S=>S.done);assert(E.done);idle(E,60);assert.strictEqual(E.sneezes,0,'after the bath');
  assert.strictEqual(C.stats(E).sneezes,0,'the bot never stops long enough to sneeze');
});
t('13d hold (the cat picker is open) pauses the chill without resetting it',()=>{
  const S=soakedAndLeft();idle(S,15);S.hold=true;idle(S,60);assert.strictEqual(S.sneezes,0,'sneezed behind the picker');
  S.hold=false;const ev=idle(S,5.2);assert.strictEqual(ev.filter(e=>e.type==='sneeze').length,1,'the 15 s before the picker still count');
});
// ---- the page before any script has run ----
t('14 index.html names no particular cat in the patience label (with ?cat= the page used to flash 「三花的耐心」 first)',()=>{
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),m=html.match(/id="moodName">([^<]*)</);
  assert(m,'the patience label is in the page');
  for(const c of LIST)assert(!m[1].includes(c.name),`the label starts as 「${m[1]}」, which names ${c.name}`);
  const g=fs.readFileSync(path.join(__dirname,'../src/game.js'),'utf8');
  assert(g.indexOf("$('moodName').textContent=CAT.name")<g.indexOf('function loadCat('),'game.js names the cat before it starts loading her pictures');
});
console.log(`${n-fails}/${n} passed`);process.exit(fails?1:0);
