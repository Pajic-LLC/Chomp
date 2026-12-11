// Canvas gestures are owned by their initiating pointer, not its final DOM target.
// A capture change is not a cancellation: Chromium/native overlays can retarget
// the release. Only an explicit pointercancel or window blur rolls back the edit.
export function bindCanvasGestureRelease({canvas,host,isActive,finish,cancel}){
 let current=null;
 const active=()=>current&&isActive(current.id);
 const clear=()=>{const old=current;current=null;return old;};
 const sample=e=>({clientX:e.clientX,clientY:e.clientY,shiftKey:!!e.shiftKey,altKey:!!e.altKey,ctrlKey:!!e.ctrlKey,metaKey:!!e.metaKey,button:e.button,buttons:e.buttons,pointerType:e.pointerType||'mouse',pointerId:current.id});
 const release=e=>{if(!active()){clear();return;}const id=current.id;clear();finish(e.pointerId===id?e:{clientX:e.clientX,clientY:e.clientY,shiftKey:!!e.shiftKey,altKey:!!e.altKey,ctrlKey:!!e.ctrlKey,metaKey:!!e.metaKey,button:e.button,buttons:e.buttons,pointerType:'mouse',pointerId:id});};
 canvas.addEventListener('pointerdown',e=>{if(isActive(e.pointerId)){current={id:e.pointerId,type:e.pointerType,button:e.button,mask:e.button===2?2:e.button===1?4:1,lost:false};current.last=sample(e);}});
 host.addEventListener('pointerup',e=>{if(active()&&e.pointerId===current.id)release(e);},true);
 host.addEventListener('pointercancel',e=>{if(active()&&e.pointerId===current.id){clear();cancel(e);}},true);
 canvas.addEventListener('lostpointercapture',e=>{if(active()&&e.pointerId===current.id)current.lost=true;});
 host.addEventListener('mouseup',e=>{if(active()&&current.type==='mouse'&&e.button===current.button)release(e);},true);
 host.addEventListener('pointermove',e=>{
   if(!active()||e.pointerId!==current.id)return;
   if(current.lost&&current.type==='mouse'&&!(e.buttons&current.mask)){release({...current.last,buttons:0});return;}
   current.last=sample(e);
 },true);
 host.addEventListener('blur',()=>{if(active()){const {id}=clear();cancel({pointerId:id});}else clear();});
}
