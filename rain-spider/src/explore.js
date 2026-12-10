// Rain Spider, walking the block between the fights: which places connect, what is locked, what lies where,
// what picking it up changes, and when a fight starts. No DOM and no drawing; runs in Node for tests.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SpiderExplore=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';

const NODES={
  arcade:{name:'骑楼廊下'},
  corner:{name:'街口'},
  alley:{name:'横巷'},
  yard:{name:'天井'},
  stairs:{name:'楼梯口'},
  balcony:{name:'二楼阳台'}
};
// every exit has a way back; the stairs gate opens once the spider has been driven off the street
const EXITS={
  arcade:[{to:'corner'},{to:'alley'},{to:'stairs'}],
  corner:[{to:'arcade'}],
  alley:[{to:'arcade'},{to:'yard'}],
  yard:[{to:'alley'}],
  stairs:[{to:'arcade'},{to:'balcony',lock:'gateOpen'}],
  balcony:[{to:'stairs'}]
};
const ITEMS={
  bag:{node:'alley',name:'一袋拖鞋',note:'鞋摊收摊落下的一袋拖鞋，够扔一阵了。'},
  torch:{node:'yard',name:'手电筒',note:'窗台上的旧手电还能亮。街口的雾里，它躲不住了。'},
  tincture:{node:'stairs',name:'红药水',note:'一瓶红药水，能多扛一下。'}
};
const CLUES={
  drag:{node:'arcade',text:'地上一道湿漉漉的拖痕，一直拖向街口。'},
  fog:{node:'corner',text:'雾里有东西在动。腿很长，很多条。'},
  web:{node:'alley',text:'晾衣竿上挂着一缕蛛丝，粗得像钓鱼线。'},
  tank:{node:'yard',text:'水箱盖被掀开一条缝，里面的水少了一大截。'},
  gate:{node:'stairs',text:'铁闸锁着。外面那东西不赶跑，楼上的邻居不敢开门。'}
};
const MAX_LIVES=4;

function create(opts){
  const o=opts||{};
  return {node:'arcade',prev:null,visited:['arcade'],items:{},clues:{},flags:{scared:false,act1Won:false,act2Won:false,gateOpen:false},
    lives:o.lives==null?3:o.lives,moves:0,events:[]};
}

function exits(s,node){return EXITS[node||s.node].map(e=>({to:e.to,locked:!!(e.lock&&!s.flags[e.lock])}));}

function go(s,to){
  const e=EXITS[s.node].find(x=>x.to===to);
  if(!e)return false;
  if(e.lock&&!s.flags[e.lock]){s.events.push({type:'locked',to,text:CLUES.gate.text});return false;}
  s.prev=s.node;s.node=to;s.moves++;if(!s.visited.includes(to))s.visited.push(to);
  s.events.push({type:'arrive',node:to});
  if(to==='corner'&&!s.flags.act1Won){
    if(s.items.bag)s.events.push({type:'duel',act:1});
    else{s.flags.scared=true;s.events.push({type:'scare',text:'它在那儿！可你手上什么都没有。先去找点能扔的。'});}
  }
  if(to==='balcony'&&s.flags.act1Won&&!s.flags.act2Won)s.events.push({type:'duel',act:2});
  return true;
}

function itemsHere(s){return Object.keys(ITEMS).filter(k=>ITEMS[k].node===s.node&&!s.items[k]);}
function cluesHere(s){return Object.keys(CLUES).filter(k=>CLUES[k].node===s.node);}

function pickup(s,id){
  const it=ITEMS[id];
  if(!it||it.node!==s.node||s.items[id])return false;
  s.items[id]=true;
  if(id==='tincture')s.lives=Math.min(MAX_LIVES,s.lives+1);
  s.events.push({type:'pickup',id,name:it.name,text:it.note});
  return true;
}

function readClue(s,id){
  const c=CLUES[id];if(!c||c.node!==s.node)return false;
  s.clues[id]=true;s.events.push({type:'clue',id,text:c.text});return true;
}

function winDuel(s,act,lives){
  s.lives=lives;
  if(act===1){s.flags.act1Won=true;s.flags.gateOpen=true;s.events.push({type:'gateOpen',text:'它没走，翻上了对面的骑楼。楼上的邻居把铁闸拉开了：上二楼阳台！'});}
  else{s.flags.act2Won=true;s.events.push({type:'finished'});}
}
function loseDuel(s){s.lives=0;s.events.push({type:'gameover'});}

// where the player should be heading now, and the first step there over open exits
function goal(s){
  if(!s.flags.act1Won)return s.items.bag?'corner':(s.flags.scared?'alley':'corner');
  if(!s.flags.act2Won)return 'balcony';
  return null;
}
function nextHop(s){
  const target=goal(s);if(!target||target===s.node)return null;
  const prev={[s.node]:null},q=[s.node];
  while(q.length){const n=q.shift();for(const e of EXITS[n]){if(e.lock&&!s.flags[e.lock])continue;if(!(e.to in prev)){prev[e.to]=n;q.push(e.to);}}}
  if(!(target in prev))return null;
  let n=target;while(prev[n]!==s.node)n=prev[n];
  return n;
}
function objective(s){
  if(s.flags.act2Won)return '这条街安全了';
  if(s.flags.act1Won)return '上二楼阳台';
  if(s.items.bag)return '带着拖鞋去街口';
  return s.flags.scared?'去横巷鞋摊找拖鞋':'四处看看，雾里有东西';
}
// a standing instruction for wherever the player is, once they know what they need; stays on screen until done
const GUIDE={
  needBag:{corner:'手里没东西可扔。回骑楼廊下，再往里走到横巷，鞋摊那儿有拖鞋。',arcade:'横巷在廊子里头，往前走，鞋摊在那儿。',alley:'鞋摊就在这儿，找找那袋拖鞋。',yard:'鞋摊在横巷，退回去就是。',stairs:'鞋摊在横巷：回骑楼廊下，往里走。'},
  haveBag:{arcade:'拖鞋到手了。街口在左手边，出了廊子就是。',alley:'拖鞋到手了，回骑楼廊下，去街口。',yard:'拖鞋到手了，回横巷，再去街口。',stairs:'拖鞋到手了，回骑楼廊下，去街口。'},
  upstairs:{corner:'回骑楼廊下，去楼梯口，上二楼阳台。',arcade:'去楼梯口，上二楼阳台。',alley:'回骑楼廊下，去楼梯口。',yard:'回横巷，再到骑楼廊下去楼梯口。',stairs:'铁闸开了，往上走，上二楼阳台。'}
};
function guide(s){
  if(s.flags.act2Won)return null;
  if(s.flags.act1Won)return GUIDE.upstairs[s.node]||null;
  if(s.items.bag)return GUIDE.haveBag[s.node]||null;
  return s.flags.scared?GUIDE.needBag[s.node]||null:null;
}

function drainEvents(s){const e=s.events;s.events=[];return e;}
function snapshot(s){return {node:s.node,lives:s.lives,items:Object.keys(s.items).sort(),flags:Object.assign({},s.flags),visited:s.visited.slice(),moves:s.moves};}

return {NODES,EXITS,ITEMS,CLUES,MAX_LIVES,create,exits,go,itemsHere,cluesHere,pickup,readClue,winDuel,loseDuel,goal,nextHop,objective,guide,drainEvents,snapshot};
});
