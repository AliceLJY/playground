// CC 派活时蒸笼自己飞去送虾饺：真跑模拟，看它飞没飞到人身边、送几次、手能不能接管、会不会误记成客人送的点心。
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'..','js',f),'utf8');
function house(){
  const people={kimi:{id:'kimi',kind:'member',inHouse:true,x:436,y:636,member:{name:'Kimi'}},agy:{id:'agy',kind:'member',inHouse:true,x:184,y:924,member:{name:'Agy'}},codex:{id:'codex',kind:'member',inHouse:false,x:0,y:0,member:{name:'Codex'}}};
  const got=[],posted=[];
  const window={HOUSE_CHARACTERS:{getEntityById:id=>people[id]||null,findNearestRecipient:()=>null,triggerDispatchReaction:id=>got.push(id),triggerTreatReaction:()=>got.push('manual')},HOUSE_STATE:{sendRealTreat:()=>posted.push(1)}};
  const ctx=vm.createContext({window,localStorage:{getItem:()=>null,setItem(){}},navigator:{},document:{},console,performance,Math});
  vm.runInContext(read('config.js'),ctx);vm.runInContext(read('steamer-toy.js'),ctx);
  const S=window.HOUSE_STEAMER,home=window.HOUSE_CONFIG.STEAMER_HOME;let now=0,reduced=false;
  const run=(sec,each)=>{for(let t=0;t<sec;t+=1/60){now+=1/60;S.update(1/60,now,reduced);each&&each();}};
  return {S,home,people,got,posted,run,setReduced:v=>{reduced=v;}};
}
test('派活给谁就飞到谁身边开盖，送完飘回一楼；不加你的计数，也不往办公室记账',()=>{
  const h=house();h.S.setDispatched(['kimi']);let opened=null,top=1e9;
  h.run(20,()=>{const a=h.S.getAuto();if(a){top=Math.min(top,a.y);if(a.stage==='open'&&!opened)opened={...a};}});
  assert.ok(opened,'没飞到开盖那一步');
  assert.ok(Math.hypot(opened.x-h.people.kimi.x,opened.y-h.people.kimi.y)<95,`开盖处离人太远：${JSON.stringify(opened)}`);
  assert.ok(top<h.home.y-400,'没有真的飞上楼');
  assert.deepEqual(h.got,['kimi']);assert.equal(h.S.getMode(),'idle');assert.equal(h.S.getDeliveredCount(),0);assert.equal(h.posted.length,0);
});
test('人在走，蒸笼跟着他落点',()=>{
  const h=house();h.S.setDispatched(['kimi']);let at=null;
  h.run(12,()=>{const a=h.S.getAuto();if(a&&a.stage==='fly')h.people.kimi.x=Math.max(316,h.people.kimi.x-0.6);if(a&&a.stage==='open'&&!at)at=a.x-h.people.kimi.x;});
  assert.ok(at!==null&&Math.abs(Math.abs(at)-60)<3,`落点偏了 ${at}`);
});
test('接活的人还在爬楼梯就先等着，坐下才起飞；一直走个不停也不死等',()=>{
  const h=house();h.people.kimi.path=[{},{}];h.S.setDispatched(['kimi']);h.run(8);assert.equal(h.S.getAuto(),null);
  h.people.kimi.path=[];h.run(12);assert.deepEqual(h.got,['kimi']);
  const g=house();g.people.kimi.path=[{}];g.S.setDispatched(['kimi']);g.run(35);assert.deepEqual(g.got,['kimi']);
});
test('停在离墙远的一侧：右边的人从左边送，左边的人从右边送',()=>{
  for(const [x,want] of [[582,-1],[166,1]]){const h=house();h.people.kimi.x=x;h.S.setDispatched(['kimi']);let s=0;h.run(12,()=>{const a=h.S.getAuto();if(a&&a.stage==='open'&&!s)s=Math.sign(a.x-x);});assert.equal(s,want,`x=${x}`);}
});
test('同一份名单每 10 秒来一次也只送一回；闪断再出现不重送，隔久了的新活会再送',()=>{
  const h=house();for(let i=0;i<4;i++){h.S.setDispatched(['kimi']);h.run(10);}assert.deepEqual(h.got,['kimi']);
  const g=house();g.S.setDispatched(['kimi']);g.run(12);g.S.setDispatched([]);g.run(5);g.S.setDispatched(['kimi']);g.run(12);assert.equal(g.got.length,1);
  g.S.setDispatched([]);g.run(40);g.S.setDispatched(['kimi']);g.run(12);assert.equal(g.got.length,2);
});
test('一次派给两位，挨个送',()=>{const h=house();h.S.setDispatched(['kimi','agy']);h.run(35);assert.deepEqual(h.got,['kimi','agy']);});
test('半空中手接得住蒸笼，松手后这一趟会补送',()=>{
  const h=house();h.S.setDispatched(['kimi']);while(!(h.S.getAuto()&&h.S.getAuto().y<900))h.run(1/60);
  const a=h.S.getAuto();assert.equal(h.S.onPointerDown(a.x,a.y,1,false),true);assert.equal(h.S.getMode(),'dragging');h.run(1);assert.deepEqual(h.got,[]);
  h.S.onPointerUp(1,false);h.run(25);assert.deepEqual(h.got,['kimi']);
});
test('不在楼里的人不送，也不会卡住后面的人；还没起飞活就收回了也不送',()=>{
  const h=house();h.S.setDispatched(['codex','kimi']);h.run(45);assert.deepEqual(h.got,['kimi']);
  const g=house();g.S.setDispatched(['kimi','agy']);g.run(3);g.S.setDispatched(['kimi']);g.run(30);assert.deepEqual(g.got,['kimi']);
});
test('系统设了减少动态：蒸笼不飞，虾饺直接出现在手边',()=>{
  const h=house();h.setReduced(true);h.S.setDispatched(['kimi']);let flew=false;h.run(8,()=>{if(h.S.getAuto())flew=true;});assert.equal(flew,false);assert.deepEqual(h.got,['kimi']);assert.equal(h.S.getMode(),'idle');
});
