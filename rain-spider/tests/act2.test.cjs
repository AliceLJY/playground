// Act two rules: the swinging spider on the balcony. Run in this folder: node --test tests/*.test.cjs
const test=require('node:test');
const assert=require('node:assert/strict');
const A=require('../src/act2.js');
const {play}=require('./sim2.cjs');
const SEEDS=Array.from({length:30},(_,i)=>i+1);
const sum=(rs,k)=>rs.reduce((a,r)=>a+r[k],0);

test('doing nothing loses: it lowers itself, leaps three times, and the act ends',()=>{
  for(const seed of SEEDS.slice(0,10)){const r=play(seed,'idle');assert.equal(r.lost,true);assert.equal(r.bites,3);assert.ok(r.t>20&&r.t<70,'took '+r.t);}
});

test('leading the swing pays: aiming where it will be hits clearly more than aiming where it is',()=>{
  const lead=SEEDS.map(s=>play(s,'lead')),naive=SEEDS.map(s=>play(s,'naive'));
  const accL=sum(lead,'hits')/sum(lead,'throws'),accN=sum(naive,'hits')/sum(naive,'throws');
  assert.ok(accL>0.9,'lead accuracy '+accL.toFixed(2));
  assert.ok(accL-accN>0.05,'lead '+accL.toFixed(2)+' vs naive '+accN.toFixed(2));
  assert.ok(naive.some(r=>r.misses>0),'aiming at where it is must sometimes miss, or the swing does not matter');
});

test('an ordinary player wins most games in 15-50 s',()=>{
  const rs=SEEDS.map(s=>play(s,'human')),won=rs.filter(r=>r.won);
  assert.ok(won.length>=24,'won '+won.length+'/30');
  const avg=sum(won,'t')/won.length;assert.ok(avg>15&&avg<50,'average '+avg.toFixed(1));
});

test('difficulty has two sides: a sloppy player neither always wins nor always loses, and does get bitten',()=>{
  const rs=SEEDS.map(s=>play(s,'sloppy')),won=rs.filter(r=>r.won).length;
  assert.ok(won>=3&&won<=24,'sloppy won '+won+'/30');
  assert.ok(rs.some(r=>r.bites>0));
});

test('lives carry over from act one: with one life left, the first leap ends it',()=>{
  const r=play(3,'idle',{lives:1});assert.equal(r.lost,true);assert.equal(r.bites,1);
});

test('the swing stays on screen for narrow and wide screens',()=>{
  for(const X of [0.55,0.75,1.4]){
    for(const seed of SEEDS.slice(0,8)){
      const s=A.create(seed,{X});let worst=0;
      for(let i=0;i<60*40&&!s.over;i++){A.step(s,1/60);const b=A.body(s);if(s.phase==='drop'||s.phase==='climb'||s.phase==='crawl')worst=Math.max(worst,Math.abs(b.bx)/X);}
      assert.ok(worst<=0.95,'X '+X+' seed '+seed+' body reached '+worst.toFixed(2)+' of the half width');
    }
  }
});

test('it really swings and really climbs back up between drops (the sample contains both)',()=>{
  const s=A.create(9,{X:0.7});let maxTheta=0,climbs=0;
  for(let i=0;i<60*60&&!s.over;i++){A.step(s,1/60);maxTheta=Math.max(maxTheta,Math.abs(s.theta));
    if(i%20===0&&A.hittable(s)&&s.phase!=='lunge'){const b=A.body(s);A.throwAt(s,b.bx,b.by);}
    for(const e of A.drainEvents(s))if(e.type==='climb')climbs++;}
  assert.ok(maxTheta>0.3,'max swing '+maxTheta.toFixed(2)+' rad');assert.ok(climbs>=1,'climbs '+climbs);
});

test('a tap on the body centre of a still spider hits; one well outside the ring misses',()=>{
  const s=A.create(4,{X:0.7});
  while(s.phase!=='drop')A.step(s,1/60);
  s.A=0;s.theta=0;A.step(s,0.001);
  let b=A.body(s);A.throwAt(s,b.bx,b.by);
  const freeze=()=>{for(let i=0;i<30;i++){s.A=0;A.step(s,1/60);}};
  s.A=0;freeze();assert.equal(s.hits,1);
  A.step(s,0.5);s.A=0;s.theta=0;b=A.body(s);
  A.throwAt(s,b.bx+b.rx*(A.CFG.assist+1),b.by);freeze();assert.equal(s.hits,1,'outside the ring must not hit');
});

test('the thread snaps on the last hit: it falls and the act ends a moment later',()=>{
  const s=A.create(6,{X:0.7});s.hp=1;
  while(s.phase!=='drop')A.step(s,1/60);
  s.A=0;A.step(s,0.01);const b=A.body(s);A.throwAt(s,b.bx,b.by);
  for(let i=0;i<30;i++){s.A=0;A.step(s,1/60);}
  assert.equal(s.phase,'won');const y0=A.body(s).by;
  for(let i=0;i<60;i++)A.step(s,1/60);
  assert.ok(A.body(s).by>y0+0.5,'it falls');
  for(let i=0;i<120;i++)A.step(s,1/60);assert.equal(s.over,true);
});

test('same seed, same act',()=>{const a=play(12,'human'),b=play(12,'human');assert.deepEqual(A.snapshot(a.state),A.snapshot(b.state));});
