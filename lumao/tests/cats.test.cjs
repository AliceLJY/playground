// The cats you can pick: every one can be pleased, each temper really differs, and every picture the page will ask for exists.
// Measured on the real simulation in core.js with each cat's own numbers from cats.js.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../src/core.js'),{CATS,sessionOpt}=require('../src/cats.js');
const ROOT=path.join(__dirname,'..'),IDS=Object.keys(CATS);
const SP=0.28,down=s=>C.petLine(s,[SP,0.15],[SP,0.9],0.35),up=s=>C.petLine(s,[SP,0.9],[SP,0.15],0.35);
// keep stroking with the grain, a short pause between strokes (shorter than the rest that lets her calm down)
function strokeUntil(cat,pose,max){
  const s=C.createSession(sessionOpt(cat,pose));let happyAt=null,warnAt=null;
  for(let i=1;i<=max&&warnAt==null;i++){down(s);C.rest(s,0.1);if(happyAt==null&&s.cat.happy)happyAt=i;if(s.cat.state==='warn'||s.cat.state==='bite')warnAt=i;}
  return{happyAt,warnAt,hairs:s.fur.hand.total};
}
const dirOf=(c,p)=>c==='xiaoju'?path.join(ROOT,'assets',p):path.join(ROOT,'assets','cats',c,p);

test('cats: every cat purrs before she has had enough, and every cat does have enough in the end',()=>{
  for(const c of IDS){const r=strokeUntil(c,'stand',120);
    assert.ok(r.happyAt!=null&&r.happyAt<=14,`${c}: purring after ${r.happyAt} strokes with the grain, want within 14`);
    assert.ok(r.warnAt!=null,`${c}: never warns in 120 strokes, so there is nothing to read`);
    assert.ok(r.warnAt>=r.happyAt+2,`${c}: warns at stroke ${r.warnAt}, purrs at ${r.happyAt}; want at least 2 strokes of purring first`);
    assert.ok(r.warnAt>=6,`${c}: warns at stroke ${r.warnAt}; nobody learns a cat that snaps before the sixth stroke`);}
});

test('cats: tempers differ the way their cards say',()=>{
  const w=Object.fromEntries(IDS.map(c=>[c,strokeUntil(c,'stand',200)]));
  assert.ok(w.sanhua.warnAt<=w.xiaoju.warnAt-5,`三花 warns at ${w.sanhua.warnAt}, 小橘 at ${w.xiaoju.warnAt}: the touchy one must be clearly sooner`);
  assert.ok(w.lanmao.warnAt>=w.xiaoju.warnAt+5&&w.budou.warnAt>=w.xiaoju.warnAt+5,`蓝猫 ${w.lanmao.warnAt} and 布偶 ${w.budou.warnAt} must outlast 小橘 ${w.xiaoju.warnAt}`);
  assert.ok(w.heimao.happyAt>=w.xiaoju.happyAt+2,`黑猫 warms up at ${w.heimao.happyAt}, 小橘 at ${w.xiaoju.happyAt}: the aloof one is slower`);
  assert.ok(w.budou.happyAt<w.xiaoju.happyAt,`布偶 purrs at ${w.budou.happyAt}, 小橘 at ${w.xiaoju.happyAt}: the clingy one is sooner`);
  // 布偶 sheds: over the same eight strokes she leaves clearly more on the hand
  const hairs=c=>{const s=C.createSession(sessionOpt(c,'stand'));for(let i=0;i<8;i++){down(s);C.rest(s,0.1);}return s.fur.hand.total;};
  assert.ok(hairs('budou')>=hairs('xiaoju')*1.4,`布偶 ${hairs('budou')} hairs, 小橘 ${hairs('xiaoju')} after 8 strokes`);
  // 狸花 looks back at the first stroke against the grain, 小橘 needs the second
  const lookAt=c=>{const s=C.createSession(sessionOpt(c,'stand'));for(let i=1;i<=6;i++){up(s);C.rest(s,0.15);if(s.cat.look)return i;}return 99;};
  assert.ok(lookAt('lihua')<lookAt('xiaoju'),`狸花 looks back at stroke ${lookAt('lihua')}, 小橘 at ${lookAt('xiaoju')}`);
});

test('cats: the belly is a trap on every cat, and sooner than her back',()=>{
  for(const c of IDS){const b=strokeUntil(c,'belly',120),s=strokeUntil(c,'stand',200);
    assert.ok(b.warnAt!=null&&b.warnAt<s.warnAt,`${c}: belly warns at ${b.warnAt}, back at ${s.warnAt}`);}
});

test('cats: every picture the page asks for is there, with the states its data lists',()=>{
  const WANT={stand:['purr','look','warn','bite','lick'],belly:['purr','look','warn','bite','lick'],sleep:['drowsy','awake','purr','look','warn','bite','lick']};
  for(const c of IDS){
    assert.ok(fs.existsSync(c==='xiaoju'?path.join(ROOT,'assets','thumb.webp'):path.join(ROOT,'assets','cats',c,'thumb.webp')),`${c}: face for the picker`);
    for(const p of Object.keys(WANT)){const d=dirOf(c,p),k=JSON.parse(fs.readFileSync(path.join(d,'data.json'),'utf8'));
      assert.deepEqual(k.states,WANT[p],`${c}/${p}: states`);
      assert.equal(k.mask.length,100);assert.ok(k.mask.every(r=>r.length===56),`${c}/${p}: fur mask is 56×100`);
      const on=k.mask.join('').split('1').length-1;assert.ok(on>2500&&on<5400,`${c}/${p}: ${on} fur cells on; want a body's worth (2500–5400 of 5600)`);
      for(const n of ['base',...k.states])assert.ok(fs.statSync(path.join(d,`cat-${n}.webp`)).size>4000,`${c}/${p}: cat-${n}.webp`);
      assert.ok(fs.statSync(path.join(d,'cat-masks.png')).size>4000,`${c}/${p}: masks`);}
  }
});
