'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),C=require('../src/core.js');
function seconds(s,input,n){for(let i=0;i<Math.round(n*60);i++)C.step(s,input,1/60);}
function riding(){const s=C.create();C.start(s);s.encountered=true;s.assist=true;return s;}
test('intro is still; calico encounter pauses and can be declined once',()=>{const s=C.create();seconds(s,{},5);assert.equal(s.distance,0);C.start(s);s.visits=['datai-teahouse'];/* xiaoju-city: the calico waits for a first doorway, see playtest-fixes */seconds(s,{},4);assert.equal(s.phase,'challenge');const at=s.distance;seconds(s,{forward:true},5);assert.equal(s.distance,at);C.decline(s);seconds(s,{},8);assert.equal(s.phase,'ride');assert.equal(s.race,null);});
test('free steering changes heading and continues on that bearing after release',()=>{const s=riding();s.assist=false;seconds(s,{forward:true},1);seconds(s,{left:true,forward:true},.4);const h=s.heading;assert(h>.3);seconds(s,{forward:true},.3);assert.equal(s.heading,h);assert(s.x<-1);});
test('enabled navigation completes more than a full loop and remains on roads',()=>{const s=riding();seconds(s,{forward:true},55);assert(s.distance>C.END);assert.equal(s.phase,'ride');assert.equal(s.collisions,0);assert(C.nearest(s.x,s.z).distance<3);});
test('branch is connected, traversable and rejoins ring',()=>{const s=riding(),p=C.at(C.BRANCH,15);Object.assign(s,{x:p.x,z:p.z,heading:p.heading});seconds(s,{forward:true},6);assert.equal(s.roadId,'lane');assert.equal(s.collisions,0);seconds(s,{forward:true},13);assert.equal(s.roadId,'ring');assert.equal(s.collisions,0);});
test('brake overrules boost; parking stays still',()=>{const s=riding();seconds(s,{forward:true},2);seconds(s,{boost:true,brake:true},2);assert.equal(s.speed,0);s.cruising=false;const p=[s.x,s.z];seconds(s,{},3);assert.deepEqual([s.x,s.z],p);assert.equal(s.boosting,false);});
test('boost accelerates, depletes and recovers while released',()=>{const s=riding();seconds(s,{forward:true},2);seconds(s,{boost:true},2);assert(s.speed>17);assert(s.boost<55);const b=s.boost;seconds(s,{forward:true},2);assert(s.boost>b);assert(s.speed<13.2);});
test('free driving crosses grass without a road corridor wall or heading correction',()=>{const s=riding();s.assist=false;s.x=-99;s.z=-65;s.heading=0;seconds(s,{forward:true},2);assert.equal(s.heading,0);assert.equal(s.collisions,0);assert.equal(s.phase,'ride');assert(s.z<-80);assert(C.nearest(s.x,s.z).distance>10);});
test('countdown prevents false start and pause freezes both riders',()=>{const s=riding();C.accept(s);const p=[s.x,s.z,s.race.aiAt];seconds(s,{forward:true,boost:true},2);assert.deepEqual([s.x,s.z,s.race.aiAt],p);C.pause(s);const r=JSON.stringify(s);seconds(s,{forward:true},10);assert.equal(JSON.stringify(s),r);C.pause(s);seconds(s,{forward:true},2);assert.equal(s.race.status,'racing');assert(s.speed>0);});
test('orange can win by accelerating and boosting through ordered checkpoints',()=>{const s=riding();C.accept(s);seconds(s,{forward:true,boost:true},50);assert.equal(s.phase,'result');assert.equal(s.race.winner,'orange');assert.equal(s.race.gate,5);assert.equal(s.collisions,0);});
// 2026-10-24 playtest: "毫无难度" — holding boost won by 3.6 s against a fixed-pace calico. Both sides asserted.
test('calico race is contested: a clean boost run wins narrowly, a slow start loses',()=>{
 const run=input=>{const s=riding();C.accept(s);let t=0;while(s.phase!=='result'&&t<80){C.step(s,input(s),1/60);t+=1/60;}return {winner:s.race.winner,gap:C.nearest(s.x,s.z,[C.MAIN]).at-s.race.aiAt};};
 const best=run(()=>({forward:true,boost:true}));assert.equal(best.winner,'orange','a clean full-boost run must win');
 assert.ok(best.gap<25,`winning margin ${best.gap.toFixed(1)} m: calico should stay close`);
 assert.equal(run(s=>({forward:true,boost:s.race.time>14})).winner,'calico','wasting the first 14 s of boost should lose');
 assert.equal(run(()=>({forward:true})).winner,'calico','pedalling without boost should lose');
});
test('calico wins against cruise-only play; no unearned completion',()=>{const s=riding();C.accept(s);seconds(s,{},50);assert.equal(s.phase,'result');assert.equal(s.race.winner,'calico');assert(s.race.gate<5);});
test('skip ahead cannot collect a later gate before earlier ones',()=>{const s=riding();C.accept(s);seconds(s,{},3.1);const p=C.at(C.MAIN,C.GATES[3]);Object.assign(s,{x:p.x,z:p.z,heading:p.heading});C.step(s,{},1/60);assert.equal(s.race.gate,0);});
test('optional stops are spatial, pause progress and award only once',()=>{const s=riding(),p=C.at(C.MAIN,C.STOPS[0].at);Object.assign(s,{x:p.x,z:p.z});assert(C.interact(s));const d=s.distance;seconds(s,{forward:true},3);assert.equal(s.distance,d);C.close(s);assert(C.interact(s));assert.deepEqual(s.visits,['tea']);});
test('large and invalid timestep cannot skip streets',()=>{const s=riding();s.speed=18;C.step(s,{boost:true},300);assert(s.distance<=.901);const d=s.distance;C.step(s,{},NaN);assert.equal(s.distance,d);});

