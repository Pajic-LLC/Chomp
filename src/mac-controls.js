// Keep real HTML controls and their native keyboard, pointer and accessibility
// semantics. Only the macOS presentation is customized; no parallel state.
export function sliderFraction(value,min=0,max=100){
 const lo=Number(min),hi=Number(max),n=Number(value);
 return [lo,hi,n].every(Number.isFinite)&&hi>lo?Math.max(0,Math.min(1,(n-lo)/(hi-lo))):0;
}
export function sliderFill(value,min,max){
 const p=sliderFraction(value,min,max);
 return 'calc('+(p*100)+'% + '+(5-10*p)+'px)';
}
export function installMacControls(root=document.documentElement){
 if(root.dataset.platform!=='darwin'||root.dataset.product!=='editor')return;
 const seen=new WeakSet(),proto=HTMLInputElement.prototype;
 function refresh(input){const fill=sliderFill(input.valueAsNumber,input.min===''?0:input.min,input.max===''?100:input.max);if(input.style.getPropertyValue('--mac-slider-fill')!==fill){input.style.setProperty('--mac-slider-fill',fill);input.dispatchEvent(new Event('chomp-slider-value',{bubbles:true}));}}
 function attach(input){
  if(seen.has(input))return;seen.add(input);
  // Native inputs can be updated by document switches, undo, presets and reset
  // without dispatching input. Observe these writes on the individual element,
  // never globally patch HTMLInputElement or dispatch synthetic edits.
  for(const key of ['value','valueAsNumber']){
   const d=Object.getOwnPropertyDescriptor(proto,key);
   if(!d?.get||!d?.set||Object.hasOwn(input,key))continue;
   Object.defineProperty(input,key,{configurable:true,enumerable:d.enumerable,get(){return d.get.call(this);},set(v){d.set.call(this,v);refresh(this);}});
  }
  for(const key of ['stepUp','stepDown']){const fn=proto[key];if(typeof fn==='function'&&!Object.hasOwn(input,key))Object.defineProperty(input,key,{configurable:true,writable:true,value:function(...args){const result=fn.apply(this,args);refresh(this);return result;}});}
  refresh(input);
 }
 function scan(node){if(node.nodeType!==1)return;if(node.matches('input[type=range]'))attach(node);node.querySelectorAll('input[type=range]').forEach(attach);}
 scan(root);
 root.addEventListener('input',e=>{if(e.target.matches?.('input[type=range]')){attach(e.target);refresh(e.target);}},true);
 root.addEventListener('change',e=>{if(e.target.matches?.('input[type=range]')){attach(e.target);refresh(e.target);}},true);
 root.addEventListener('reset',e=>queueMicrotask(()=>e.target.querySelectorAll('input[type=range]').forEach(refresh)),true);
 new MutationObserver(records=>{for(const r of records){if(r.type==='childList')r.addedNodes.forEach(scan);else if(r.target.matches('input[type=range]')){attach(r.target);refresh(r.target);}}}).observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['min','max','value','type']});
}
