// A colleague leaves the roster (Dots, 2026-12): today's saved state and old daily history still name them.
// The office must still start, old days must still replay, nobody else's entries may go, and the log says only a number.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),{randomBytes}=require('node:crypto');
const C=require('../office-core.js'),T=Date.parse('2026-11-02T06:00:07Z'),M=60000,iso=n=>new Date(n).toISOString();
const person=(id,desk,extra={})=>({id,name:id,role:'tester',color:'#8DA66F',desk,source:{type:'push'},...extra});
const before=[person('cc',0),person('codex',1),person('dots',5,{source:{type:'push',waitLabel:'等派活'}})];
const after=[person('cc',0),person('codex',1),person('duet',5,{source:{type:'push',waitLabel:'等派活'}})];
const keep=[{at:iso(T-9*M),kind:'handoff',ids:['cc','codex']},{at:iso(T-8*M),kind:'meeting',ids:['cc','codex']},{at:iso(T-7*M),kind:'visitor',n:2},{at:iso(T-6*M),kind:'gate',id:'cc',ok:true},{at:iso(T-5*M),kind:'snack',ids:['codex']}];
const gone=[{at:iso(T-4*M),kind:'handoff',ids:['cc','dots']},{at:iso(T-4*M),kind:'snack',ids:['dots']},{at:iso(T-4*M),kind:'quota',ids:['dots'],clear:false},{at:iso(T-4*M),kind:'gate',id:'dots',ok:false},{at:iso(T-4*M),kind:'return',ids:['dots']}];
const trimmed={at:iso(T-3*M),kind:'meeting',ids:['cc','dots','codex']},supper={at:iso(T-2*M),kind:'supper',ids:['dots','codex']};
const timelineKeep=[{at:iso(T-10*M),id:'cc',s:'busy'},{at:iso(T-10*M),id:'codex',s:'idle'}],timelineGone=[{at:iso(T-10*M),id:'dots',s:'busy'},{at:iso(T-1*M),id:'dots',s:'done'}];

async function dir(t){const d=await fs.mkdtemp(path.join(os.tmpdir(),'office-retire-'));t.after(()=>fs.rm(d,{recursive:true,force:true}));return d;}
function captureLogs(t){const error=console.error,logs=[];console.error=(...v)=>logs.push(v.join(' '));t.after(()=>{console.error=error;});return logs;}