test('swept bicycle blocks a thin post and a rotated wall without tunnelling',()=>{
 const post={x:0,z:-2,hx:.08,hz:.08,angle:0,minY:0,maxY:3,kind:'路灯'};
 assert(C.sweep(0,0,0,-8,0,[post]));
 assert(C.sweep(0,0,0,-8,0,[{...post,hx:3,hz:.1,angle:Math.PI/4}]));
 assert.equal(C.sweep(0,0,0,-8,0,[{...post,minY:4,maxY:5}]),null);
});
test('impact falls, pauses, gets up automatically and cannot drive through during cooldown',()=>{
 const s=C.create();C.start(s);s.encountered=true;s.heading=0;s.speed=18;s.cruising=false;s.assist=false;
 const wall={x:0,z:-2,hx:4,hz:.1,angle:0,minY:0,maxY:3,kind:'墙'};
 for(let i=0;i<10&&s.phase==='ride';i++)C.step(s,{forward:true,boost:true},.05,[wall]);
 assert.equal(s.phase,'crash');assert.equal(s.speed,0);assert(s.z>-2);const distance=s.distance;
 C.pause(s);const t=s.crash.time;C.step(s,{},.05,[wall]);assert.equal(s.crash.time,t);C.pause(s);assert.equal(s.phase,'crash');
 for(let i=0;i<78;i++)C.step(s,{},.05,[wall]);assert.equal(s.phase,'ride');assert.equal(s.crash,null);assert.equal(s.distance,distance);
 // Recovery immunity avoids repeated falls, never removes physical blocking.
 s.x=0;s.z=0;s.heading=0;s.speed=18;s.collisionCooldown=1;for(let i=0;i<10;i++)C.step(s,{forward:true},.05,[wall]);assert(s.z>-2);assert.equal(s.collisions,1);
});
test('rival keeps racing during a fall and a finish waits until remount',()=>{
 const s=C.create();C.accept(s);s.race.status='racing';s.race.aiGate=4;s.race.aiAt=C.GATES.at(-1)-13;
 s.phase='crash';s.speed=0;s.crash={time:0,kind:'路沿',side:1,from:{x:s.x,z:s.z,y:s.y,heading:s.heading},safe:{x:s.x,z:s.z,y:s.y,heading:s.heading}};
 for(let i=0;i<30;i++)C.step(s,{},.05);assert.equal(s.race.status,'finished');assert.equal(s.race.winner,'calico');assert.equal(s.phase,'crash');assert.equal(s.race.gate,0);
 for(let i=0;i<50;i++)C.step(s,{},.05);assert.equal(s.phase,'result');assert.equal(s.crash,null);
});

test('fall after leaving a finished race does not reopen the old result',()=>{
 const s=C.create();C.start(s);s.encountered=true;s.race={status:'finished',winner:'orange'};s.phase='crash';s.crash={time:3.79,from:{x:s.x,z:s.z,y:s.y,heading:s.heading},safe:{x:s.x,z:s.z,y:s.y,heading:s.heading}};C.step(s,{},.05);assert.equal(s.phase,'ride');
});

