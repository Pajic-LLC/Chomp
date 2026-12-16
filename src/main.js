import {installMacControls} from './mac-controls.js';
import {mountWindowControls} from './window-controls.js';
import {installNativeControls} from './native-controls.js';
import {installNativeSliders} from './native-sliders.js';
import {mountStudio} from './studio.js';
import {scopeDesktop} from './product-composition.js';
import {mountExtras} from './extras.js';
import {updateMarkup} from './update-markup.js';
const root=document.documentElement;root.dataset.product='editor';root.dataset.sidebar='collapsed';
const desktop=window.desktop,api=scopeDesktop(desktop,['shared','editor']),settingsApi=scopeDesktop(desktop,['shared']);
const appearance=state=>{root.dataset.platform=state.platform||'browser';root.dataset.theme=state.dark?'dark':'light';root.dataset.glass=state.glass==='native'?'native':'opaque';const g=state.glassPreferences||{};root.dataset.glassMode=['system','chomp','custom'].includes(g.mode)?g.mode:'chomp';root.style.setProperty('--custom-glass-opacity',(g.opacity??75)+'%');root.style.setProperty('--custom-glass-blur',((g.blur??60)*.48)+'px');root.style.setProperty('--custom-glass-tint',(g.tint??10)+'%');root.dataset.glassReflections=String(g.reflections!==false);};
if(api?.getAppearance){appearance(await api.getAppearance());api.onAppearance?.(appearance);}else appearance({platform:/Mac/.test(navigator.platform)?'darwin':'browser',dark:matchMedia('(prefers-color-scheme: dark)').matches});
document.querySelector('#app').innerHTML='<div class="titlebar chomp-titlebar"><span class="chomp-wordmark">Chomp</span><span id="editor-status" role="status"></span></div><div class="app-shell">'+updateMarkup+'</div>';
mountWindowControls(document.querySelector('.chomp-titlebar'),api,root.dataset.platform);
let extras;extras=mountExtras({api:settingsApi,createEditor:options=>mountStudio({...options,api}),product:'editor',isBusy:()=>false,notify:message=>document.querySelector('#editor-status').textContent=message,onShow:kind=>{root.dataset.activeWorkspace=kind;},onHide:()=>{},onOverlayClose:()=>{root.dataset.activeWorkspace='studio';},onBack:()=>extras.openStudio()});
if(root.dataset.platform!=='darwin')document.addEventListener('keydown',e=>{if(e.ctrlKey&&!e.altKey&&e.key===','&&!document.querySelector('dialog[open]')){e.preventDefault();extras.openSettings();}},true);
extras.openStudio();
installMacControls(root);
installNativeSliders(api,root);
installNativeControls(api,root);
// Persistent update affordance belongs to the editor toolbar, not a hidden titlebar.
const updateIndicator=document.getElementById('editor-update-indicator');document.querySelector('.studio-header-actions')?.prepend(updateIndicator);

