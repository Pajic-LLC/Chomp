// One modifier gesture for the currently selected tool's primary dimension.
import {retouchTools} from './studio-retouch.js';
const diameter=id=>({id,label:'Brush diameter'});
const fixed={brush:diameter('size'),mask:diameter('mask-size'),heal:diameter('heal-size'),clone:diameter('clone-size'),eraser:diameter('eraser-size'),curve:{id:'curve-width',label:'Line width',fine:true},shape:{id:'shape-stroke-width',label:'Outline width',fine:true}};
export function toolWheelSize(tool,{selectionKind,shapeKind,arrow}={}){
 if(tool==='select')return selectionKind==='quick'?diameter('quick-size'):null;
 if(retouchTools.includes(tool))return diameter('retouch-size');
 if(tool==='shape'&&(shapeKind==='line'||shapeKind==='arrow'&&arrow==='open'))return {...fixed.shape,label:'Line width',minimum:1,fallback:3};
 return Object.hasOwn(fixed,tool)?fixed[tool]:null;
}
export function wheelIntent({mac,metaKey=false,ctrlKey=false,altKey=false,shiftKey=false,liquify=false,target=null}){
 if(altKey&&!metaKey&&!ctrlKey||mac&&ctrlKey&&!metaKey&&!altKey)return 'zoom';
 const sizeModifier=mac?metaKey&&!ctrlKey:ctrlKey&&!metaKey;
 if(sizeModifier&&!altKey&&!shiftKey){
  if(liquify)return 'liquify';
  if(target)return 'size';
  if(!mac)return 'zoom';
 }
 return null;
}
export function wheelDelta(deltaY,deltaMode=0){return deltaY*(deltaMode===1?16:deltaMode===2?100:1);}
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
export function nextToolSize(value,min,max,delta,{fine=false,fallback}={}){
 if(!Number.isFinite(delta)||delta===0)return value;
 const current=clamp(Number.isFinite(value)?value:min,min,max);
 const base=fallback!==undefined&&value<min?fallback:current;
 const step=fine&&base<=5?.1:1;
 const round=v=>Math.round(v/step)*step;
 let next=clamp(round(base*Math.exp(-clamp(delta,-240,240)*.006)),min,max);
 if(Math.abs(next-base)<1e-8)next=clamp(round(base-Math.sign(delta)*step),min,max);
 return Number(next.toFixed(4));
}