test('navigation defaults off and only explicit navigation follows road bends',()=>{const s=C.create();assert.equal(s.assist,false);C.start(s);s.encountered=true;const p=C.at(C.MAIN,C.END*.72);Object.assign(s,{x:p.x,z:p.z,heading:p.heading});const heading=s.heading;seconds(s,{},2);assert.equal(s.heading,heading);s.assist=true;seconds(s,{},2);assert.notEqual(s.heading,heading);});
test('water is a physical surface and recovery preserves heading and stops automatic pedalling',()=>{const s=riding();s.assist=false;s.x=50;s.z=C.SHORE-2;s.heading=Math.PI;s.speed=13;seconds(s,{forward:true},.3);assert.equal(s.phase,'crash');assert.equal(s.crash.water,true);assert.equal(s.cruising,false);const h=s.heading;seconds(s,{},4);assert.equal(s.phase,'ride');assert.equal(s.heading,h);assert(s.z<C.SHORE-2);assert.equal(s.speed,0);});
test('court and garden paths have traversable ground instead of projected road height',()=>{assert.equal(C.surface(C.COURT.x,C.COURT.z),'court');assert.equal(C.groundY(C.COURT.x,C.COURT.z),0);const s=riding();Object.assign(s,{assist:false,x:C.COURT.x,z:-16,heading:Math.PI});seconds(s,{forward:true},2);assert.equal(s.phase,'ride');assert.equal(s.collisions,0);assert(s.z>0);assert.equal(s.surface,'court');});

// 2026-11-11 review: after drifting into a building the bike stayed at 0 km/h for good; holding ↑ did nothing because the
// front wheel still pointed at the wall. Both ways of arriving at a wall are covered, with a real fall in the second.
const longWall={x:0,z:-3,hx:30,hz:.5,angle:.35,minY:0,maxY:6,kind:'骑楼'};
const faceWall={...longWall,angle:0}; // contact with the front wheel at z = -1.09
function free(){const s=C.create();C.start(s);s.encountered=true;s.assist=false;Object.assign(s,{x:0,z:0,heading:0,speed:0});return s;}
function ride(s,input,n,obstacles){let stuck=0,worst=0;for(let i=0;i<Math.round(n*60);i++){C.step(s,input,1/60,obstacles);if(s.phase==='ride'&&s.speed===0){stuck+=1/60;worst=Math.max(worst,stuck);}else stuck=0;}return worst;}
test('resting against a wall, holding ↑ alone gets the bike moving again',()=>{
 const s=free();s.z=-1.05;const from=[s.x,s.z],worst=ride(s,{forward:true},8,[faceWall]);
 assert.equal(s.phase,'ride');assert.equal(s.collisions,0,'a slow touch is not a fall');
 assert.ok(worst<3,`stood at 0 km/h for ${worst.toFixed(1)} s with ↑ held`);
 assert.ok(s.speed>6,`speed ${s.speed.toFixed(1)} m/s after 8 s`);assert.ok(Math.hypot(s.x-from[0],s.z-from[1])>15,'rode away from the wall');
});
test('after a fall at a wall, auto-forward rides off without a second fall',()=>{
 const s=free();s.z=14;for(let i=0;i<240&&s.phase==='ride';i++)C.step(s,{forward:true},1/60,[longWall]);assert.equal(s.collisions,1,'the test must contain a real fall (↑ held: auto-forward alone now stops short)');assert.equal(s.phase,'crash');
 const at=[s.x,s.z],worst=ride(s,{},14,[longWall]);
 assert.equal(s.phase,'ride');assert.equal(s.collisions,1,'no second fall on the same wall');
 assert.ok(worst<3,`stood at 0 km/h for ${worst.toFixed(1)} s after getting up`);
 assert.ok(s.speed>6&&Math.hypot(s.x-at[0],s.z-at[1])>15,`speed ${s.speed.toFixed(1)}, moved ${Math.hypot(s.x-at[0],s.z-at[1]).toFixed(1)} m`);
});
test('the wall never turns the bike for a rider who is steering or not pedalling',()=>{
 const parked=free();parked.z=-1.05;parked.cruising=false;ride(parked,{},4,[faceWall]);assert.equal(parked.heading,0,'parked: heading untouched');assert.equal(parked.z,-1.05);
 const braking=free();braking.z=-1.05;ride(braking,{brake:true},4,[faceWall]);assert.equal(braking.heading,0,'braking: heading untouched');
 // Held against the wall the rider's own steering rate is about 0.38 rad/s; anything faster would be the wall steering for them.
 const steering=free();steering.z=-1.05;ride(steering,{forward:true,left:true},.5,[faceWall]);assert.ok(steering.heading>.15&&steering.heading<.25,`heading ${steering.heading.toFixed(2)} after 0.5 s of left`);
});
test('boxed in on every side, the bike stays put instead of spinning',()=>{
 const box=[[0,-2.2,3,.5],[0,2.2,3,.5],[-2.2,0,.5,3],[2.2,0,.5,3]].map(([x,z,hx,hz])=>({x,z,hx,hz,angle:0,minY:0,maxY:6,kind:'围栏'}));
 const s=free();ride(s,{forward:true},6,box);assert.ok(Math.hypot(s.x,s.z)<1.2);assert.equal(s.phase,'ride');
});