test('state that still names a retired colleague: office starts, their entries go, everyone else stays, log is a number',async t=>{
  const d=await dir(t),{createOffice}=await import('../server/office-server.mjs'),stateFile=path.join(d,'state.json'),token=randomBytes(24).toString('hex');
  const config=(r,retired)=>({makotoAudit:null,historyDir:path.join(d,'history'),roster:r,...(retired?{retired}:{})});
  // A real state file written by an office that still had Dots, then today's traces of Dots added everywhere they can be.
  const old=await createOffice({config:config(before),token,stateFile,clock:()=>T,collector:async()=>({})});await old.poll();await old.flush();
  const state=JSON.parse(await fs.readFile(stateFile,'utf8'));
  Object.assign(state.scene,{events:[...keep,...gone,trimmed,supper],timeline:[...timelineKeep,...timelineGone],dispatched:['codex','dots'],gate:{at:iso(T-M),id:'dots',ok:false,n:1},snack:{id:'dots',at:iso(T-M)},snackAtById:{dots:T-M,codex:T-5*M},supper:{at:iso(T-2*M),ids:['dots','codex']},huddle:{since:T-3*M,members:['cc','dots','codex']},timelineLast:{cc:'busy',codex:'idle',dots:'done'}});
  state.quota={dots:T+60*M,codex:T+60*M};
  await fs.writeFile(stateFile,JSON.stringify(state));
  // Without Dots on the roster the unpruned file is rejected by the strict schemas: this is the failure being fixed.
  assert.throws(()=>C.validateSceneFields({roster:after,scene:{...C.emptyScene(),gate:state.scene.gate}}));
  // Not listed as retired (a typo, a desk commented out by mistake): the office still refuses to start and keeps the file.
  await assert.rejects(createOffice({config:config(after),token,stateFile,clock:()=>T,collector:async()=>({})}));
  await assert.rejects(createOffice({config:config(after,['dotz']),token,stateFile,clock:()=>T,collector:async()=>({})}));
  assert.deepEqual(JSON.parse(await fs.readFile(stateFile,'utf8')).quota,state.quota,'a refused start leaves the file alone');
  const logs=captureLogs(t);
  const office=await createOffice({config:config(after,['dots']),token,stateFile,clock:()=>T,collector:async()=>({})});
  const line=logs.find(l=>l.includes('pruned'));assert.ok(line,'a count is logged');assert.match(line,/state: pruned \d+ entries/);assert.ok(!/dots|Dots/.test(logs.join('\n')),'the log never names who or what');
  // Read before the first tick: a tick may legitimately end the huddle or clear the folders on its own.
  const snap=office.snapshot();C.validateSceneFields(snap);
  const kinds=snap.events.map(e=>e.kind+':'+(e.ids||[e.id]).join('+'));
  for(const e of keep)assert.ok(kinds.includes(e.kind+':'+(e.ids||[e.id]).join('+')),'kept '+e.kind);
  assert.ok(kinds.includes('meeting:cc+codex'),'a meeting with Dots in it keeps the others');assert.ok(kinds.includes('supper:codex'));
  assert.ok(!JSON.stringify(snap.events).includes('dots'));assert.equal(snap.events.filter(e=>e.kind==='handoff').length,1,'a hand-off to Dots goes whole');
  assert.deepEqual(snap.scene.dispatched,['codex']);assert.equal(snap.scene.gate,null);assert.equal(snap.scene.snack,null);assert.deepEqual(snap.scene.supper.ids,['codex']);
  assert.deepEqual(snap.scene.meeting.members,['cc','codex']);assert.deepEqual(Object.keys(snap.quota),['codex']);
  await office.poll();C.validateSceneFields(office.snapshot());await office.flush();const saved=JSON.parse(await fs.readFile(stateFile,'utf8'));
  assert.ok(!JSON.stringify(saved.scene.timeline).includes('dots'));for(const e of timelineKeep)assert.ok(saved.scene.timeline.some(x=>x.id===e.id&&x.at===e.at&&x.s===e.s));
  assert.ok(!('dots' in saved.members));assert.ok(!('dots' in saved.scene.snackAtById));assert.equal(saved.scene.snackAtById.codex,T-5*M);
  // A second start has nothing left to cut and logs nothing.
  logs.length=0;await createOffice({config:config(after,['dots']),token,stateFile,clock:()=>T,collector:async()=>({})});assert.ok(!logs.some(l=>l.includes('pruned')));
  // Someone still on the roster cannot be listed as retired.
  await assert.rejects(createOffice({config:config(after,['codex']),token,stateFile,clock:()=>T,collector:async()=>({})}),/Invalid retired list/);
});

