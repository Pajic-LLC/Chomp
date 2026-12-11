// The list is visually top-to-bottom, while the document stack is bottom-to-top.
// Preserve nonmatching layers in their original slots when a search is active.
export function reorderVisibleLayers(layers,orderedIndices){
 const slots=[...orderedIndices].sort((a,b)=>b-a);
 if(new Set(slots).size!==slots.length||slots.some(i=>!Number.isInteger(i)||i<0||i>=layers.length))return null;
 const result=layers.slice();slots.forEach((slot,i)=>{result[slot]=layers[orderedIndices[i]];});return result;
}
export function mountLayerDrag(list,{canStart,onCommit,onPreview,onCancel,enabled=()=>true}){
 let drag=null,frame=0,suppress=false;const animations=new Map();
 const rows=()=>[...list.children].filter(el=>el.classList.contains('studio-layer-row'));
 const cancelAnimation=el=>{animations.get(el)?.cancel();animations.delete(el);};
 const top=el=>el.offsetTop;const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 function animate(el,y){cancelAnimation(el);const delta=y-el.getBoundingClientRect().top;if(!Number.isFinite(delta)||Math.abs(delta)<.5||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const a=el.animate([{transform:'translateY('+delta+'px)'},{transform:'translateY(0px)'}],{duration:145,easing:'cubic-bezier(.2,.75,.25,1)'});animations.set(el,a);a.onfinish=()=>{if(animations.get(el)===a)animations.delete(el);};}
 function arrange(){
  const d=drag;if(!d?.active||!d.row.isConnected)return;
  const all=rows(),first=all[0],last=all.at(-1),rect=list.getBoundingClientRect();
  const y=clamp(d.y-rect.top-list.clientTop+list.scrollTop-d.grab,top(first),Math.max(top(first),top(last)+last.offsetHeight-d.row.offsetHeight));
  const old=new Map(all.filter(r=>r!==d.row).map(r=>[r,r.getBoundingClientRect().top]));
  let changed=false;
  for(let n=0;n<all.length;n++){const current=rows(),i=current.indexOf(d.row),prev=current[i-1],next=current[i+1],slot=top(d.row);
   if(next&&y>slot+(top(next)-slot)/2){list.insertBefore(next,d.row);changed=true;}
   else if(prev&&y<slot-(slot-top(prev))/2){list.insertBefore(d.row,prev);changed=true;}
   else break;
  }
  if(changed){for(const [r,y] of old)animate(r,y);onPreview?.(rows().map(r=>Number(r.dataset.layerIndex)));}
  d.row.style.transform='translateY('+(y-top(d.row))+'px)';
 }
 function tick(){frame=0;if(!drag?.active)return;const rect=list.getBoundingClientRect(),edge=Math.min(36,rect.height*.24),y=drag.y-rect.top;if(list.scrollHeight>list.clientHeight&&edge>0){const speed=y<edge?-Math.min(20,(edge-y)/edge*12):y>rect.height-edge?Math.min(20,(y-rect.height+edge)/edge*12):0;if(speed)list.scrollTop+=speed;}arrange();frame=requestAnimationFrame(tick);}
 function finish(commit=false){
  const d=drag;if(!d)return;drag=null;if(frame){cancelAnimationFrame(frame);frame=0;}if(!d.active)return;
  const final=rows(),order=final.map(r=>Number(r.dataset.layerIndex)),changed=final.some((r,i)=>r!==d.original[i]);suppress=true;
  for(const r of final){cancelAnimation(r);r.classList.remove('layer-dragging');r.style.transform='';}
  list.classList.remove('is-layer-reordering');
  if(list.hasPointerCapture(d.id))list.releasePointerCapture(d.id);
  if(commit&&changed){const scroll=list.scrollTop;onCommit(order,Number(d.row.dataset.layerIndex));list.scrollTop=scroll;}
  else{for(const r of d.original)if(r.isConnected)list.append(r);if(!commit)list.scrollTop=d.scroll;onCancel?.();}
 }
 list.addEventListener('dragstart',e=>{if(enabled()&&e.target.closest('.studio-layer-row'))e.preventDefault();});
 list.addEventListener('pointerdown',e=>{suppress=false;if(!enabled()||drag||e.button!==0||e.isPrimary===false||e.shiftKey||e.metaKey||e.ctrlKey)return;const row=e.target.closest('.studio-layer-row');if(!row||rows().length<2||list.inert)return;drag={id:e.pointerId,row,y:e.clientY,start:e.clientY,grab:e.clientY-row.getBoundingClientRect().top,active:false};});
 window.addEventListener('pointermove',e=>{const d=drag;if(!d||e.pointerId!==d.id)return;if(e.pointerType==='mouse'&&!(e.buttons&1)){finish(false);return;}d.y=e.clientY;if(!d.active){if(Math.abs(d.y-d.start)<5)return;if(!canStart()||!d.row.isConnected||list.inert){drag=null;return;}for(const r of rows())cancelAnimation(r);d.original=rows();d.scroll=list.scrollTop;d.active=true;list.classList.add('is-layer-reordering');d.row.classList.add('layer-dragging');try{list.setPointerCapture(d.id);}catch{finish(false);return;}frame=requestAnimationFrame(tick);}e.preventDefault();arrange();},{passive:false});
 window.addEventListener('pointerup',e=>{if(drag?.id===e.pointerId)finish(true);});
 window.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)finish(false);});
 list.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)finish(false);});
 list.addEventListener('click',e=>{if(suppress){suppress=false;e.preventDefault();e.stopImmediatePropagation();}},true);
 window.addEventListener('keydown',e=>{if(!drag?.active)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish(false);}},true);
 window.addEventListener('blur',()=>finish(false));
 return {get active(){return !!drag?.active;},cancel:()=>finish(false)};
}
