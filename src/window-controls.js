// Windows caption buttons are ordinary layout participants, not a native overlay.
// State follows the actual BrowserWindow, including OS keyboard shortcuts.
const glyphs={minimize:'M4 8h8',maximize:'M4 4h8v8H4z',restore:'M6 4h6v6M4 6h6v6H4z',close:'m4 4 8 8m0-8-8 8'};
export function mountWindowControls(titlebar,api,platform){
 if(platform!=='win32'||!titlebar||!api?.getWindowState||!api?.windowAction||!api?.onWindowState)return;
 const host=document.createElement('div');host.className='chomp-window-controls';host.setAttribute('role','group');host.setAttribute('aria-label','Window controls');
 let revision=0;
 const buttons={};const status=titlebar.querySelector('#editor-status');
 function label(button,name,glyph){button.title=name;button.setAttribute('aria-label',name);button.innerHTML='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+glyphs[glyph]+'"/></svg>';}
 function sync(state){const restored=!!(state?.maximized||state?.fullscreen);label(buttons.maximize,restored?'Restore window':'Maximize window',restored?'restore':'maximize');host.dataset.maximized=String(restored);}
 for(const [action,name] of [['minimize','Minimize window'],['maximize','Maximize window'],['close','Close window']]){
  const button=document.createElement('button');button.type='button';button.dataset.windowAction=action;label(button,name,action);buttons[action]=button;host.append(button);
  button.addEventListener('click',async()=>{
   const requested=++revision;
   try{const state=await api.windowAction(action);if(state&&revision===requested)sync(state);}
   catch(e){if(status&&revision===requested)status.textContent='Window action unavailable.';}
  });
 }
 titlebar.append(host);
 // Native notifications supersede older asynchronous snapshots and action replies.
 const initial=revision;
 const unsubscribe=api.onWindowState(state=>{revision++;sync(state);});
 api.getWindowState().then(state=>{if(revision===initial)sync(state);}).catch(()=>{});
 window.addEventListener('pagehide',()=>unsubscribe?.(),{once:true});
 return host;
}