test('an old day that names a retired colleague still replays, with everyone else intact',async t=>{
  const d=await dir(t),{historyReader}=await import('../server/history.mjs'),day='2026-11-02';
  const stats={today:{visitors:2,treats:0,meetings:2,handoffs:2,calls:0}};
  await fs.writeFile(path.join(d,day+'.json'),JSON.stringify({day,events:[...keep,...gone,trimmed,supper],stats,timeline:[...timelineKeep,...timelineGone]}));
  // Before: the strict check alone throws, so the reader returned nothing for the whole day.
  const raw=JSON.parse(await fs.readFile(path.join(d,day+'.json'),'utf8'));assert.throws(()=>C.validateHistory(raw,after,day));
  assert.equal(await historyReader(d,after).get(day),null,'not listed as retired: the day still fails closed');
  const logs=[],reader=historyReader(d,after,m=>logs.push(m),['dots']);
  assert.deepEqual(await reader.list(),[{day,events:keep.length+2,timeline:timelineKeep.length}]);
  const got=await reader.get(day);assert.ok(got);C.validateHistory(got,after,day);
  for(const e of keep)assert.ok(got.events.some(x=>x.kind===e.kind&&x.at===e.at&&JSON.stringify(x.ids||x.id)===JSON.stringify(e.ids||e.id)),'kept '+e.kind);
  assert.deepEqual(got.events.find(e=>e.at===trimmed.at).ids,['cc','codex']);assert.deepEqual(got.events.find(e=>e.kind==='supper').ids,['codex']);
  assert.deepEqual(got.timeline,timelineKeep);assert.deepEqual(got.stats,stats);assert.ok(!JSON.stringify(got).includes('dots'));
  assert.equal(logs.length,1);assert.match(logs[0],/^history 2026-11-02: pruned \d+ entries/);assert.ok(!logs[0].includes('dots'));
  // The replay itself runs over the pruned day.
  const replay=C.createReplay(got,after);assert.ok(replay);
  // A day that was already clean reads exactly as before and logs nothing.
  const clean={day:'2026-11-01',events:keep.map(e=>({...e,at:iso(Date.parse(e.at)-86400000)})),stats,timeline:timelineKeep.map(e=>({...e,at:iso(Date.parse(e.at)-86400000)}))};
  await fs.writeFile(path.join(d,'2026-11-01.json'),JSON.stringify(clean));logs.length=0;
  assert.deepEqual(await reader.get('2026-11-01'),C.validateHistory(clean,after,'2026-11-01'));assert.equal(logs.length,0);
});

test('pruning never loosens anything else: unknown ids in bot keys, bad events from people still on the roster',async t=>{
  const d=await dir(t),{createOffice}=await import('../server/office-server.mjs'),{pruneEvents}=await import('../server/retire.mjs'),token=randomBytes(24).toString('hex');
  await assert.rejects(createOffice({config:{makotoAudit:null,roster:after},token,botKeys:{dots:'open'},stateFile:path.join(d,'s.json'),clock:()=>T,collector:async()=>({})}),/Unknown bot in keys: dots/);
  // An event that is broken for another reason is not touched, so the strict check still sees it.
  const broken={at:iso(T),kind:'handoff',ids:['cc']};assert.deepEqual(pruneEvents([broken],after,['dots']),{events:[broken],removed:0});
  // Broken before Dots left, with Dots in it: left as it is, so the strict check still rejects it (review of PR #11).
  const before=[{at:iso(T),kind:'handoff',ids:['cc','dots','codex']},{at:iso(T),kind:'snack',ids:['dots','codex']},{at:'garbage',kind:'meeting',ids:['cc','dots']},{at:iso(T),kind:'meeting',ids:['cc','cc','dots']},{at:iso(T),kind:'gate',id:'dots',ok:'yes'}];
  for(const e of before){const r=pruneEvents([e],after,['dots']);assert.deepEqual(r,{events:[e],removed:0},JSON.stringify(e));assert.throws(()=>C.validateSceneFields({roster:after,events:r.events}));}
  const {historyReader}=await import('../server/history.mjs'),day='2026-11-02';
  await fs.writeFile(path.join(d,day+'.json'),JSON.stringify({day,events:[broken,{...gone[0]}],stats:{today:{}},timeline:[]}));
  assert.equal(await historyReader(d,after,()=>{},['dots']).get(day),null,'a day with a real defect still fails closed');
  await fs.writeFile(path.join(d,day+'.json'),JSON.stringify({day,events:[before[0]],stats:{today:{}},timeline:[]}));
  assert.equal(await historyReader(d,after,()=>{},['dots']).get(day),null,'a three-person hand-off with Dots in it is not turned into a valid one');
});
