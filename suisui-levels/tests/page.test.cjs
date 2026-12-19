// The real page script in a stub browser (tests/dom-stub.cjs): real pointer events go through the page's own
// gesture code into the rules, through all 12 levels, the power card and the final card. No pixels are checked
// here: that is tools/browser-check.cjs in a real browser.
'use strict';
const test=require('node:test'),assert=require('node:assert');
const {load}=require('./dom-stub.cjs'),{html}=require('../tools/build-single.cjs'),A=require('../tools/autoplay.cjs'),C=require('../src/core.js');

function page(opts){const w=load(html,opts);const P=w.__PLAYTEST__;const f=w.ids.field;let pid=1;
  const vw=390,vh=664,TOP=104,BOTTOM=64,S=Math.min(vw/360,(vh-TOP-BOTTOM)/540),OX=(vw-360*S)/2,OY=TOP+(vh-TOP-BOTTOM-540*S)/2;
  const sc=(x,y)=>[OX+x*S,OY+y*S],frames=(ms)=>{for(let t=0;t<ms;t+=16)w.step(16);};
  const ev=(t,x,y)=>f.fire(t,{pointerId:pid,clientX:x,clientY:y});
  return{w,P,sc,frames,tap(x,y){ev('pointerdown',x,y);frames(48);ev('pointerup',x,y);pid++;},
    swipe(a,b){ev('pointerdown',...a);for(let k=1;k<=8;k++){frames(16);ev('pointermove',a[0]+(b[0]-a[0])*k/8,a[1]+(b[1]-a[1])*k/8);}ev('pointerup',...b);pid++;},
    hold(x,y,ms){ev('pointerdown',x,y);frames(ms);ev('pointerup',x,y);pid++;}};}

test('opens on the start card, with the worry box and both ways in', () => {
  const {w,frames}=page();frames(32);
  assert.match(w.ids.sheet.className,/start/);
  const h=w.ids.card.innerHTML;assert.match(h,/id="worry"/);assert.match(h,/data-act="go1"/);assert.match(h,/data-act="levels"/);
});

test('every level opens with its own line in the hint bar', () => {
  for(const L of C.LEVELS){const {P,frames}=page({search:`?level=${L.id}`});frames(64);
    // no worry is written here, so the finale's line names the stand-in slip instead of 「你写下的」
    const want=L.hint.replace('这是你写下的烦心事',`没写烦心事，就砸「${C.WORRIES[0]}」`);
    const s=P.snapshot();assert.strictEqual(s.level,L.id);assert.strictEqual(s.hint,want);assert.ok(s.hintShown,`level ${L.id}: hint hidden at start`);}
});

test('a tap that breaks something leaves feedback you can see with the sound off (words, shake)', () => {
  const {P,sc,tap,frames}=page({search:'?level=1'});frames(500);
  const it=P.state().items[0];const[x,y]=sc(it.x,it.y);tap(x,y);
  const s=P.snapshot();assert.ok(s.floats>0,'no floating words');assert.ok(s.shake>0,'no screen shake');
});

test('real pointer events clear all 12 levels, the power card and the final card', () => {
  const {w,P,sc,frames,tap,swipe,hold}=page();
  let a0=5;const r=()=>{a0=(a0*16807)%2147483647;return a0/2147483647;};
  P.start(1);frames(32);
  for(let lv=1;lv<=12;lv++){
    let guard=0;
    while(!P.snapshot().done&&guard++<3000){
      const st=P.state(),a=A.plan(st,A.BOTS.precise,r);frames(200);if(!a)continue;
      if(a.type==='tap')tap(...sc(a.x,a.y));
      else if(a.type==='swipe')swipe(sc(...a.path[0]),sc(...a.path[1]));
      else hold(...sc(a.x,a.y),st.S.chargeMs+340);
    }
    assert.ok(P.snapshot().done,`level ${lv} not cleared through the page`);
    frames(1200);
    if(lv<12){assert.match(P.snapshot().sheet,/clear/,`level ${lv}: no power card`);
      const m=w.ids.card.innerHTML.match(/data-pw="(\w+)"/g);assert.strictEqual(m.length,3,'power card does not offer three');
      w.ids.card.fire('click',{target:{closest:()=>({dataset:{pw:m[0].slice(9,-1)}})}});frames(160);
      assert.strictEqual(P.snapshot().level,lv,`level ${lv}: the picked power should light up for a moment before the next level`);
      frames(400);assert.strictEqual(P.snapshot().level,lv+1);}
    else{assert.match(P.snapshot().sheet,/finale/);assert.match(w.ids.card.innerHTML,/碎碎平安/);}
  }
});
