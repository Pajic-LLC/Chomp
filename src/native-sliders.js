// Native AppKit controls are positioned over fully visible DOM range inputs.
// The DOM remains the source of truth, including keyboard and undo semantics.
export function installNativeSliders(api,root=document.documentElement){
 if(!api?.setNativeSliders||root.dataset.platform!=='darwin')return;
 const byId=new Map(),ids=new WeakMap(),acknowledged=new Set();let serial=0,frame=0,busy=false,again=false,last='',tracking=null,original='',epoch=0;
 const enabled=()=>root.dataset.glass==='native'&&document.hasFocus()&&!matchMedia('(prefers-reduced-transparency: reduce)').matches&&!matchMedia('(forced-colors: active)').matches;
 function clear(){for(const input of acknowledged)input.removeAttribute('data-native-slider');acknowledged.clear();last='';}
 function schedule(){if(busy){again=true;return;}if(!frame)frame=requestAnimationFrame(sync);}
 function identify(input){let id=ids.get(input);if(!id){id='slider-'+(++serial);ids.set(input,id);}byId.set(id,input);return id;}
 function descriptor(input){
  // Editor range controls must not use AppKit’s nested mouse tracking loop.
  // Chromium delivers input continuously while native glass panels remain active.
  if(input.closest('.studio-workspace,.studio-canvas-edit-panel,.studio-adjustment-dialog,.studio-gradient-dialog,.studio-export-dialog'))return null;
  if(input.closest('[hidden],[inert]')||!input.getClientRects().length)return null;
  const r=input.getBoundingClientRect(),style=getComputedStyle(input);
  if(r.width<32||r.height<16||r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight||style.visibility!=='visible')return null;
  // Reject partially clipped controls and controls obscured by dialogs,
  // popovers or other floating panels. Chromium handles those instead.
  const hit=(x,y)=>document.elementFromPoint(x,y)===input;
  if(!hit(r.left+2,r.top+r.height/2)||!hit(r.right-2,r.top+r.height/2)||!hit(r.left+r.width/2,r.top+2)||!hit(r.left+r.width/2,r.bottom-2))return null;
  const min=input.min===''?0:Number(input.min),max=input.max===''?100:Number(input.max),value=input.valueAsNumber;
  if(![min,max,value].every(Number.isFinite)||max<=min)return null;
  return {id:identify(input),x:r.x,y:r.y,width:r.width,height:r.height,min,max,value,disabled:input.disabled};
 }
 async function sync(){
  frame=0;if(busy){again=true;return;}if(tracking)return;busy=true;const currentEpoch=epoch;
  try{
   if(!enabled()){if(last||acknowledged.size)await api.setNativeSliders(null);clear();return;}
   for(const [id,input] of byId)if(!input.isConnected)byId.delete(id);
   const items=[];for(const input of root.querySelectorAll('input[type=range]')){const d=descriptor(input);if(d)items.push(d);if(items.length===96)break;}
   const payload={sliders:items,dark:root.dataset.theme==='dark',systemNative:root.dataset.glassMode==='system'},key=JSON.stringify(payload);
   if(key===last)return;
   const ok=await api.setNativeSliders(payload);
   if(!ok||currentEpoch!==epoch||!enabled()){clear();if(ok)await api.setNativeSliders(null);return;}
   const next=new Set(items.map(d=>byId.get(d.id)).filter(Boolean));for(const input of acknowledged)if(!next.has(input))input.removeAttribute('data-native-slider');acknowledged.clear();
   for(const input of next){input.setAttribute('data-native-slider','true');acknowledged.add(input);}last=key;
  }catch{clear();try{await api.setNativeSliders(null);}catch{}}finally{busy=false;if(again){again=false;schedule();}}
 }
 api.onNativeSliderAction?.(({id,value,phase})=>{
  const input=byId.get(id);if(!input?.isConnected||input.disabled||!Number.isFinite(value))return;
  if(phase==='begin'){tracking=id;original=input.value;input.focus({preventScroll:true});return;}
  if(tracking!==id)return;
  const before=input.value;input.valueAsNumber=value;
  if(before!==input.value)input.dispatchEvent(new Event('input',{bubbles:true}));
  if(phase==='end'){tracking=null;if(input.value!==original)input.dispatchEvent(new Event('change',{bubbles:true}));last='';schedule();}
 });
 const reset=()=>{epoch++;tracking=null;clear();schedule();};api.onNativeSlidersReset?.(reset);
 root.addEventListener('chomp-slider-value',schedule,true);
 root.addEventListener('input',schedule,true);root.addEventListener('change',schedule,true);
 window.addEventListener('scroll',schedule,true);window.addEventListener('resize',schedule);window.addEventListener('focus',reset);window.addEventListener('blur',reset);
 const observer=new ResizeObserver(schedule);observer.observe(root);
 new MutationObserver(schedule).observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden','open','disabled','inert','data-theme','data-glass','data-glass-mode','style','min','max','type']});
 for(const q of ['(prefers-reduced-transparency: reduce)','(forced-colors: active)'])matchMedia(q).addEventListener('change',reset);
 schedule();
}
