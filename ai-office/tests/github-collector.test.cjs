// Duet's desk watches the account's GitHub event feed for claude/* branches. No network here: the feed is a redacted
// fixture and `gh api` is a stand-in script or an injected function.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),{randomBytes}=require('node:crypto');
const C=require('../office-core.js'),M=60000,T=Date.parse('2026-12-08T06:00:00Z'),NIGHT=Date.parse('2026-12-08T17:00:00Z');
const fixture=path.join(__dirname,'fixtures','github-events.json'),fake=path.join(__dirname,'fixtures','fake-gh.cjs');
const source=(extra={})=>({type:'github',user:'AliceLJY',waitLabel:'等派活',...extra});

test('feed reading: claude/* create and push are work, a PR opened from one is a delivery, everything else is ignored',async()=>{
  const {githubSignals}=await import('../server/collectors.mjs'),feed=JSON.parse(await fs.readFile(fixture,'utf8'));
  const found=githubSignals(feed,'claude/',T);
  // 05:55 push to claude/example-task beats the 05:50 branch creation; main, a look-alike name, a bare prefix, a
  // deletion, a bad time and a time from the future do not count. 05:52 is the one PR opened from claude/*.
  assert.deepEqual(found,{workAt:Date.parse('2026-12-08T05:55:00Z'),prAt:Date.parse('2026-12-08T05:52:00Z')});
  assert.deepEqual(Object.keys(found).sort(),['prAt','workAt'],'only two times leave the reader');
  assert.deepEqual(githubSignals([],'claude/',T),{workAt:0,prAt:0});
  assert.throws(()=>githubSignals({message:'Not Found'},'claude/',T));
  // A push whose commit list is empty (how the feed looks now) still counts: only the ref is read.
  assert.equal(githubSignals([{type:'PushEvent',created_at:new Date(T).toISOString(),payload:{ref:'refs/heads/claude/a',commits:[]}}],'claude/',T).workAt,T);
});

test('asks at most once every two minutes, keeps the last answer in between, failures are remembered and log no content',async()=>{
  const {githubActivity,GITHUB_TIMEOUT}=await import('../server/collectors.mjs'),body=await fs.readFile(fixture,'utf8');
  let calls=0,fail=false;const logs=[],seen=[];
  const run=async(file,args,options)=>{calls++;seen.push({file,args,options});if(fail)throw Object.assign(new Error('boom'),{stderr:'secret stderr'});return body;};
  const ask=(memory,now,extra)=>githubActivity(source(extra),memory,{now,run,log:m=>logs.push(m)});
  let memory={},r=await ask(memory,T);memory={...memory,...r.memory};
  assert.equal(calls,1);assert.deepEqual(seen[0].file,'/opt/homebrew/bin/gh');assert.deepEqual(seen[0].args,['api','/users/AliceLJY/events?per_page=100']);
  // Under the office's own 10 s collector timeout, so a hung gh fails here and the failure is remembered (review of PR #11).
  assert.equal(seen[0].options.timeout,GITHUB_TIMEOUT);assert.ok(GITHUB_TIMEOUT<=8000);assert.equal(seen[0].options.killSignal,'SIGKILL');assert.equal(r.workAt,Date.parse('2026-12-08T05:55:00Z'));
  for(const dt of [10e3,60e3,119e3]){const c=await ask(memory,T+dt);assert.equal(calls,1,'cached at +'+dt);assert.equal(c.workAt,r.workAt);assert.equal(c.memory,undefined);}
  // A shorter interval in the config cannot make it ask more often.
  await ask(memory,T+60e3,{intervalMs:1000});assert.equal(calls,1);
  r=await ask(memory,T+2*M);memory={...memory,...r.memory};assert.equal(calls,2);
  fail=true;r=await ask(memory,T+4*M);memory={...memory,...r.memory};assert.equal(r.error,undefined,'a miss 2 min after a good read keeps it');assert.equal(calls,3);
  // The failure is remembered too, so a broken gh is not hammered every ten seconds.
  assert.equal((await ask(memory,T+5*M)).error,undefined);assert.equal(calls,3);
  fail=false;r=await ask(memory,T+6*M);memory={...memory,...r.memory};assert.equal(r.error,undefined);
  // Log: success or failure only, once per change, never the feed, a branch, a repository or stderr.
  assert.deepEqual(logs,['github collector: fetch ok','github collector: fetch failed','github collector: fetch ok']);
  // A sighting that has scrolled off the feed is not forgotten.
  const empty=await githubActivity(source(),{...memory,ghFetchedAt:T},{now:T+10*M,run:async()=>'[]'});assert.equal(empty.workAt,Date.parse('2026-12-08T05:55:00Z'));
  // Not JSON, or not a list, is a failure.
  for(const out of ['<html>','{"message":"Not Found"}']){const x=await githubActivity(source(),{},{now:T,run:async()=>out});assert.equal(x.error,true);}
});

