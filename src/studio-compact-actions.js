// Compact actions retain full accessible names and native hover descriptions.
// Do not use this for primary dialog actions, menu items or document names.
const icons={
 check:'<path d="m4 12 5 5L20 6"/>',cancel:'<path d="m6 6 12 12M18 6 6 18"/>',
 nodes:'<path d="M4 18 12 5l8 13"/><rect x="2" y="16" width="4" height="4"/><rect x="10" y="3" width="4" height="4"/><rect x="18" y="16" width="4" height="4"/>',
 addPoint:'<path d="M3 17 10 10l10 7M14 3h8m-4-4v8"/><circle cx="10" cy="10" r="2" fill="currentColor"/>'.replace('m-4-4v8','m-4-2v6'),
 removePoint:'<path d="M3 17 10 10l10 7M15 4h7"/><circle cx="10" cy="10" r="2" fill="currentColor"/>',
 curve:'<path d="M3 19C4 3 20 3 21 19M3 19l6-12m6 0 6 12"/><circle cx="3" cy="19" r="1.5"/><circle cx="21" cy="19" r="1.5"/>',
 straight:'<path d="M4 18 20 6"/><circle cx="4" cy="18" r="2"/><circle cx="20" cy="6" r="2"/>',
 simplify:'<path d="m3 19 5-5 4 2 5-8 4-3M3 5h9" stroke-dasharray="2 3"/><path d="M3 19 21 5"/>',
 join:'<path d="M3 7h5l4 5 4-5h5M3 17h5l4-5 4 5h5"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
 newCurve:'<path d="M3 19C4 5 12 4 15 17M16 5h6m-3-3v6"/>',
 target:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
 reset:'<path d="M3 11a9 9 0 1 1 3 7M3 4v7h7"/>',
 all:'<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="3 3"/>',
 invert:'<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="3 3"/><path d="M4 20 20 4V20Z" fill="currentColor" stroke="none"/>',
 deselect:'<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="3 3"/><path d="m9 9 6 6m0-6-6 6"/>',
 copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V3H3v13h2"/>',
 transform:'<rect x="5" y="5" width="14" height="14" stroke-dasharray="3 2"/><rect x="2" y="2" width="5" height="5"/><rect x="17" y="17" width="5" height="5"/>',
 delete:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
 outline:'<rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="3 3"/>',
 overlay:'<rect x="3" y="3" width="18" height="18" rx="2" fill="currentColor" fill-opacity=".22" stroke-dasharray="3 3"/>',
 undo:'<path d="M9 4 3 10l6 6M3 10h11a6 6 0 0 1 0 12"/>',
 redo:'<path d="m15 4 6 6-6 6m6-6H10a6 6 0 0 0 0 12"/>',
 push:'<path d="M3 8q5-5 10 0t8 0M3 15q5-5 10 0t8 0M17 3l4 5-4 5"/>',
 expand:'<circle cx="12" cy="12" r="4"/><path d="M8 8 3 3m0 5V3h5m8 5 5-5m-5 0h5v5M8 16l-5 5m0-5v5h5m8-5 5 5m-5 0h5v-5"/>',
 contract:'<circle cx="12" cy="12" r="3"/><path d="m3 3 5 5M3 8h5V3m13 0-5 5m0-5v5h5M3 21l5-5m-5 0h5v5m13 0-5-5m0 5v-5h5"/>',
 twirl:'<path d="M12 12c5-5 10 3 4 6-8 4-16-6-10-13 7-7 18-1 15 8"/>',
 freeze:'<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3"/>',
 thaw:'<path d="M12 3C9 8 5 12 5 16a7 7 0 0 0 14 0c0-4-4-8-7-13zM9 16q0 3 3 3"/>'
};
export function compactAction(button,icon,label){
 if(!button||!Object.hasOwn(icons,icon)||!label)return false;
 button.classList.add('studio-compact-action');
 button.title=label;button.setAttribute('aria-label',label);
 button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+icons[icon]+'</svg>';
 return true;
}
const actions={
 'curve-edit-selected':['nodes','Edit selected path'],'curve-add':['addPoint','Add control points on the canvas'],'curve-remove':['removePoint','Remove selected point'],'curve-finish':['check','Finish line / curve (Enter)'],'curve-cancel':['cancel','Cancel line / curve'],
 'heal-source':['target','Set healing source (Option-click)'],'heal-reset':['reset','Reset healing brush'],'clone-source':['target','Set clone source'],
 'select-all':['all','Select all pixels'],'select-invert':['invert','Invert selection'],'select-clear':['deselect','Deselect'],'select-copy':['copy','Copy selected pixels to layer'],'select-transform':['transform','Transform selected pixels'],'select-delete':['delete','Clear selected pixels'],'selection-view':['outline','Outline only'],
 'reset-transform':['reset','Reset rotation and flips'],'type-done':['check','Finish text editing'],'liquify-undo':['undo','Undo stroke (Ctrl/Cmd+Z)'],'liquify-redo':['redo','Redo stroke']
};
const nodes={curve:['curve','Convert segment to curve'],line:['straight','Straighten segment'],delete:['removePoint','Delete point'],simplify:['simplify','Simplify path'],join:['join','Join touching ends'],'new-curve':['newCurve','New line / curve']};
export function compactStudioActions(root){
 for(const [id,[icon,label]] of Object.entries(actions))compactAction(root.querySelector('#s-'+id),icon,label);
 for(const [id,[icon,label]] of Object.entries(nodes))compactAction(root.querySelector('[data-node-action="'+id+'"]'),icon,label);
 for(const [id,icon] of Object.entries({push:'push',expand:'expand',contract:'contract',twirl:'twirl',restore:'reset',freeze:'freeze',thaw:'thaw'})){
  const b=root.querySelector('.liquify-brushes [data-brush="'+id+'"]');if(b)compactAction(b,icon,b.title||b.textContent.trim());
 }
 compactAction(root.querySelector('.liquify-secondary [data-reset]'),'reset','Reset liquify edits');
}
