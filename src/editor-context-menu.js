// Use the real macOS NSMenu via Electron; the DOM menu is an accessible fallback
// on other platforms or if the native API cannot open. A dismissal is not a failure.
export function presentNativeMenu(api,{x,y,items,onSelect,onDismiss,onFallback}){
 if(document.documentElement.dataset.platform!=='darwin'||!api?.showEditorContextMenu)return false;
 const point={x:Math.max(0,Math.min(innerWidth-1,x)),y:Math.max(0,Math.min(innerHeight-1,y))};
 Promise.resolve().then(()=>api.showEditorContextMenu({...point,items})).then(id=>{
  if(id!==null&&typeof id==='string')onSelect(id);else onDismiss?.();
 },()=>onFallback?.());
 return true;
}
export function menuAction(id,label,enabled=true,checked){
 return {id,label,enabled,type:checked===undefined?'normal':'checkbox',...(checked===undefined?{}:{checked})};
}
