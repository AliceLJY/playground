// Walking the block: map, locks, items, encounters, and the sound-direction hint. Run in this folder: node --test tests/*.test.cjs
const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../src/explore.js');

test('every exit has a way back, and every place is reachable once the gate is open',()=>{
  for(const [from,list] of Object.entries(E.EXITS))for(const e of list)assert.ok(E.EXITS[e.to].some(b=>b.to===from),from+' -> '+e.to+' has no way back');
  const seen=new Set(['arcade']),q=['arcade'];
  while(q.length){const n=q.shift();for(const e of E.EXITS[n])if(!seen.has(e.to)){seen.add(e.to);q.push(e.to);}}
  assert.deepEqual([...seen].sort(),Object.keys(E.NODES).sort());
});

test('the stairs gate stays shut until act one is won',()=>{
  const s=E.create();E.go(s,'stairs');
  assert.equal(E.go(s,'balcony'),false);assert.equal(s.node,'stairs');
  assert.ok(E.drainEvents(s).some(e=>e.type==='locked'));
  E.winDuel(s,1,3);assert.equal(E.go(s,'balcony'),true);
});

test('empty-handed at the corner: a scare, no fight; with the bag: act one starts',()=>{
  const s=E.create();E.go(s,'corner');let ev=E.drainEvents(s);
  assert.ok(ev.some(e=>e.type==='scare'));assert.ok(!ev.some(e=>e.type==='duel'));
  E.go(s,'arcade');E.go(s,'alley');E.pickup(s,'bag');E.go(s,'arcade');E.drainEvents(s);E.go(s,'corner');ev=E.drainEvents(s);
  assert.ok(ev.some(e=>e.type==='duel'&&e.act===1));
});

test('act two starts on the balcony only after act one, and not twice',()=>{
  const s=E.create();E.winDuel(s,1,2);E.go(s,'stairs');E.drainEvents(s);E.go(s,'balcony');
  assert.ok(E.drainEvents(s).some(e=>e.type==='duel'&&e.act===2));
  E.winDuel(s,2,2);E.go(s,'stairs');E.go(s,'balcony');assert.ok(!E.drainEvents(s).some(e=>e.type==='duel'));
});

test('items: only where they lie, only once; the tincture adds a life up to the cap',()=>{
  const s=E.create();
  assert.equal(E.pickup(s,'bag'),false,'the bag is in the alley, not here');
  E.go(s,'stairs');assert.equal(E.pickup(s,'tincture'),true);assert.equal(s.lives,4);assert.equal(E.pickup(s,'tincture'),false);
  const t=E.create({lives:4});E.go(t,'stairs');E.pickup(t,'tincture');assert.equal(t.lives,E.MAX_LIVES);
});

test('following the hint (next hop toward the goal) and picking up what lies there finishes the story',()=>{
  const s=E.create();let fights=0,steps=0;
  while(!s.flags.act2Won&&steps<40){
    for(const id of E.itemsHere(s))E.pickup(s,id);
    for(const e of E.drainEvents(s))if(e.type==='duel'){fights++;E.winDuel(s,e.act,s.lives);}
    if(s.flags.act2Won)break;
    const n=E.nextHop(s);assert.ok(n,'no hint at '+s.node+' with goal '+E.goal(s));
    E.go(s,n);steps++;
    for(const e of E.drainEvents(s))if(e.type==='duel'){fights++;E.winDuel(s,e.act,s.lives);}
  }
  assert.equal(s.flags.act2Won,true);assert.equal(fights,2);assert.ok(steps<=12,'took '+steps+' steps');
});

test('the hint goes to the corner first, to the alley after the scare, and up the stairs after act one',()=>{
  const s=E.create();assert.equal(E.nextHop(s),'corner');
  E.go(s,'corner');assert.equal(E.goal(s),'alley');assert.equal(E.nextHop(s),'arcade');
  E.go(s,'arcade');assert.equal(E.nextHop(s),'alley');
  E.winDuel(s,1,3);assert.equal(E.nextHop(s),'stairs');
});

test('every place has something to look at (a clue or an item), so no stop is empty',()=>{
  for(const n of Object.keys(E.NODES)){
    if(n==='balcony')continue;   // the fight is what is there
    const s=E.create();s.node=n;
    assert.ok(E.cluesHere(s).length+E.itemsHere(s).length>0,n+' is empty');
  }
});

test('once you know you need the slippers, every place says where to go, until the story is done',()=>{
  const want={needBag:/横巷|鞋摊/,haveBag:/街口/,upstairs:/阳台|楼梯/};
  const s=E.create();E.go(s,'corner');
  for(const n of ['corner','arcade','alley','yard','stairs']){s.node=n;assert.match(E.guide(s)||'',want.needBag,n+' without the bag');}
  s.items.bag=true;
  for(const n of ['arcade','alley','yard','stairs']){s.node=n;assert.match(E.guide(s)||'',want.haveBag,n+' with the bag');}
  E.winDuel(s,1,3);
  for(const n of ['corner','arcade','alley','yard','stairs']){s.node=n;assert.match(E.guide(s)||'',want.upstairs,n+' after the street fight');}
  E.winDuel(s,2,3);assert.equal(E.guide(s),null);
});

test('before the scare there is no standing instruction (the player is free to look around)',()=>{
  const s=E.create();assert.equal(E.guide(s),null);E.go(s,'alley');assert.equal(E.guide(s),null);
});