test('a blip is not a lost signal: a failed ask within 10 min of the last good one keeps that answer, longer reads unknown',async()=>{
  // 12-09 the feed timed out on about half the asks for an hour (api.github.com TLS handshakes, the same in a terminal);
  // each miss turned the desk to 信号不明 for two minutes and back. A miss right after a good read now keeps that read.
  const {githubActivity,GITHUB_GRACE}=await import('../server/collectors.mjs'),body=await fs.readFile(fixture,'utf8');
  assert.equal(GITHUB_GRACE,10*M);
  let fail=false;const logs=[];
  const run=async()=>{if(fail)throw new Error('TLS handshake timeout');return body;};
  const ask=(memory,now)=>githubActivity(source(),memory,{now,run,log:m=>logs.push(m)});
  let memory={},r=await ask(memory,T);memory={...memory,...r.memory};const good=r.workAt;assert.ok(good>0);
  fail=true;
  for(const dt of [2,4,6,8,10]){r=await ask(memory,T+dt*M);memory={...memory,...r.memory};assert.equal(r.error,undefined,'kept at +'+dt+' min');assert.equal(r.workAt,good);}
  // Still asked every two minutes while failing, and logged once.
  assert.deepEqual(logs,['github collector: fetch ok','github collector: fetch failed']);
  r=await ask(memory,T+12*M);memory={...memory,...r.memory};assert.equal(r.error,true,'past the grace it is unknown');
  // Between asks the unknown stands; a good read brings the desk back and logs once.
  assert.equal((await ask(memory,T+13*M)).error,true);
  fail=false;r=await ask(memory,T+14*M);assert.equal(r.error,undefined);assert.equal(r.workAt,good);
  assert.deepEqual(logs,['github collector: fetch ok','github collector: fetch failed','github collector: fetch ok']);
  // Never a good read (start-up while the network is down): unknown at once, not a made-up idle.
  assert.equal((await githubActivity(source(),{},{now:T,run:async()=>{throw new Error('down');}})).error,true);
});

test('a gh that hangs is asked once: the next ticks do not start another while it is still running',async()=>{
  const {githubActivity}=await import('../server/collectors.mjs');
  let calls=0,release;const hang=()=>{calls++;return new Promise(r=>{release=r;});};
  const src=source({user:'hang-test'});
  const first=githubActivity(src,{},{now:T,run:hang});
  // The office gave up on the first tick (its own timeout) and kept no memory: later ticks must still not ask again.
  for(const dt of [10e3,20e3,30e3]){const r=await githubActivity(src,{},{now:T+dt,run:hang});assert.equal(r.error,true);assert.equal(calls,1,'asked again at +'+dt);}
  release('[]');assert.deepEqual((await first).memory.ghError,false);
  // Once it has finished, a tick with nothing remembered asks again.
  await githubActivity(src,{},{now:T+40e3,run:async()=>{calls++;return '[]';}});assert.equal(calls,2);
});

test('status table: busy for 15 min after work, a new PR is done for 20 s, idle says 等派活 day and night, errors are unknown',async()=>{
  const {reduceMember}=await import('../server/core.mjs');
  const step=(prev,signal,now,src=source())=>reduceMember(src,signal,{...prev,memory:{...prev.memory,...signal?.memory}},now);
  let m=step({},{workAt:T-5*M,prAt:0},T);assert.equal(m.status,'busy');assert.equal(m.badge,'');
  assert.equal(step({},{workAt:T-14*M-59e3,prAt:0},T).status,'busy');
  m=step({},{workAt:T-15*M,prAt:0},T);assert.equal(m.status,'idle');assert.equal(m.badge,'等派活');
  m=step({},{workAt:0,prAt:0},T);assert.equal(m.status,'idle');assert.equal(m.badge,'等派活');
  assert.equal(step({},{workAt:NIGHT-60*M,prAt:0},NIGHT).status,'idle','no work at night is still idle, not off');
  assert.equal(step({},{workAt:T-20*M,prAt:0},T,source({busyMinutes:30})).status,'busy');
  assert.equal(step({},{error:true},T).status,'unknown');
  // A PR opened from a claude/* branch: done for 20 s, then back to work (the push came just before).
  m=step({},{workAt:T-2*M,prAt:T-M},T);assert.equal(m.status,'done');
  m=step(m,{workAt:T-2*M,prAt:T-M},T+10e3);assert.equal(m.status,'done');
  m=step(m,{workAt:T-2*M,prAt:T-M},T+21e3);assert.equal(m.status,'busy','the same PR does not count twice');
  m=step(m,{workAt:T-2*M,prAt:T+30e3},T+40e3);assert.equal(m.status,'done','a second PR is a second delivery');
  // Busy counts from when the office first sees the work: a push that turns up 20 minutes late in the feed still shows.
  m=step({},{workAt:T-60*M,prAt:0},T);assert.equal(m.status,'idle','old work at start-up is a baseline');
  m=step(m,{workAt:T-20*M,prAt:0},T+M);assert.equal(m.status,'busy','late in the feed, still seen as work');
  m=step(m,{workAt:T-20*M,prAt:0},T+15*M);assert.equal(m.status,'busy');
  m=step(m,{workAt:T-20*M,prAt:0},T+16*M+1);assert.equal(m.status,'idle');
  // First sight at start-up of a PR from hours ago is a baseline, not a delivery.
  assert.equal(step({},{workAt:0,prAt:T-3*60*M},T).status,'idle');
  // Unknown never turns into idle: with the feed broken the badge does not claim she is waiting.
  m=step({},{error:true},T);assert.equal(m.status,'unknown');assert.notEqual(m.badge,'等派活');
});