// 2026-12-13 (Alice, phone): "开了自动前行，一直往墙里撞". Auto-forward alone held its heading at 30 km/h off every bend
// and fell at each wall and tree. Now it eases to a stop short of what is ahead, turns to a clear bearing and rides on.
test('auto-forward alone stops short of a wall, turns and rides on without falling',()=>{
 const s=free();s.z=14;const worst=ride(s,{},14,[longWall]);
 assert.equal(s.collisions,0,'no fall');assert.equal(s.phase,'ride');
 assert.ok(worst<3,`stood at 0 km/h for ${worst.toFixed(1)} s`);
 assert.ok(s.speed>6,`speed ${s.speed.toFixed(1)} m/s after 14 s`);
 assert.notEqual(s.heading,0,'turned away from the wall');
});
test('auto-forward alone along a walled street with bends: no falls, keeps moving',()=>{
 // Houses and trees about 9 m either side of the ring road, every 7 m; start at a bend with navigation off.
 const walls=[];for(let a=0;a<C.END;a+=7)for(const off of [-9.5,9.5]){const p=C.at(C.MAIN,a,off);walls.push({x:p.x,z:p.z,hx:2.4,hz:2.4,angle:p.heading,minY:0,maxY:6,kind:'墙'});}
 const s=C.create();C.start(s);const p=C.at(C.MAIN,C.END*.36);Object.assign(s,{x:p.x,z:p.z,heading:p.heading,encountered:true,assist:false,cruising:true});
 const worst=ride(s,{},40,walls);
 assert.equal(s.collisions,0,'no falls');assert.ok(worst<3,`stood at 0 km/h for ${worst.toFixed(1)} s`);assert.ok(s.distance>120,`rode ${s.distance.toFixed(0)} m`);
});
test('the wall check leaves ↑, Shift and navigation alone',()=>{
 // Holding ↑ into a wall still falls, exactly as before.
 const pushed=free();pushed.z=14;for(let i=0;i<240&&pushed.phase==='ride';i++)C.step(pushed,{forward:true},1/60,[faceWall]);assert.equal(pushed.collisions,1);
 // Auto-forward off: nothing moves or turns by itself.
 const off=free();off.z=1;off.cruising=false;ride(off,{},3,[faceWall]);assert.equal(off.heading,0);assert.equal(off.z,1);
});
// 2026-12-13, 400 one-minute runs on the real map (430 colliders): with walls no longer stopping it, the bike reached the river
// twice as often, and a bike that had come to rest grazing a hedge found every turn blocked by its own tail and stood there for good.
test('auto-forward alone stops short of the river and turns back, ↑ still rides in',()=>{
 const s=free();s.x=-45;s.z=C.SHORE-25;s.heading=Math.PI;const worst=ride(s,{},14,[]);
 assert.equal(s.collisions,0,'rode into the river');assert.ok(s.cruising);assert.ok(s.z<C.SHORE,`z ${s.z.toFixed(1)}`);
 assert.ok(worst<3,`stood at 0 km/h for ${worst.toFixed(1)} s`);assert.ok(s.distance>50,`rode ${s.distance.toFixed(0)} m`);
 const pushed=free();pushed.x=-45;pushed.z=C.SHORE-25;pushed.heading=Math.PI;for(let i=0;i<600&&pushed.phase==='ride';i++)C.step(pushed,{forward:true},1/60,[]);
 assert.equal(pushed.crash?.water,true,'holding ↑ into the river must still fall in');
});
test('at rest grazing a hedge, auto-forward works itself loose and rides on',()=>{
 // Exact resting pose from the real map: front wheel and tail both touching the long hedge along z=-163.
 const hedge={x:-52,z:-163,hx:182.5,hz:.3,angle:0,minY:0,maxY:2,kind:'绿篱'};
 for(const held of [{},{forward:true}]){
  const s=free();Object.assign(s,{x:-189.939,z:-162.0169,heading:1.5381});const worst=ride(s,held,10,[hedge]);
  assert.ok(worst<3,`stood at 0 km/h for ${worst.toFixed(1)} s`);assert.ok(s.distance>20,`rode ${s.distance.toFixed(0)} m`);assert.ok(s.z>-162.2,'never crosses the hedge');
 }
});
