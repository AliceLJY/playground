// Rules checks for Rain Spider. Run in this folder: node --test tests/*.test.cjs
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/core.js');
const {VIEW,ORIGIN,play}=require('./sim.cjs');
const SEEDS=Array.from({length:30},(_,i)=>i+1);

test('doing nothing loses: the spider lunges three times and the game ends',()=>{
  for(const seed of SEEDS.slice(0,10)){
    const r=play(seed,'idle');
    assert.equal(r.lost,true,'seed '+seed+' should lose');
    assert.equal(r.bites,3,'three lives, three bites');
    assert.ok(r.t>15&&r.t<60,'an idle game ends in 15-60 s, got '+r.t);
  }
});

test('a precise player always wins within 25 s and is never bitten',()=>{
  for(const seed of SEEDS){const r=play(seed,'precise');assert.equal(r.won,true,'seed '+seed);assert.ok(r.t<25,'seed '+seed+' took '+r.t);assert.equal(r.bites,0);}
});

test('an ordinary player (aim error, 0.25 s reaction) wins most games in 12-40 s',()=>{
  const rs=SEEDS.map(s=>play(s,'human')),won=rs.filter(r=>r.won);
  assert.ok(won.length>=24,'won '+won.length+'/30');
  const avg=won.reduce((a,r)=>a+r.t,0)/won.length;assert.ok(avg>12&&avg<40,'average '+avg.toFixed(1)+' s');
});

test('difficulty has two sides: a sloppy player neither always wins nor always loses',()=>{
  const rs=SEEDS.map(s=>play(s,'sloppy')),won=rs.filter(r=>r.won).length;
  assert.ok(won>=4&&won<=24,'sloppy won '+won+'/30');
  assert.ok(rs.some(r=>r.bites>0),'the sample must contain bites, or this check proves nothing');
});

test('skitters really happen and can make a throw miss (the sample contains dodges)',()=>{
  const rs=SEEDS.map(s=>play(s,'human'));
  assert.ok(rs.reduce((a,r)=>a+r.dodges,0)>10,'dodges seen: '+rs.reduce((a,r)=>a+r.dodges,0));
});

// close up the body rises above the horizon, so only the top strip of sky is always empty
test('a tap in the top strip of sky throws a slipper that never hits',()=>{
  const s=C.create(3,VIEW);
  for(let i=0;i<40;i++){C.throwAt(s,VIEW.cx+(i%5-2)*120,20+i,ORIGIN.x,ORIGIN.y);C.step(s,0.5);}
  assert.equal(s.hits,0);assert.ok(s.throws>=30);
});

test('a tap on the body centre hits; one far outside the assist ring misses',()=>{
  const s=C.create(4,VIEW);C.step(s,1);
  let b=C.spiderScreen(s);C.throwAt(s,b.bx,b.by,ORIGIN.x,ORIGIN.y);
  for(let i=0;i<30;i++)C.step(s,1/60);
  const ev1=C.drainEvents(s);
  assert.ok(ev1.some(e=>e.type==='hit')||ev1.some(e=>e.type==='dodge'),'centre tap lands on it (or it skittered away)');
  C.step(s,0.6);b=C.spiderScreen(s);
  C.throwAt(s,b.bx+b.rx*(C.CFG.assist+1.2),b.by,ORIGIN.x,ORIGIN.y);
  for(let i=0;i<30;i++)C.step(s,1/60);
  const ev2=C.drainEvents(s);assert.ok(!ev2.some(e=>e.type==='hit'),'outside the ring must not hit');
});

test('the arm cools down: two taps in the same instant throw one slipper',()=>{
  const s=C.create(5,VIEW);
  assert.ok(C.throwAt(s,100,100,ORIGIN.x,ORIGIN.y));assert.equal(C.throwAt(s,100,100,ORIGIN.x,ORIGIN.y),null);
  C.step(s,C.CFG.cooldown+0.01);assert.ok(C.throwAt(s,100,100,ORIGIN.x,ORIGIN.y));
});

test('the body stays on a narrow phone screen: centre within 30% of the width from the middle',()=>{
  const phone={cx:195,hy:423,f:0.677*844,camH:C.CFG.camH,w:390,h:844};
  let worst=0;
  for(const seed of SEEDS.slice(0,10)){
    const s=C.create(seed,phone);
    for(let i=0;i<60*25&&s.phase==='play';i++){C.step(s,1/60);const b=C.spiderScreen(s);worst=Math.max(worst,Math.abs(b.bx-phone.cx)/phone.w);}
  }
  assert.ok(worst<=0.3,'worst offset '+worst.toFixed(3));
});

test('perspective: the spider grows and its feet come down the road as it approaches',()=>{
  const s=C.create(6,VIEW);const a=C.spiderScreen(s);s.d=12;const b=C.spiderScreen(s);
  assert.ok(b.w>a.w*2.5&&b.feetY>a.feetY);
  assert.ok(a.feetY>VIEW.hy&&a.feetY-VIEW.hy<120,'far spider stands just below the horizon');
});

test('same seed, same game',()=>{
  const a=play(11,'human'),b=play(11,'human');
  assert.deepEqual(C.snapshot(a.state),C.snapshot(b.state));
});
