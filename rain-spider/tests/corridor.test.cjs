// The arcade that will not end: right and wrong calls, the reset, the spread of odd and plain stretches, and four players.
// Run in this folder: node --test tests/*.test.cjs
const test=require('node:test');
const assert=require('node:assert/strict');
const K=require('../src/corridor.js');

const SEEDS=Array.from({length:300},(_,i)=>i*7919+13);

// a player who sees each kind of odd thing with some chance and now and then imagines one
function playAs(see,falseAlarm,seed,maxCalls){
  const s=K.create(seed),r=K.rng(seed^0x9e37);
  while(!s.done&&s.decisions<maxCalls){
    const a=s.seg.anomaly;
    const spotted=a?r()<see[K.BY_ID[a].tier]:r()<falseAlarm;
    K.decide(s,spotted?'back':'forward');
  }
  return s;
}
const PERFECT={1:1,2:1,3:1},PERSON={1:0.95,2:0.8,3:0.6};
// from the spec, written out here rather than read from the code under test: plain-to-see first, small ones from the fourth stretch
const SPEC_CAP=c=>c<=1?1:c<=3?2:3;

test('the first stretch is always plain, and a perfect eye gets out in exactly six calls with a spare life',()=>{
  for(const seed of SEEDS.slice(0,50)){
    const s=K.create(seed);
    assert.equal(s.seg.anomaly,null,'the stretch you start on must be plain, so you can learn what it looks like');
    const p=playAs(PERFECT,0,seed,100);
    assert.equal(p.done,true);assert.equal(p.decisions,K.NEED);assert.equal(p.clean,true);assert.equal(p.lives,4);
  }
});

test('a wrong call resets the count, says what was missed, and the next stretch is plain again',()=>{
  let missedOdd=0,falseBack=0;
  for(const seed of SEEDS){
    const s=K.create(seed);
    K.decide(s,'forward');K.drainEvents(s);   // past the start
    if(s.seg.anomaly){
      const a=s.seg.anomaly;K.decide(s,'forward');const ev=K.drainEvents(s).find(e=>e.type==='wrong');
      assert.ok(ev,'walking on past something odd is wrong');assert.equal(s.count,0);
      assert.ok(ev.text.includes(K.BY_ID[a].name),'the message must name what was off: '+ev.text);
      assert.equal(s.seg.anomaly,null);assert.equal(s.seg.start,true);missedOdd++;
    }else{
      K.decide(s,'back');const ev=K.drainEvents(s).find(e=>e.type==='wrong');
      assert.ok(ev,'turning back on a plain stretch is wrong');assert.match(ev.text,/什么都没变/);assert.equal(s.count,0);falseBack++;
    }
  }
  assert.ok(missedOdd>20&&falseBack>20,'both kinds of mistake were tried: '+missedOdd+' / '+falseBack);
});

test('never more than two plain or three odd stretches in a row, and the first odd ones are the plain-to-see kind',()=>{
  for(const seed of SEEDS){
    const s=K.create(seed),r=K.rng(seed);let plain=0,odd=0;
    for(let i=0;i<60&&!s.done;i++){
      const a=s.seg.anomaly;
      if(a){odd++;plain=0;assert.ok(K.BY_ID[a].tier<=SPEC_CAP(s.count),'tier '+K.BY_ID[a].tier+' at count '+s.count);}
      else{plain++;odd=0;}
      assert.ok(plain<=K.MAX_NORMAL_RUN,'plain run '+plain);assert.ok(odd<=K.MAX_ODD_RUN,'odd run '+odd);
      K.decide(s,(a?r()<0.9:r()<0.05)?'back':'forward');
      if(s.count===0){plain=0;odd=0;}
    }
  }
});

// a phone held upright shows about a third of the still: from where you stand that is u 0.5 ± 0.165 (written out here, not read from the code)
const IN_VIEW=a=>Math.abs(K.BY_ID[a].at[0]-0.5)<=0.14;

