'use strict';
// Renderer may describe labels and checked/disabled states only; no Electron
// roles, callbacks, selectors, arbitrary accelerators or other privileged actions.
function menuTemplate(items,onSelect,depth=0,seen=new Set(),budget={left:300}){
 if(!Array.isArray(items)||items.length>150||depth>3)throw Error('Invalid menu');
 return items.map(item=>{
  if(!item||--budget.left<0)throw Error('Menu too large');
  if(item.type==='separator')return {type:'separator'};
  if(typeof item.label!=='string'||!item.label.trim()||item.label.length>240||typeof item.enabled!=='boolean')throw Error('Invalid menu label');
  const base={label:item.label,enabled:item.enabled};
  if(item.type==='heading')return {...base,enabled:false};
  if(item.type==='submenu')return {...base,submenu:menuTemplate(item.items,onSelect,depth+1,seen,budget)};
  if(!['normal','checkbox','radio'].includes(item.type)||typeof item.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(item.id)||seen.has(item.id))throw Error('Invalid menu item');
  seen.add(item.id);
  if(item.type!=='normal'&&typeof item.checked!=='boolean')throw Error('Invalid menu state');
  return {...base,type:item.type,...(item.type!=='normal'?{checked:item.checked}:{}),click:()=>onSelect(item.id)};
 });
}
function popupEditorMenu(Menu,win,payload){
 if(!win||win.isDestroyed()||!payload||!Number.isFinite(payload.x)||!Number.isFinite(payload.y))throw Error('Invalid menu location');
 const bounds=win.getContentBounds();
 if(payload.x<0||payload.y<0||payload.x>bounds.width||payload.y>bounds.height)throw Error('Menu outside window');
 return new Promise((resolve,reject)=>{
  let selected=null;
  try{const template=menuTemplate(payload.items,id=>{selected=id;});const menu=Menu.buildFromTemplate(template);
   menu.popup({window:win,x:Math.round(payload.x),y:Math.round(payload.y),callback:()=>resolve(selected)});
  }catch(error){reject(error);}
 });
}
module.exports={menuTemplate,popupEditorMenu};