test('through a real command: execFile on a stand-in gh, office snapshot, config checks',async t=>{
  const {collect}=await import('../server/collectors.mjs');
  const r=await collect(source({command:[process.execPath,fake,fixture]}),{},{now:T});assert.equal(r.workAt,Date.parse('2026-12-08T05:55:00Z'));assert.equal(r.prAt,Date.parse('2026-12-08T05:52:00Z'));
  assert.equal((await collect(source({command:[process.execPath,fake,'--fail']}),{},{now:T})).error,true);
  assert.equal((await collect(source({user:'someone-else',command:[process.execPath,fake,fixture]}),{},{now:T})).error,true);
  const {createOffice,validateConfig}=await import('../server/office-server.mjs');
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'office-github-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const roster=[{id:'cc',name:'CC',role:'总监',color:'#D18A65',desk:0,source:{type:'push'}},{id:'duet',name:'Duet',role:'试玩巡检 · 补测试',color:'#B84A78',desk:5,look:9,source:source({command:[process.execPath,fake,fixture]})}];
  const error=console.error,logs=[];console.error=(...v)=>logs.push(v.join(' '));t.after(()=>{console.error=error;});
  let now=T;const office=await createOffice({config:{makotoAudit:null,roster},token:randomBytes(24).toString('hex'),stateFile:path.join(dir,'state.json'),clock:()=>now,sceneCollector:async()=>({})});
  await office.poll();let duet=office.snapshot().roster.find(a=>a.id==='duet');C.validateSceneFields(office.snapshot());
  assert.equal(duet.status,'done','PR opened 8 minutes ago is fresh: one delivery');
  now=T+30e3;await office.poll();assert.equal(office.snapshot().roster.find(a=>a.id==='duet').status,'busy');
  now=T+20*M;await office.poll();duet=office.snapshot().roster.find(a=>a.id==='duet');assert.equal(duet.status,'idle');assert.equal(duet.badge,'等派活');
  const logged=logs.join('\n');for(const secret of ['example-task','repo-a','repo-b','example-user','claude/'])assert.ok(!logged.includes(secret),'log leaks '+secret);
  assert.ok(logs.some(l=>l.includes('github collector: fetch ok')));
  const snap=JSON.stringify(office.snapshot());for(const secret of ['example-task','repo-a','claude/'])assert.ok(!snap.includes(secret));
  const base={id:'duet',name:'Duet',role:'x',color:'#B84A78'};
  for(const src of [{type:'github'},{type:'github',user:'-bad'},{type:'github',user:'AliceLJY',branchPrefix:'claude'},{type:'github',user:'AliceLJY',branchPrefix:'claude/a b'},{type:'github',user:'AliceLJY',command:['gh','api']},{type:'github',user:'AliceLJY',command:'gh api'},{type:'github',user:'AliceLJY',intervalMs:1000},{type:'github',user:'AliceLJY',busyMinutes:0},{type:'github',user:'AliceLJY',waitLabel:'x'.repeat(17)}])assert.throws(()=>validateConfig({roster:[{...base,source:src}]}),JSON.stringify(src));
  validateConfig({roster:[{...base,source:{type:'github',user:'AliceLJY',branchPrefix:'claude/',command:['/opt/homebrew/bin/gh','api'],intervalMs:120000,busyMinutes:15,waitLabel:'等派活'}}]});
  // A narrower prefix past the slash (Duet's own branches are claude/project-thread-*).
  validateConfig({roster:[{...base,source:{type:'github',user:'AliceLJY',branchPrefix:'claude/project-thread-'}}]});
});