test('the first three calls only bring odd things you can see on a phone without turning (the start must not need a look round)',()=>{
  let seen=0;
  for(const seed of SEEDS){
    const s=K.create(seed);
    for(let i=0;i<40&&!s.done;i++){const a=s.seg.anomaly;
      if(a&&s.count<=3){seen++;assert.ok(IN_VIEW(a),a+' at count '+s.count+' is off to one side');}
      K.decide(s,a?'back':'forward');}
  }
  assert.ok(seen>300,'sample has early odd stretches: '+seen);
  assert.ok(K.ANOMALIES.some(a=>!IN_VIEW(a.id)),'some odd things do need a look round, later on');
});

test('a miss off to one side says which side and that you have to turn to see it',()=>{
  const off=K.ANOMALIES.filter(a=>!IN_VIEW(a.id));
  for(const a of off){const t=K.wrongText(a.id);assert.match(t,/转过头/,a.id);assert.match(t,a.at[0]<0.5?/左边/:/右边/,a.id);}
  for(const a of K.ANOMALIES.filter(a=>IN_VIEW(a.id)))assert.doesNotMatch(K.wrongText(a.id),/转过头/,a.id);
});

test('every odd thing turns up, and within one walk-out none repeats',()=>{
  const seen=new Set();
  for(const seed of SEEDS){
    const s=K.create(seed),run=[];
    while(!s.done&&s.decisions<200){const a=s.seg.anomaly;if(a){assert.ok(!run.includes(a),'repeated '+a+' within one run');run.push(a);seen.add(a);}
      K.decide(s,a?'back':'forward');}
  }
  assert.deepEqual([...seen].sort(),K.ANOMALIES.map(a=>a.id).sort());
});

test('a pool limited to some odd things uses only those',()=>{
  const pool=['mirror','redtube','hang','slipper'];
  for(const seed of SEEDS.slice(0,80)){const s=K.create(seed,{pool});for(let i=0;i<30&&!s.done;i++){if(s.seg.anomaly)assert.ok(pool.includes(s.seg.anomaly));K.decide(s,s.seg.anomaly?'back':'forward');}}
});

test('an ordinary player gets out most of the time in a minute or two, and does make mistakes on the way',()=>{
  const res=SEEDS.map(seed=>playAs(PERSON,0.06,seed,60));
  const out=res.filter(s=>s.done),mean=out.reduce((a,s)=>a+s.decisions,0)/out.length;
  assert.ok(out.length>=0.9*res.length,'got out '+out.length+'/'+res.length);
  assert.ok(mean>=7&&mean<=20,'mean calls to get out '+mean.toFixed(1));
  const withMistakes=res.filter(s=>s.mistakes>0).length;
  assert.ok(withMistakes>=0.3*res.length&&withMistakes<=0.95*res.length,'runs with a mistake '+withMistakes+'/'+res.length);
  const clean=res.filter(s=>s.clean).length;
  assert.ok(clean>0&&clean<res.length,'the clean-run red tincture is earned by some, not all: '+clean);
});

test('walking straight on never gets you out; neither does turning back every time',()=>{
  for(const seed of SEEDS.slice(0,100)){
    const fwd=K.create(seed);for(let i=0;i<80&&!fwd.done;i++)K.decide(fwd,'forward');
    assert.equal(fwd.done,false,'reckless walker got out');assert.ok(fwd.mistakes>0);
    const back=K.create(seed);for(let i=0;i<80&&!back.done;i++)K.decide(back,'back');
    assert.equal(back.done,false,'always turning back got out');
  }
});

test('the clean-run bonus stops at the life cap',()=>{
  const s=K.create(3,{lives:4});while(!s.done)K.decide(s,s.seg.anomaly?'back':'forward');
  assert.equal(s.clean,true);assert.equal(s.lives,K.MAX_LIVES);
});
