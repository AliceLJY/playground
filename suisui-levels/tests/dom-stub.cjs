// A tiny fake browser for running the single-file page in Node: canvases draw nothing, events are stored
// so a test can fire them, requestAnimationFrame is stepped by hand. Not a renderer: it catches script errors
// and checks the real input path (pointer events -> gestures -> rules -> UI text).
'use strict';
const vm=require('vm');
function ctx2d(){const noop=()=>{};const grad={addColorStop:noop};
  return new Proxy({},{get(t,k){if(k in t)return t[k];if(k==='measureText')return(s)=>({width:String(s).length*12});
    if(k==='createLinearGradient'||k==='createRadialGradient')return()=>grad;if(k==='getImageData')return(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)});
    if(k==='createPattern')return()=>({setTransform(){}});return noop;},set(t,k,v){t[k]=v;return true;}});}
function el(tag='div'){
  const L={};const e={tagName:tag,style:{},dataset:{},children:[],_html:'',textContent:'',className:'',id:'',value:'',type:'',
    classList:{s:new Set(),add(...c){c.forEach(x=>this.s.add(x));},remove(...c){c.forEach(x=>this.s.delete(x));},toggle(c,f){(f===undefined?!this.s.has(c):f)?this.s.add(c):this.s.delete(c);},contains(c){return this.s.has(c);}},
    addEventListener(t,f){(L[t]=L[t]||[]).push(f);},fire(t,ev){(L[t]||[]).forEach(f=>f(ev));},L,
    appendChild(c){this.children.push(c);return c;},setAttribute(){},getContext:()=>ctx2d(),setPointerCapture(){},
    getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),querySelector:()=>null,querySelectorAll:()=>[],closest:()=>null,offsetWidth:1,width:0,height:0};
  Object.defineProperty(e,'innerHTML',{get(){return this._html;},set(v){this._html=v;}});
  return e;}
function makeWindow({w=390,h=664,search='',dpr=3}={}){
  const ids={};const doc={body:el('body'),documentElement:el('html'),createElement:(t)=>el(t),createElementNS:()=>el('svg'),getElementById:(i)=>ids[i]||(ids[i]=Object.assign(el(),{id:i})),addEventListener(){}};
  let rafs=[],t=0;const store={};
  const win={document:doc,innerWidth:w,innerHeight:h,devicePixelRatio:dpr,scrollX:0,scrollY:0,
    location:{search,hash:''},URLSearchParams,performance:{now:()=>t},matchMedia:()=>({matches:false}),
    requestAnimationFrame:(f)=>{rafs.push(f);return rafs.length;},addEventListener(){},
    localStorage:{getItem:(k)=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v);}},navigator:{vibrate(){}},
    setTimeout:(f,ms)=>{return 0;},clearTimeout(){},console,Math,JSON,Promise,Set,Map,Array,Object,String,Number,Float32Array,Uint8ClampedArray,Error,Proxy,DOMMatrix:class{constructor(a){this.a=a;}},Image:class{}};
  win.window=win;win.self=win;win.globalThis=win;
  win.step=(ms)=>{t+=ms;const r=rafs;rafs=[];r.forEach(f=>f(t));};
  win.now=()=>t;win.ids=ids;
  return win;}
function load(html,opts){
  const win=makeWindow(opts);if(opts&&opts.pre)opts.pre(win);const ctx=vm.createContext(win);
  const scripts=[...html.matchAll(/<script( type="module")?>([\s\S]*?)<\/script>/g)];
  for(const s of scripts)vm.runInContext(s[2],ctx,{filename:s[1]?'page-module.js':'page-core.js'});
  return win;}
module.exports={load};
