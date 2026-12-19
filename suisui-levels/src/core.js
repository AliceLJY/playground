// 碎碎平安 · 闯关版 rules: levels, things, powers, hit resolution, spawning.
// No DOM, no drawing: the page and tools/autoplay.cjs run the same code, so the bot plays the real rules.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SuiRun=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';

// Play field in logical units; the page scales it to the visible viewport.
const W=360,H=540;
// Drawn and hit size = KINDS r x RS (bosses x RSB): on a 390 px phone the field is ~330 px wide, so things need to be big.
const RS=1.45,RSB=1.22;
const rOf=(K)=>K.r*(K.boss?RSB:RS);

// Gesture thresholds, copied from suisui/src/core.js (G): tap < 280 ms and < 18 px, hold starts after 280 ms
// without moving and is full after 1 s, a swipe's speed is read over the last 80 ms.
const G={tapMs:280,moveTol:18,holdMs:1000,flingWindow:80,flingMin:600,flingMax:5000,noteMax:10};

// Material decides how a thing breaks. Rows copied from suisui/src/core.js KINDS (fx, sound, engine opts, shake);
// only the keys are renamed by material. Shard counts there are for ~100 px items; shardScale() shrinks them.
const MATS={
  porcelain:  {fx:'shatter',sound:'porcelain',  opts:{n:[160],duration:1500},shake:0.55},
  glass:      {fx:'shatter',sound:'glass',      opts:{n:[260],duration:1300},shake:0.5},
  jade:       {fx:'shatter',sound:'jade',       opts:{n:[140],duration:1500},shake:0.55},
  earthenware:{fx:'sand',   sound:'crumble',    opts:{grain:2.5,duration:1700},shake:0.35},
  paper:      {fx:'ember',  sound:'burn',       opts:{duration:1700},shake:0.15},
  book:       {fx:'dust',   sound:'whoosh',     opts:{duration:1500},shake:0.1},
  wax:        {fx:'melt',   sound:'melt',       opts:{},shake:0.1},
  firecracker:{fx:'snap',   sound:'firecracker',opts:{n:[1.8],duration:950},shake:0.75},
  bronze:     {fx:'vortex', sound:'swirl',      opts:{duration:1250},shake:0.2},
};

// Things. r = hit radius (logical units), hp = hits to break. Flags:
// armor: only a hold blast hurts it. move: drifts upward. split: breaks into two smaller ones (depth).
// chain: when it breaks, everything within chain units takes 2. stack: hp shown as a pile.
const KINDS={
  box:     {name:'旧纸箱',  mat:'book',       r:30,hp:1,words:['扔了','清了']},
  bottle:  {name:'空酒瓶',  mat:'glass',      r:26,hp:1,words:['碎碎平安','清了']},
  mug:     {name:'缺口杯',  mat:'porcelain',  r:26,hp:1,words:['碎碎平安','岁岁平安']},
  pot:     {name:'旧花盆',  mat:'earthenware',r:28,hp:1,words:['散了','清了']},
  sheet:   {name:'总结稿',  mat:'paper',      r:24,hp:1,words:['烧掉了','不写了']},
  folder:  {name:'文件夹',  mat:'paper',      r:27,hp:2,words:['烧干净','翻篇了']},
  parcel:  {name:'小快递',  mat:'book',       r:24,hp:1,words:['拆了','清了']},
  bigbox:  {name:'大快递箱',mat:'book',       r:44,hp:6,words:['拆完了','清空了']},
  bowls:   {name:'一摞碗',  mat:'porcelain',  r:30,hp:3,stack:true,words:['碎碎平安','岁岁平安']},
  plates:  {name:'一摞盘',  mat:'porcelain',  r:32,hp:4,stack:true,words:['碎碎平安','不洗了']},
  bubble:  {name:'追问',    mat:'glass',      r:34,hp:1,move:true,words:['不答了','破了']},
  dust:    {name:'灰团',    mat:'book',       r:34,hp:1,split:2,words:['扫了','散了']},
  jar:     {name:'糖果罐',  mat:'glass',      r:28,hp:2,words:['碎碎平安','甜的']},
  cracker: {name:'红鞭炮',  mat:'firecracker',r:26,hp:1,chain:130,words:['噼里啪啦','砰！']},
  sticky:  {name:'便利贴',  mat:'paper',      r:22,hp:1,words:['办完了','划掉']},
  wok:     {name:'油铁锅',  mat:'bronze',     r:36,hp:3,armor:true,words:['烟消云散','不刷了']},
  greasy:  {name:'油盘子',  mat:'porcelain',  r:28,hp:2,words:['碎碎平安','不洗了']},
  // bosses and their parts
  report:  {name:'年终总结大本子',mat:'paper',r:110,hp:40,boss:true,words:['总结完了']},
  suitcase:{name:'春运大箱子',mat:'book',     r:118,hp:999,boss:true,words:['到家了']},
  lock:    {name:'箱锁',    mat:'bronze',     r:20,hp:3,part:true,words:['咔哒']},
  slip:    {name:'烦心事红纸签',mat:'paper',  r:120,hp:999,boss:true,words:['碎碎平安']},
};

