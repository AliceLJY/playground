// Rules, difficulty and fairness checks for 收萤. Thresholds come from SPEC.md and are measured on real simulated rounds.
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../src/core.js'),{LEVELS,CFG}=C;
const SEEDS=Array.from({length:12},(_,i)=>i+1);
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const median=a=>{const b=[...a].sort((x,y)=>x-y);return b[b.length>>1];};
const cache={};
const rounds=(kind,lv)=>cache[kind+lv]||(cache[kind+lv]=SEEDS.map(s=>C.run(s,kind,lv)));
const catchRate=st=>st.caught/Math.max(1,st.spawned.f+st.spawned.g);

test('spec 7.1: the same seed replays the same round',()=>{
  const a=C.run(5,'human',3),b=C.run(5,'human',3);
  assert.deepEqual([a.score,a.caught,a.burns,a.misses,a.el],[b.score,b.caught,b.burns,b.misses,b.el]);
});

test('spec 7.2: multiplier climbs one step every two catches and stops at x9; a centre hit pays 1.5x',()=>{
  assert.deepEqual([1,2,3,4,5,6,15,16,40].map(C.multiplier),[1,2,2,3,3,4,8,9,9]);
  for(let lv=1;lv<=LEVELS.length;lv++)assert.equal(C.points(lv,false,1),LEVELS[lv-1].base);
  assert.equal(C.points(1,true,3),450);
});

test('spec 7.3: harder levels let a human-like player catch a smaller share of fireflies',()=>{
  const r=LEVELS.map((_,i)=>mean(rounds('human',i+1).map(catchRate)));
  assert.ok(r[0]>=0.4&&r[0]<=0.9,`level 1 human catch rate ${(100*r[0]).toFixed(0)}% outside 40%-90%: too hard or no challenge`);
  for(let i=1;i<r.length;i++)assert.ok(r[i]<=r[i-1]+0.03,`level ${i+1} catch rate ${(100*r[i]).toFixed(0)}% above level ${i} ${(100*r[i-1]).toFixed(0)}%`);
  assert.ok(r[4]<r[0]-0.15,`level 5 ${(100*r[4]).toFixed(0)}% should be clearly below level 1 ${(100*r[0]).toFixed(0)}%`);
  for(const st of rounds('human',5))assert.ok(st.score>0&&st.caught>=20,`level 5 human scored ${st.score} with ${st.caught} catches: hopeless`);
});

test('spec 7.4: a firefly stays inside a ring long enough to react; the window shrinks with level but stays above 0.18 s',()=>{
  const w=LEVELS.map((_,i)=>median(rounds('precise',i+1).flatMap(s=>s.windows)));
  assert.ok(w[0]>=0.45,`level 1 median window ${w[0].toFixed(2)} s under 0.45 s`);
  assert.ok(w[4]>=0.18,`level 5 median window ${w[4].toFixed(2)} s under 0.18 s`);
  assert.ok(w[4]<w[0]*0.6,`level 5 window ${w[4].toFixed(2)} s should be clearly shorter than level 1 ${w[0].toFixed(2)} s`);
  const st=rounds('precise',1),share=mean(st.map(s=>s.entered/Math.max(1,s.left)));
  assert.ok(share>=0.6,`only ${(100*share).toFixed(0)}% of level 1 fireflies pass through a ring`);
});

test('spec 7.5: careful play never gets burned; reckless play does, loses time, and a fresh round plays normally after',()=>{
  for(let lv=1;lv<=LEVELS.length;lv++)for(const st of rounds('precise',lv))assert.equal(st.burns,0,`precise pilot burned on level ${lv}`);
  for(let lv=1;lv<=4;lv++)for(const st of rounds('reckless',lv)){
    assert.ok(st.burns>0,`reckless pilot never touched a spark on level ${lv}`);
    assert.ok(st.el<C.ROUND-5,`reckless round on level ${lv} lasted ${st.el.toFixed(1)} s, sparks cost nothing`);
  }
  const l5=rounds('reckless',5);
  assert.ok(mean(l5.map(s=>s.el))<30,'level 5 empty taps should end a tap-everything round early');
  const fresh=C.run(99,'human',1);assert.ok(fresh.score>0&&fresh.phase==='over','a round after a lost one did not play');
});

test('spec 7.6: sparks never arrive before the level allows; gold fireflies stay rare',()=>{
  for(let lv=1;lv<=LEVELS.length;lv++){
    for(const s of SEEDS.slice(0,6))C.run(s,'precise',lv,null,st=>{
      if(st.spawned.e>0&&!st._e){st._e=1;assert.ok(st.el>=LEVELS[lv-1].es,`level ${lv} spark at ${st.el.toFixed(2)} s, before ${LEVELS[lv-1].es} s`);}
    });
  }
  const st=rounds('human',1),g=st.reduce((a,s)=>a+s.spawned.g,0),all=st.reduce((a,s)=>a+s.spawned.f+s.spawned.g+s.spawned.e,0);
  assert.ok(g>0,'no gold firefly in the sample');
  assert.ok(g/all<=0.07,`gold share ${(100*g/all).toFixed(1)}% above 7%`);
});

test('spec 7.7: rings are thumb-sized on a small phone and never leave the play field',()=>{
  for(let lv=1;lv<=LEVELS.length;lv++){
    const R=C.ringBase(360,600)*LEVELS[lv-1].ring;
    assert.ok(2*R>=44,`level ${lv} ring ${Math.round(2*R)} px across, under the 44 px touch target`);
    C.run(3,'human',lv,{W:390,H:664,top:90,bot:590},st=>{for(const l of st.lan){if(l.st==='out')continue;
      assert.ok(l.x>=st.R-1&&l.x<=st.W-st.R+1&&l.y>=st.top+st.R-1&&l.y<=st.bot-st.R+1,`level ${lv} ring at ${l.x.toFixed(0)},${l.y.toFixed(0)} outside the play field`);}});
  }
});

test('spec 7.8: a tap away from every ring changes nothing',()=>{
  const g=C.create({seed:2,level:1,shown:true});
  for(let i=0;i<300;i++)g.step(CFG.step);
  const before=[g.state.score,g.state.combo,g.state.t];
  const r=g.tap(-200,-200);
  assert.equal(r.type,'none');assert.deepEqual([g.state.score,g.state.combo,g.state.t],before);
});

test('spec 7.9: drifting rings keep apart, so a tap always has one obvious target',()=>{
  // Found 2026-12-13 reading ?view=stress: on levels 3-5 two rings floated on top of each other.
  for(const dims of [{W:390,H:664,top:90,bot:590},{W:360,H:600,top:90,bot:526},{W:520,H:340,top:90,bot:266}])
  for(let lv=3;lv<=LEVELS.length;lv++)for(const seed of SEEDS){
    let worst=1e9,moved=0;
    C.run(seed,'human',lv,dims,st=>{const on=st.lan.filter(l=>l.st!=='out'&&l.a>=.5);
      for(const l of on)moved+=Math.abs(l.vx);
      for(let i=0;i<on.length;i++)for(let j=0;j<i;j++)worst=Math.min(worst,Math.hypot(on[i].x-on[j].x,on[i].y-on[j].y)/st.R);});
    assert.ok(moved>0,'rings never drifted in this sample');
    assert.ok(worst>=2,`level ${lv} seed ${seed} ${dims.W}x${dims.H}: ring centres ${worst.toFixed(2)} radii apart, they overlap`);
  }
});
