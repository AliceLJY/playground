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

test('about six games in ten for an ordinary player: she found the shadow-only version easy (12-10), and her mark for a small game is 60% or so',()=>{
  const p=rate('person'),sh=rate('shaky');
  assert.ok(p.won>=0.52*SEEDS.length&&p.won<=0.72*SEEDS.length,'person won '+p.won);
  assert.ok(sh.won>=0.25*SEEDS.length&&sh.won<=0.55*SEEDS.length,'shaky won '+sh.won);
  assert.ok(sh.rs.some(r=>r.bites>0)&&p.rs.some(r=>r.won&&r.bites>0),'the sample must contain bites, also in won games');
});

test('tapping without looking does not pay: spamming and guessing at once lose most games',()=>{
  const sp=rate('spam'),h=rate('hasty'),p=rate('person');
  assert.ok(sp.won<=0.25*SEEDS.length,'spam won '+sp.won);
  assert.ok(h.won<=0.25*SEEDS.length,'hasty won '+h.won);
  assert.ok(p.won>h.won+0.3*SEEDS.length,'looking first must beat guessing by a wide margin');
});

test('a glance does not give it away: from the first round its shadow sits among leggy ones, then every piece has one, then it curls up',()=>{
  const s=K.create(5);const seen=[];
  for(let i=0;i<4000&&!s.over;i++){
    K.step(s,1/30);
    for(const e of K.drainEvents(s))if(e.type==='hide'&&!e.moved){
      seen.push(e.tell);const decoys=s.shadows.filter(x=>x&&x!=='spider');
      assert.equal(s.shadows[s.at],'spider');assert.equal(s.shadows.filter(x=>x==='spider').length,1);
      assert.ok(decoys.every(d=>['plant','rack','brolly'].includes(d)),'every decoy is a leggy one: '+decoys);
      if(e.tell==='few')assert.ok(decoys.length>=1&&decoys.length<=2,'one or two leggy shadows beside it: '+decoys.length);
      else assert.equal(decoys.length,s.n-1,'every other piece has a leggy shadow');
      K.throwAt(s,s.at);
    }
  }
  assert.deepEqual(seen,['few','all','all','curled','curled','curled']);
});

test('what gives it away is its legs moving by themselves: only its piece twitches, at least twice with time left to throw, less often later',()=>{
  // each round is watched to the end once (it bursts out), then the next hiding is hit to go on to the next round
  const gaps={few:[],all:[],curled:[]};let lunges=0;
  for(const seed of SEEDS.slice(0,80)){
    const s=K.create(seed,{lives:99});let tw=[],t0=0,tell=null,watched=-1;
    for(let i=0;i<60*120&&!s.over;i++){
      K.step(s,1/60);
      for(const e of K.drainEvents(s)){
        if(e.type==='twitch'){assert.equal(e.i,s.at,'a twitch on a piece it is not behind');tw.push(s.t);}
        if(e.type==='hide'&&!e.moved){t0=s.t;tw=[];tell=e.tell;if(watched===s.round)K.throwAt(s,s.at);}
        if(e.type==='lunge'){
          // nobody threw, it burst out: it must have twitched at least twice while there was still 0.6 s to react and throw
          lunges++;watched=s.round;const w=K.CFG.window[Math.min(s.round,5)],early=tw.filter(x=>x<=t0+w-0.6+1e-9).length;
          assert.ok(early>=2,'only '+early+' twitches in time (seed '+seed+', round '+s.round+')');
          for(let k=1;k<tw.length;k++)gaps[tell].push(tw[k]-tw[k-1]);
        }
      }
    }
    assert.equal(s.phase==='won'||s.over,true,'seed '+seed+' got through');
  }
  const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
  assert.ok(lunges===80*6&&gaps.few.length>80&&gaps.curled.length>80,'every round watched to the end: '+lunges);
  assert.ok(mean(gaps.curled)-mean(gaps.few)>=0.2,'it twitches less often later (at least 0.2 s further apart): '+[mean(gaps.few),mean(gaps.curled)].map(x=>x.toFixed(2)));
});

test('a wrong piece costs clock and startles it into another piece; it never hides in the piece it just left',()=>{
  let moves=0;
  for(const seed of SEEDS.slice(0,60)){
    const s=K.create(seed);while(s.phase!=='hide')K.step(s,1/30);K.drainEvents(s);
    const at=s.at,c=s.clock,wrong=(at+1)%s.n,before=s.shadows.slice();K.throwAt(s,wrong);for(let i=0;i<24;i++)K.step(s,1/60);
    const ev=K.drainEvents(s);assert.ok(ev.some(e=>e.type==='miss'));
    assert.ok(s.clock<=c-K.CFG.missCost+0.01,'clock '+c+' -> '+s.clock);
    if(ev.some(e=>e.type==='hide'&&e.moved)){moves++;assert.notEqual(s.at,at,'moved to the same piece');
      // the other shadows stay put: only the piece it left and the piece it went to change, and no decoy is lost
      const changed=s.shadows.map((x,i)=>x!==before[i]?i:-1).filter(i=>i>=0);
      assert.ok(changed.every(i=>i===at||i===s.at),'a shadow it did not touch changed');
      assert.deepEqual(s.shadows.filter(x=>x&&x!=='spider').sort(),before.filter(x=>x&&x!=='spider').sort());}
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