// Generic worries for the final slip when the player writes nothing. Nothing about anyone real.
const WORRIES=['年终总结','改稿','催进度','已读不回','加班','截止日','早起','堵车','返工','没睡够','亲戚追问','抢票'];
// What the relatives' bubbles ask. Common New Year teasing, nothing personal.
const ASKS=['工资多少？','有对象没？','啥时买房？','胖了吧？','考第几？','年终奖呢？','几时生娃？','还加班呢？'];
const TODOS=['订票','对账','改稿','回邮件','交报告','买年货','贴春联','打扫'];

// Levels: 腊月 to 除夕. hint = the one line shown at the bottom when the level opens (AGENTS.md).
// learn = the event that shows the player did it; the line then goes away (or moves to the next phase line).
// Numbers (goal, maxOn, spawnMs, hpAdd) are set from tools/autoplay.cjs runs, not by feel: see SPEC.md 6.
const LEVELS=[
  {id:1, day:'腊月初八', title:'大扫除 · 旧杂物', hint:'点一下，把旧杂物砸了', learn:'tapKill',
   kinds:{box:3,bottle:2,mug:2,pot:2}, goal:67, maxOn:6, spawnMs:850, hpAdd:0, news:'点'},
  {id:2, day:'腊月十二', title:'年终总结 · 纸堆', hint:'按住手指，一路划过去，一笔穿好几张', learn:'swipeMulti',
   kinds:{sheet:5,folder:2}, goal:84, maxOn:9, spawnMs:600, hpAdd:0, layout:'rows', news:'划'},
  {id:3, day:'腊月十五', title:'年货快递 · 堆成山', hint:'按住不放蓄力，松手炸开一片', learn:'holdHit',
   kinds:{bigbox:3,parcel:5}, goal:60, maxOn:8, spawnMs:700, hpAdd:0, cluster:true, news:'按住'},
  {id:4, day:'腊月十八', title:'厨房 · 碗碟成摞', hint:'一摞碗碟，连着点砸到底', learn:'stackKill',
   kinds:{bowls:3,plates:2,mug:1}, goal:48, maxOn:6, spawnMs:900, hpAdd:1, news:'一摞'},
  {id:5, day:'腊月二十', title:'亲戚追问 · 气泡', hint:'追问气泡往上飘，追着点破它', learn:'moveKill',
   kinds:{bubble:1}, goal:104, maxOn:6, spawnMs:650, hpAdd:0, news:'会动'},
  {id:6, day:'腊月廿三 · 小年', title:'大家伙 · 年终总结大本子', hint:'大家伙！连着砸，点它发光的地方砸得更狠', learn:'weakHit',
   kinds:{report:1}, boss:'report', bossHp:250, news:'弱点'},
  {id:7, day:'腊月廿四 · 扫尘', title:'扫尘 · 灰团', hint:'灰团一砸就分家，越砸越小，砸干净', learn:'split',
   kinds:{dust:1}, goal:160, maxOn:4, spawnMs:1100, hpAdd:1, news:'分家'},
  {id:8, day:'腊月廿五', title:'年货 · 糖果和鞭炮', hint:'点红鞭炮，把旁边的一起炸翻', learn:'chain',
   kinds:{jar:5,cracker:2}, goal:86, maxOn:10, spawnMs:600, hpAdd:1, news:'连炸'},
  {id:9, day:'腊月廿六', title:'待办 · 便利贴', hint:'一笔划穿三张以上，连击加倍', learn:'swipe3',
   kinds:{sticky:1}, goal:132, maxOn:14, spawnMs:420, hpAdd:1, layout:'rows', news:'连击'},
  {id:10,day:'腊月廿八', title:'洗刷 · 油铁锅', hint:'铁锅点不动，按住蓄满炸开它', learn:'armorKill',
   kinds:{wok:2,greasy:3}, goal:69, maxOn:7, spawnMs:800, hpAdd:1, news:'点不动'},
  {id:11,day:'腊月廿九', title:'大家伙 · 春运大箱子', hint:'先点开三把锁', learn:'phase',
   kinds:{suitcase:1}, boss:'suitcase', news:'三段', lockHp:60,
   phases:[{hint:'先点开三把锁',need:'locks'},{hint:'沿着拉链来回划，把它划开',need:'swipe',count:18},{hint:'按住蓄满再松手，把箱子炸开',need:'hold',count:4}]},
  {id:12,day:'除夕', title:'碎碎平安', hint:'这是你写下的烦心事，先连着点出裂纹', learn:'phase',
   kinds:{slip:1}, boss:'slip', news:'你的烦心事',
   phases:[{hint:'这是你写下的烦心事，先连着点出裂纹',need:'tap',count:240},{hint:'划开它，来回划',need:'swipe',count:16},{hint:'最后一下：按住蓄满，松手',need:'hold',count:1}]},
];

