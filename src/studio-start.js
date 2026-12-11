// A placeholder tab is not an artwork document. A zero-layer project is.
export function isStartWorkspace({dirty,layers,history,docName,documentInfo,projectToken,tabCount=1}){
 return tabCount===1&&!dirty&&!layers.length&&!history.length&&docName==='Untitled'&&!documentInfo&&!projectToken;
}
export const startCommands=new Set(['new','open','project-open','project-recovery','settings','paste-artwork','paste-layer','new-from-clipboard']);
export function createStartView(api){
 const view=document.createElement('section');view.className='studio-start-view';view.setAttribute('aria-label','Chomp start screen');view.hidden=true;
 view.innerHTML='<div class="studio-start-main"><div class="studio-start-brand"><img class="studio-start-icon" alt="" hidden><h1>Chomp</h1></div><div class="studio-start-actions"><button type="button" class="button primary" data-welcome="new">New Document…</button><button type="button" class="button" data-welcome="clipboard" hidden>New from Clipboard</button><button type="button" class="button" data-welcome="project">Open Project…</button><button type="button" class="button" data-welcome="open">Open Artwork…</button></div><div class="studio-start-drop"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M5 15v5h14v-5"/></svg><span>Drop an image, vector or project anywhere</span></div><div class="studio-start-links"><button type="button" data-welcome="recovery">Open Recovery Copy…</button><span aria-hidden="true">·</span><button type="button" data-welcome="settings">Settings…</button></div><p class="studio-start-status" role="status" aria-live="polite"></p></div>';
 const image=view.querySelector('img');
 if(api?.getBrandIcon)Promise.resolve(api.getBrandIcon()).then(src=>{if(typeof src==='string'&&src.startsWith('data:image/')){image.src=src;image.hidden=false;}}).catch(()=>{});
 return view;
}
