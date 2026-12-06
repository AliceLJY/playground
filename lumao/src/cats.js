// 撸猫撸了一手毛: the cats you can pick, and how each one's temper changes the numbers in core.js. No DOM; runs in Node for tests.
// The first cat's layer data ships in cat-data.js; every other cat's pictures and data.json sit in assets/cats/<id>/<pose>/ and
// are fetched when she is picked. over / content scale how fast she gets fed up and how fast she warms to you; opt overrides
// core numbers; say overrides bubbles; hint replaces the opening hint; hair: loose-hair colours when the picture under the
// finger cannot be read; ring: the fur mitten's colour.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.LumaoCats=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';
const CATS={
  xiaoju:{name:'小橘',kind:'橘猫',note:'很乖，怎么撸都行',hair:['#df8b3f','#f4e2c6'],ring:'226,140,60'},
  sanhua:{name:'三花',kind:'三花猫',note:'脾气大，会哈人',over:1.6,content:0.85,opt:{warnOn:0.55,warnMin:1.1,lookOn:0.35},say:{warn:'哈——！',look:'嗯？'},
    hint:'三花脾气大，顺着毛轻轻撸',hair:['#8a6a4a','#f4efe6','#d98a45'],ring:'150,115,85'},
  nainiu:{name:'奶牛',kind:'奶牛猫',note:'神经质，说翻脸就翻脸',over:1.3,content:1.25,opt:{warnMin:0.9,lookOn:0.35},say:{look:'喵嗷？'},
    hair:['#2b2b2e','#f6f3ec'],ring:'90,90,95'},
  heimao:{name:'黑猫',kind:'黑猫',note:'高冷，慢热',over:0.9,content:0.6,say:{look:'……？'},hair:['#2a2a2e','#55555c'],ring:'45,45,50'},
  lihua:{name:'狸花',kind:'狸花猫',note:'警觉，逆毛一碰就回头',over:1.2,opt:{lookOn:0.28,annoyGain:0.9,overAgainst:0.32},
    hair:['#8b7355','#3a3128','#cdbb9c'],ring:'125,100,72'},
  lanmao:{name:'英短蓝猫',kind:'英短蓝猫',note:'憨憨的，怎么撸都不烦',over:0.6,content:1.1,say:{look:'嗯？'},hair:['#8d949f','#b9bfc8'],ring:'125,132,145'},
  jinjianceng:{name:'金渐层',kind:'英短金渐层',note:'乖但胆小，慢慢来',over:0.8,content:0.8,opt:{lookOn:0.4},hair:['#c9a36a','#efe2c4','#5a4a38'],ring:'190,150,95'},
  meiduan:{name:'美短',kind:'美短银虎斑',note:'精力旺，撸嗨了也容易上头',over:1.15,content:1.3,hair:['#b9bcc0','#2e2e31','#e6e6e4'],ring:'135,138,142'},
  budou:{name:'布偶',kind:'布偶猫',note:'黏人，秒打呼噜，掉毛大户',over:0.5,content:1.6,opt:{pick:0.6,hairsPerUnit:1},
    hint:'布偶掉毛多，撸两下就一手',hair:['#f3ecdf','#cbb9a2','#6b5546'],ring:'190,170,150'},
};
// three poses: standing side-on, on her back (belly up, a trap: she purrs first, then it shuts), asleep on her side
const POSE_OPT={stand:{},belly:{overMul:3},sleep:{asleep:true}};
function sessionOpt(cat,pose){const ct=CATS[cat],po=POSE_OPT[pose];return Object.assign({},po,ct.opt,{overMul:(po.overMul||1)*(ct.over||1),contentMul:ct.content||1});}
return{CATS,POSE_OPT,sessionOpt};
});