// Powers offered three at a time after each cleared level. cap = how many times one can be taken.
const POWERS={
  heavy: {name:'手更重',   desc:'点一下多砸 1',          cap:3},
  splash:{name:'碎片乱飞', desc:'砸碎时溅到旁边的，砸 1',cap:3},
  double:{name:'一下两响', desc:'点一下有 25% 砸两次',   cap:3},
  blade: {name:'刀风更利', desc:'划一下多砸 1，划得更宽',cap:3},
  fuse:  {name:'蓄力更快', desc:'蓄满快四分之一',        cap:2},
  blast: {name:'炸得更开', desc:'按住炸开的范围大三成',  cap:3},
  chain: {name:'一碎带一碎',desc:'砸碎时 30% 带走最近一个',cap:3},
  restock:{name:'补货更快',desc:'新东西来得更快更多',    cap:2},
};
const POWER_IDS=Object.keys(POWERS);

function rng(seed){let a=(seed>>>0)||1;return function(){a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}

// Player stats from the powers taken so far. pw = {id: count}.
function stats(pw){
  const n=(k)=>pw&&pw[k]||0;
  return{
    tapDmg:1+n('heavy'),
    splash:n('splash')?{r:70+24*n('splash'),dmg:1}:null,
    double:0.25*n('double'),
    swipeDmg:1+n('blade'),swipeW:26+12*n('blade'),
    chargeMs:G.holdMs*Math.pow(0.75,n('fuse')),
    blastR:100*(1+0.3*n('blast')),blastDmg:3+n('blast'),
    chain:[0,0.3,0.5,0.7][n('chain')],
    spawnK:Math.pow(0.8,n('restock')),moreOn:n('restock'),
  };
}

// Three different powers not yet at cap.
function offer(r,pw){
  const pool=POWER_IDS.filter(k=>(pw[k]||0)<POWERS[k].cap);
  const out=[];while(out.length<3&&pool.length){out.push(pool.splice(Math.floor(r()*pool.length),1)[0]);}
  return out;
}
// The bot's (and "start here directly" preset's) pick: first that matches the level ahead's needs.
const PREF={tap:['heavy','double','splash','chain','restock','blade','blast','fuse'],swipe:['blade','restock','heavy','chain','splash','double','blast','fuse'],hold:['blast','fuse','heavy','chain','splash','double','blade','restock']};
function pickFor(choices,next){const pref=PREF[next]||PREF.tap;for(const k of pref)if(choices.includes(k))return k;return choices[0];}
const LEVEL_MAIN={1:'tap',2:'swipe',3:'hold',4:'tap',5:'tap',6:'tap',7:'tap',8:'tap',9:'swipe',10:'hold',11:'hold',12:'tap'};
// Powers a player starting directly at level n gets: what a run through 1..n-1 would have picked (fixed seed).
function presetPowers(n,seed=7){
  const r=rng(seed),pw={};const got=[];
  for(let i=1;i<n;i++){const k=pickFor(offer(r,pw),LEVEL_MAIN[i+1]);pw[k]=(pw[k]||0)+1;got.push(k);}
  return{pw,got};
}

function weighted(r,obj){let sum=0;for(const k in obj)sum+=obj[k];let x=r()*sum;for(const k in obj){x-=obj[k];if(x<=0)return k;}return Object.keys(obj)[0];}

// ---------- level state ----------
function newLevel(n,opts={}){
  const L=LEVELS[n-1];
  const st={L,n,t:0,items:[],next:0,nid:1,done:false,broken:0,learned:false,phase:0,phaseCount:0,
    r:rng(opts.seed||n*97+13),pw:opts.pw||{},S:stats(opts.pw||{}),events:[],worry:opts.worry||WORRIES[0],
    combo:0,spawned:0,stats:{tap:0,swipe:0,hold:0,hits:0,kills:0,bounce:0,miss:0}};
  if(L.boss)spawnBoss(st);
  else{const k=st.L.maxOn+st.S.moreOn;for(let i=0;i<k;i++)spawnOne(st,i*0.12);}
  return st;
}

function hpFor(st,kind){const K=KINDS[kind];return K.hp+(K.boss||K.part?0:(st.L.hpAdd||0));}

function place(st,K,kind){
  const r=st.r,L=st.L,KR=rOf(K),pad=KR+6,top=64,bottom=H-16;
  if(K.move)return{x:pad+r()*(W-2*pad),y:st.t<0.5?top+KR+r()*(bottom-top-2*KR):H+KR};
  for(let tries=0;tries<40;tries++){
    let x,y;
    if(L.layout==='rows'){const rows=5,row=Math.floor(r()*rows);y=top+40+row*((bottom-top-80)/(rows-1));x=pad+r()*(W-2*pad);}
    else if(L.cluster&&st.items.length&&r()<0.7){const a=st.items[Math.floor(r()*st.items.length)];const an=r()*6.28,d=(a.r+KR)*(0.9+r()*0.4);x=a.x+Math.cos(an)*d;y=a.y+Math.sin(an)*d;}
    else{x=pad+r()*(W-2*pad);y=top+pad+r()*(bottom-top-2*pad);}
    x=Math.max(pad,Math.min(W-pad,x));y=Math.max(top+pad*0.6,Math.min(bottom-pad*0.6,y));
    let ok=true;const gap=L.layout==='rows'?0.85:1.05;
    for(const o of st.items){if(Math.hypot(o.x-x,o.y-y)<(o.r+KR)*gap){ok=false;break;}}
    if(ok)return{x,y};
  }
  return null;   // no free spot: try again next tick
}

function makeItem(st,kind,at,extra){
  const K=KINDS[kind],hp=hpFor(st,kind);
  const it={id:st.nid++,kind,x:at.x,y:at.y,r:rOf(K),hp,max:hp,born:st.t,hitAt:-9,vx:0,vy:0,...extra};
  if(K.move){it.vy=-(38+st.r()*22);it.vx=(st.r()-0.5)*16;it.text=ASKS[Math.floor(st.r()*ASKS.length)];}
  if(kind==='sticky')it.text=TODOS[Math.floor(st.r()*TODOS.length)];
  if(K.split)it.depth=it.depth??K.split;
  return it;
}

function spawnOne(st,delay=0){
  const kind=weighted(st.r,st.L.kinds),K=KINDS[kind];
  const at=place(st,K,kind);
  if(!at)return null;
  const it=makeItem(st,kind,at,{appearAt:st.t+delay});
  st.items.push(it);st.spawned++;st.events.push({type:'spawn',id:it.id});
  return it;
}

function spawnBoss(st){
  const L=st.L,kind=L.boss;
  const b=makeItem(st,kind,{x:W/2,y:H*0.5});
  if(L.bossHp){b.hp=b.max=L.bossHp;}
  if(kind==='report'){b.weak={x:0,y:0,a:0};moveWeak(st,b);}
  if(L.phases){b.hp=b.max=L.phases.reduce((a,p)=>a+(p.count||3),0);}
  if(kind==='suitcase'){for(let i=0;i<3;i++){const l=makeItem(st,'lock',{x:W/2-80+i*80,y:H*0.5-76},{part:true,parent:b.id});l.hp=l.max=L.lockHp||3;st.items.push(l);}}
  if(kind==='slip')b.text=st.worry;
  st.items.unshift(b);st.boss=b;
}
function moveWeak(st,b){const an=st.r()*6.28,d=b.r*(0.25+st.r()*0.45);b.weak={x:b.x+Math.cos(an)*d,y:b.y+Math.sin(an)*d*0.8,r:24,until:st.t+1.6};}

// ---------- time ----------
function tick(st,dt){
  st.t+=dt;
  const L=st.L;
  for(const it of st.items){
    if(it.vx||it.vy){it.x+=it.vx*dt;it.y+=it.vy*dt;it.x=Math.max(it.r,Math.min(W-it.r,it.x));}
  }
  // bubbles that float off the top are gone (not counted), a new one comes
  for(let i=st.items.length-1;i>=0;i--){const it=st.items[i];if(KINDS[it.kind].move&&it.y<-it.r){st.items.splice(i,1);st.events.push({type:'escape',id:it.id,x:it.x,y:0});}}
  if(st.boss&&st.boss.weak&&st.t>st.boss.weak.until)moveWeak(st,st.boss);
  if(!L.boss&&!st.done){
    const cap=L.maxOn+st.S.moreOn,interval=L.spawnMs*st.S.spawnK/1000;
    const live=st.items.length;
    if(live<cap&&st.t>=st.next&&st.broken+live<L.goal+cap){spawnOne(st);st.next=st.t+interval;}
    if(live===0&&st.t<st.next-0.25)st.next=st.t+0.25;   // never leave the field empty for long
  }
}

// ---------- hits ----------
function live(st,it){return st.t>=(it.appearAt||0);}
function hitTest(st,x,y,tol=6){
  // the thing drawn on top wins (later in the list), parts and small things before the boss
  let best=null,bp=-1;
  st.items.forEach((it,i)=>{if(!live(st,it))return;const d=Math.hypot(it.x-x,it.y-y);if(d<it.r+tol){const pri=(KINDS[it.kind].boss?0:10000)+i-(d<it.r?0:5000);if(pri>bp){bp=pri;best=it;}}});
  return best;
}
function segDist(px,py,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;let t=l?((px-ax)*dx+(py-ay)*dy)/l:0;t=Math.max(0,Math.min(1,t));return Math.hypot(px-ax-t*dx,py-ay-t*dy);}

function learn(st,what){
  const L=st.L;if(st.learned)return;
  if(L.phases)return;
  if(L.learn===what){st.learned=true;st.events.push({type:'learned'});}
}

// Three wrong gestures in a row bring the level's line back (a player who skipped it gets it again).
function nudge(st,text){st.wrong=(st.wrong||0)+1;if(st.wrong%3===0)st.events.push({type:'nudge',hint:text});}
function damage(st,it,dmg,cause,at){
  if(!KINDS[it.kind].armor)st.wrong=0;
  const K=KINDS[it.kind];
  if(K.armor&&cause!=='hold'&&cause!=='chain'){st.stats.bounce++;st.events.push({type:'bounce',id:it.id,x:at.x,y:at.y});nudge(st,'铁锅点不动：按住不放，蓄满再松手');return false;}
  if(K.boss)return bossDamage(st,it,dmg,cause,at);
  it.hp-=dmg;it.hitAt=st.t;st.stats.hits++;
  if(it.hp>0){st.events.push({type:'hit',id:it.id,dmg,cause,x:at.x,y:at.y});if(K.stack)learn(st,'stackHit');return false;}
  kill(st,it,cause,at);return true;
}

function kill(st,it,cause,at){
  const K=KINDS[it.kind];
  const i=st.items.indexOf(it);if(i<0)return;
  st.items.splice(i,1);st.broken++;st.stats.kills++;
  st.events.push({type:'kill',id:it.id,kind:it.kind,cause,x:at.x,y:at.y,item:it});
  if(cause==='tap')learn(st,'tapKill');
  if(cause==='hold')learn(st,'holdKill');
  if(K.stack)learn(st,'stackKill');
  if(K.move)learn(st,'moveKill');
  if(K.armor)learn(st,'armorKill');
  if(it.part)partBroken(st,it);
  // dust splits into two smaller ones
  if(K.split&&it.depth>0){
    learn(st,'split');
    const nr=it.r*0.72;
    for(const s of [-1,1]){const c=makeItem(st,it.kind,{x:Math.max(nr,Math.min(W-nr,it.x+s*nr*0.9)),y:it.y},{r:nr,depth:it.depth-1});c.hp=c.max=1;st.items.push(c);st.events.push({type:'spawn',id:c.id,split:true});}
    st.broken--;     // a split is not a clear; the smallest pieces count
  }
  // firecracker blows its neighbours
  if(K.chain){learn(st,'chain');for(const o of st.items.slice()){if(o!==it&&live(st,o)&&!KINDS[o.kind].boss&&Math.hypot(o.x-it.x,o.y-it.y)<K.chain+o.r)damage(st,o,2,'chain',{x:o.x,y:o.y});}}
  // powers
  if(cause!=='splash'&&cause!=='chain'){
    const S=st.S;
    if(S.splash){for(const o of st.items.slice()){if(live(st,o)&&!KINDS[o.kind].boss&&!o.part&&Math.hypot(o.x-it.x,o.y-it.y)<S.splash.r+o.r)damage(st,o,S.splash.dmg,'splash',{x:o.x,y:o.y});}}
    if(S.chain&&st.r()<S.chain){let best=null,bd=1e9;for(const o of st.items){if(!live(st,o)||KINDS[o.kind].boss||o.part||KINDS[o.kind].armor)continue;const d=Math.hypot(o.x-it.x,o.y-it.y);if(d<bd){bd=d;best=o;}}if(best&&bd<180)damage(st,best,99,'chain',{x:best.x,y:best.y});}
  }
  checkDone(st);
}

function checkDone(st){
  const L=st.L;if(st.done)return;
  if(!L.boss&&st.broken>=L.goal){st.done=true;st.events.push({type:'clear'});}
}

// ---------- bosses ----------
function phaseNeed(st){const L=st.L;return L.phases?L.phases[st.phase]:null;}
function nextPhase(st){
  const L=st.L;st.phase++;st.phaseCount=0;
  if(st.phase>=L.phases.length){finishBoss(st);return;}
  st.events.push({type:'phase',phase:st.phase,hint:L.phases[st.phase].hint});
}
function finishBoss(st){const b=st.boss;const i=st.items.indexOf(b);if(i>=0)st.items.splice(i,1);st.broken++;st.done=true;st.events.push({type:'kill',id:b.id,kind:b.kind,cause:'boss',x:b.x,y:b.y,item:b});st.events.push({type:'clear'});}
function partBroken(st,it){
  if(st.items.some(o=>o.part))return;
  st.boss.hp-=3;nextPhase(st);
}
function bossDamage(st,b,dmg,cause,at){
  const L=st.L;st.stats.hits++;b.hitAt=st.t;
  if(b.kind==='report'){
    let d=dmg;
    if(b.weak&&Math.hypot(at.x-b.weak.x,at.y-b.weak.y)<b.weak.r+8){d=Math.ceil(d*1.5);learn(st,"weakHit");st.events.push({type:'weak',x:at.x,y:at.y});moveWeak(st,b);}
    b.hp-=d;st.events.push({type:'hit',id:b.id,dmg:d,cause,x:at.x,y:at.y,boss:true});
    if(b.hp<=0)finishBoss(st);return b.hp<=0;
  }
  const need=phaseNeed(st);if(!need)return false;
  if(need.need==='locks'){st.events.push({type:'bounce',id:b.id,x:at.x,y:at.y,boss:true,why:'locks'});nudge(st,need.hint);return false;}
  const ok=(need.need===cause)||(need.need==='tap'&&cause==='tap');
  if(!ok){st.events.push({type:'bounce',id:b.id,x:at.x,y:at.y,boss:true,why:need.need});nudge(st,need.hint);return false;}
  if(need.need==='hold'&&at.c!==undefined&&at.c<0.95){nudge(st,'要蓄满：等圈转满一圈再松手');st.events.push({type:'hit',id:b.id,dmg:0,cause,x:at.x,y:at.y,boss:true,weakCharge:true});return false;}
  // taps count by damage, swipes and holds count once each
  const add=need.need==='tap'?dmg:1;
  st.phaseCount+=add;b.hp-=add;
  st.events.push({type:'hit',id:b.id,dmg:add,cause,x:at.x,y:at.y,boss:true,phase:st.phase,count:st.phaseCount,of:need.count});
  if(st.phaseCount>=need.count)nextPhase(st);
  return st.done;
}

// ---------- gestures ----------
// Each returns nothing; read st.events for what happened.
function tap(st,x,y){
  st.stats.tap++;
  const it=hitTest(st,x,y);
  if(!it){st.stats.miss++;st.events.push({type:'miss',x,y});return;}
  let dmg=st.S.tapDmg;let twice=false;
  if(st.S.double&&st.r()<st.S.double){dmg*=2;twice=true;}
  if(twice)st.events.push({type:'double',x,y});
  damage(st,it,dmg,'tap',{x,y});
}
// One piece of a stroke. path: [[x,y],...] in logical units. stroke = {seen:Set, n:0, segs:0} carried
// across the pieces of one finger stroke (the page calls this as the finger moves; the bot calls it once).
// Each thing is hit once per stroke, in the order the stroke reaches it. From the third thing on,
// every hit in that stroke counts double (连击; level 9 teaches it, it works everywhere).
function swipe(st,path,vel,stroke){
  stroke=stroke||{seen:new Set(),n:0,segs:0};
  if(!stroke.segs)st.stats.swipe++;
  stroke.segs++;
  const w=st.S.swipeW/2,hit=[];
  for(const it of st.items){
    if(!live(st,it)||stroke.seen.has(it.id))continue;
    let best=1e9,bt=0,acc=0;
    for(let i=1;i<path.length;i++){const ax=path[i-1][0],ay=path[i-1][1],bx=path[i][0],by=path[i][1];const d=segDist(it.x,it.y,ax,ay,bx,by);const L=Math.hypot(bx-ax,by-ay);if(d<best){best=d;bt=acc+L*proj(it.x,it.y,ax,ay,bx,by);}acc+=L;}
    if(best<it.r+w)hit.push([bt,it]);
  }
  hit.sort((a,b)=>a[0]-b[0]);
  for(const [,it] of hit){
    if(!st.items.includes(it))continue;
    stroke.seen.add(it.id);
    const K=KINDS[it.kind],small=!K.boss&&!it.part;
    if(small){stroke.n++;if(stroke.n===2)learn(st,'swipeMulti');if(stroke.n===3)learn(st,'swipe3');}
    const mult=small&&stroke.n>=3?2:1;
    if(small&&stroke.n>=2)st.events.push({type:'combo',n:stroke.n,x:it.x,y:it.y});
    damage(st,it,st.S.swipeDmg*mult,'swipe',{x:it.x,y:it.y,vx:vel&&vel.x,vy:vel&&vel.y});
  }
  return stroke;
}
function proj(px,py,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;let t=l?((px-ax)*dx+(py-ay)*dy)/l:0;return Math.max(0,Math.min(1,t));}
// A stroke that hit nothing at all counts as a miss (call once when the finger lifts).
function swipeEnd(st,stroke,at){if(stroke&&stroke.seen.size===0){st.stats.miss++;st.events.push({type:'miss',x:at[0],y:at[1],swipe:true});}}
// c = charge 0..1 at release (or 1 when it went off by itself).
function hold(st,x,y,c){
  st.stats.hold++;
  const R=st.S.blastR*(0.45+0.55*c),dmg=Math.max(1,Math.round(1+(st.S.blastDmg-1)*c));
  st.events.push({type:'blast',x,y,R,c});
  let any=false;
  for(const it of st.items.slice()){
    if(!live(st,it)||!st.items.includes(it))continue;
    const d=Math.hypot(it.x-x,it.y-y);
    if(d<R+it.r*(KINDS[it.kind].boss?0.6:1)){any=true;damage(st,it,dmg,'hold',{x,y,c});}
  }
  if(!any)st.stats.miss++;else learn(st,'holdHit');
}

function drain(st){const e=st.events;st.events=[];return e;}

return{W,H,G,MATS,KINDS,LEVELS,POWERS,POWER_IDS,WORRIES,ASKS,TODOS,LEVEL_MAIN,rng,stats,offer,pickFor,presetPowers,newLevel,tick,tap,swipe,swipeEnd,hold,hitTest,drain,phaseNeed};
});
