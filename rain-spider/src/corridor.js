// Rain Spider, the arcade that will not end: you walk the same stretch of covered walkway again and again.
// Each stretch either looks exactly as it should, or one thing is off. Something off: turn back. Nothing off: walk on.
// Six right calls in a row and you come out on the street corner; one wrong call and you are back at the start.
// No DOM and no drawing; runs in Node for tests.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SpiderCorridor=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';

const NEED=6;           // right calls in a row to get out
const MAX_LIVES=4;
// tier is about where you see it from, on a phone held upright (about a third of the still on screen):
// tiers 1 and 2 are on screen from where you stand on each stretch, without turning, tier 1 big and bright;
// tier 3 is off to one side, so you only find it if you look round. The first three calls only get tiers 1 and 2.
// at = where it is on the wide still [u, v] (fractions of width and height), so a check can turn to face it.
// kind 'image': a patch cut from an edited copy of the still; 'code': drawn over the still.
const ANOMALIES=[
  {id:'redtube',    tier:1,kind:'code', at:[0.5,0.19], name:'天花板上的灯管是红的'},
  {id:'tactile',    tier:1,kind:'code', at:[0.43,0.73],name:'地上那条黄色盲道变成了红色'},
  {id:'eggsac',     tier:1,kind:'image',at:[0.38,0.7], name:'柱脚下多了一团白色的蛛卵'},
  {id:'darkend',    tier:2,kind:'code', at:[0.5,0.53], name:'走廊尽头的灯全灭了'},
  {id:'hang',       tier:2,kind:'code', at:[0.5,0.44], name:'走廊尽头倒挂着一只'},
  {id:'slipper',    tier:2,kind:'code', at:[0.62,0.86],name:'地上多了一只拖鞋'},
  {id:'rainup',     tier:2,kind:'code', at:[0.5,0.4],  name:'雨是往天上下的'},
  {id:'mirror',     tier:2,kind:'code', at:[0.5,0.5],  name:'整段廊下左右反了：街跑到了右边'},
  {id:'shutter',    tier:3,kind:'image',at:[0.785,0.69],name:'右边那扇卷闸门被拉起了一半'},
  {id:'meterbox',   tier:3,kind:'image',at:[0.84,0.33],name:'右边柱子上的电表箱敞着门，里面塞满了蛛丝'},
  {id:'redpaper',   tier:3,kind:'image',at:[0.9,0.58], name:'最右边的柱子上贴了一张红纸'},
  {id:'eyes',       tier:3,kind:'code', at:[0.78,0.855],name:'右边卷闸门底下的缝里，有八只眼睛在反光'},
  {id:'lampblue',   tier:3,kind:'code', at:[0.16,0.15],name:'左边街上那盏路灯变成了冷蓝色'},
  {id:'smallspider',tier:3,kind:'image',at:[0.26,0.49],name:'左边柱子上趴着一只手掌大的白额高脚蛛'},
  {id:'silk',       tier:3,kind:'code', at:[0.32,0.3], name:'左边两根柱子之间拉着几根蛛丝'}
];
const BY_ID=Object.fromEntries(ANOMALIES.map(a=>[a.id,a]));
const P_ANOMALY=0.5, MAX_NORMAL_RUN=2, MAX_ODD_RUN=3;

function rng(seed){let s=(seed>>>0)||1;return function(){s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}

// highest tier allowed at a given count: the first calls get the plain ones
function tierCap(count){return count<=1?1:count<=3?2:3;}
// off to one side: not on a phone screen from where you stand
function aside(id){const a=BY_ID[id];return a&&Math.abs(a.at[0]-0.5)>0.14;}

function create(seed,opts){
  const o=opts||{};
  const pool=(o.pool||ANOMALIES.map(a=>a.id)).filter(id=>BY_ID[id]);
  const s={seed:seed==null?1:seed,rand:rng(seed==null?1:seed),pool,need:o.need||NEED,
    count:0,seg:{anomaly:null,start:true,first:true},normalRun:1,oddRun:0,
    shown:[],run:[],mistakes:0,decisions:0,done:false,clean:false,lives:o.lives==null?3:o.lives,events:[]};
  return s;
}

function pick(s){
  const cap=tierCap(s.count);
  let cands=s.pool.filter(id=>BY_ID[id].tier<=cap&&!s.run.includes(id));
  if(!cands.length)cands=s.pool.filter(id=>!s.run.includes(id));
  if(!cands.length)cands=s.pool.slice();
  const fresh=cands.filter(id=>!s.shown.includes(id));
  const from=fresh.length?fresh:cands;
  return from[Math.floor(s.rand()*from.length)];
}

function nextSeg(s){
  if(s.count===0){s.seg={anomaly:null,start:true};s.normalRun=1;s.oddRun=0;s.run=[];return;}
  let odd=s.rand()<P_ANOMALY;
  if(s.normalRun>=MAX_NORMAL_RUN)odd=true;
  if(s.oddRun>=MAX_ODD_RUN)odd=false;
  if(odd&&s.pool.length){const id=pick(s);s.seg={anomaly:id,start:false};s.run.push(id);if(!s.shown.includes(id))s.shown.push(id);s.oddRun++;s.normalRun=0;}
  else{s.seg={anomaly:null,start:false};s.normalRun++;s.oddRun=0;}
}

// dir: 'forward' (nothing is off) or 'back' (something is off)
function decide(s,dir){
  if(s.done||(dir!=='forward'&&dir!=='back'))return null;
  const a=s.seg.anomaly,right=a?dir==='back':dir==='forward';
  s.decisions++;
  let ev;
  if(right){s.count++;ev={type:'right',dir,anomaly:a,count:s.count};}
  else{s.mistakes++;s.count=0;ev={type:'wrong',dir,anomaly:a,count:0,text:wrongText(a)};}
  s.events.push(ev);
  if(s.count>=s.need){
    s.done=true;s.clean=s.mistakes===0;
    if(s.clean)s.lives=Math.min(MAX_LIVES,s.lives+1);
    s.events.push({type:'exit',clean:s.clean,lives:s.lives});
    return ev;
  }
  nextSeg(s);
  return ev;
}

// a wrong call costs no life, only the count: said every time, since that is when you wonder
const RESET='看走眼不扣命，只是从头再数。';
function wrongText(a){
  if(!a)return '刚才那段什么都没变，不用回头。'+RESET;
  return '看走眼了：刚才那段，'+BY_ID[a].name+(aside(a)?'（在'+(BY_ID[a].at[0]<0.5?'左':'右')+'边，手机上要转过头才看得到）':'')+'。'+RESET;
}
// about the stretch just walked, not the one now in front of you (the count is the big word and the row of lamps)
function rightText(s){return s.count>=s.need?'':'刚才那段没看走眼。';}
function objective(s){return '哪里不对就回头，没有就往前 · 连对 '+s.need+' 段到街口';}

function drainEvents(s){const e=s.events;s.events=[];return e;}
function snapshot(s){return {count:s.count,need:s.need,anomaly:s.seg.anomaly,start:!!s.seg.start,mistakes:s.mistakes,decisions:s.decisions,done:s.done,clean:s.clean,lives:s.lives};}

return {NEED,MAX_LIVES,ANOMALIES,BY_ID,P_ANOMALY,MAX_NORMAL_RUN,MAX_ODD_RUN,tierCap,aside,create,decide,wrongText,rightText,objective,drainEvents,snapshot,rng};
});
