// Act three, the rooftop: finding which piece of laundry it hides behind. Run in this folder: node --test tests/*.test.cjs
const test=require('node:test');
const assert=require('node:assert/strict');
const K=require('../src/act3.js');
const {play}=require('./sim3.cjs');
const SEEDS=Array.from({length:200},(_,i)=>i+1);
const rate=(lv)=>{const rs=SEEDS.map(s=>play(s,lv));return {won:rs.filter(r=>r.won).length,rs};};

test('doing nothing loses: it bursts out three times',()=>{
  for(const seed of SEEDS.slice(0,20)){const r=play(seed,'idle');assert.equal(r.lost,true);assert.equal(r.bites,3);}
});

test('a perfect eye wins every game in six finds, never bitten',()=>{
  for(const seed of SEEDS.slice(0,50)){const r=play(seed,'perfect');assert.equal(r.won,true);assert.equal(r.finds,6);assert.equal(r.bites,0);assert.ok(r.t<15,'took '+r.t);}
});

test('an ordinary player who looks before throwing wins most games; a shaky one wins some and loses some',()=>{
  const p=rate('person'),sh=rate('shaky');
  assert.ok(p.won>=0.85*SEEDS.length,'person won '+p.won);
  assert.ok(sh.won>=0.4*SEEDS.length&&sh.won<=0.85*SEEDS.length,'shaky won '+sh.won);
  assert.ok(sh.rs.some(r=>r.bites>0),'the sample must contain bites');
});

test('tapping without looking does not pay: spamming and guessing at once lose most games',()=>{
  const sp=rate('spam'),h=rate('hasty'),p=rate('person');
  assert.ok(sp.won<=0.25*SEEDS.length,'spam won '+sp.won);
  assert.ok(h.won<=0.25*SEEDS.length,'hasty won '+h.won);
  assert.ok(p.won>h.won+0.5*SEEDS.length,'looking first must beat guessing by a wide margin');
});

test('what gives it away gets harder: a shadow with legs, then decoy shadows too, then only a still piece',()=>{
  const s=K.create(5);const seen=[];
  for(let i=0;i<400&&!s.over;i++){
    K.step(s,1/30);
    for(const e of K.drainEvents(s))if(e.type==='hide'&&!e.moved){
      seen.push(e.tell);
      if(e.tell==='shadow'){assert.equal(s.shadows[s.at],'spider');assert.equal(s.shadows.filter(Boolean).length,1);assert.equal(s.still,-1);}
      if(e.tell==='legs'){assert.equal(s.shadows[s.at],'spider');assert.ok(s.shadows.filter(x=>x&&x!=='spider').length>=2,'decoy shadows');}
      if(e.tell==='still'){assert.ok(s.shadows.every(x=>!x),'no shadows at all');assert.equal(s.still,s.at);}
      K.throwAt(s,s.at);
    }
  }
  assert.deepEqual(seen,['shadow','shadow','legs','legs','still','still']);
});

test('a wrong piece costs clock and startles it into another piece; it never hides in the piece it just left',()=>{
  let moves=0;
  for(const seed of SEEDS.slice(0,60)){
    const s=K.create(seed);while(s.phase!=='hide')K.step(s,1/30);K.drainEvents(s);
    const at=s.at,c=s.clock,wrong=(at+1)%s.n;K.throwAt(s,wrong);for(let i=0;i<24;i++)K.step(s,1/60);
    const ev=K.drainEvents(s);assert.ok(ev.some(e=>e.type==='miss'));
    assert.ok(s.clock<=c-K.CFG.missCost+0.01,'clock '+c+' -> '+s.clock);
    if(ev.some(e=>e.type==='hide'&&e.moved)){moves++;assert.notEqual(s.at,at,'moved to the same piece');}
  }
  assert.ok(moves>50,'it moved after a wrong piece: '+moves);
});

test('the clock is the warning: it bursts out only after the round clock has run out',()=>{
  const s=K.create(9);while(s.phase!=='hide')K.step(s,1/60);K.drainEvents(s);
  const w=s.clock;let t=0;while(s.phase==='hide'&&t<30){K.step(s,1/60);t+=1/60;}
  assert.equal(s.phase,'lunge');assert.ok(Math.abs(t-w)<0.05,'burst out after '+t.toFixed(2)+' s, clock was '+w);
  assert.ok(w>=4,'at least four seconds to look on the first round, got '+w);
});

test('lives come in from act two and the game is lost when they run out',()=>{
  const s=K.create(3,{lives:1});let n=0;while(!s.over&&n<60*30){K.step(s,1/60);n++;}
  assert.equal(s.phase,'lost');assert.equal(s.bites,1);
});

test('same seed, same game',()=>{assert.deepEqual(K.snapshot(play(11,'person').state),K.snapshot(play(11,'person').state));});
