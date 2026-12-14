// Native AppKit is the visual and pointer-interaction layer. The editor DOM
// retains the document model, keyboard navigation, form validity and handlers.
const selector='button,input:not([type=range]),select,progress,textarea,details > summary';
const groups='.studio-select-modes,.studio-inspector-modes';
const textTypes=new Set(['text','number','search','email','url','tel']);
const plain=s=>String(s??'').trim().slice(0,4096);
export function buttonPresentation(el){
 // The glass rail/group is the material. Its children are glyph controls,
 // not a collection of separate glass surfaces.
 if(el.matches?.('.studio-guide-marker,.studio-text-grip'))return null;
 if(el.closest?.('[role=menu],.studio-guide-menu,.studio-menu-popup,.studio-shape-menu,.studio-selection-picker')||el.matches?.('[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]'))return null;
 if(el.id==='s-new-layer'||el.closest?.('.studio-start-links'))return 'toolbar';
 if(el.closest?.('.studio-tool-grid'))return 'tool';
 if(el.closest?.('.studio-new-presets,.new-doc-nav,.preferences-nav')||['s-new-landscape','s-new-portrait'].includes(el.id))return null;
 if(el.id!=='s-export'&&!el.classList?.contains('primary')&&el.id!=='editor-update-indicator'&&(el.querySelector?.('svg')&&el.closest?.('.studio-file-group,.studio-header-actions,.studio-layer-actions,.studio-inline,.studio-transform')||el.closest?.('.studio-zoom-controls,#s-photo .studio-inline')))return 'toolbar';
 return 'button';
}
export function controlKind(el){
 if(el.tagName==='BUTTON')return buttonPresentation(el);
 if(el.tagName==='SUMMARY')return 'disclosure';
 if(el.tagName==='TEXTAREA')return 'multiline';
 if(el.tagName==='SELECT')return el.multiple||el.size>1?null:'select';
 if(el.tagName==='PROGRESS')return el.hasAttribute('value')?'progress':null;
 if(el.tagName!=='INPUT')return null;
 if(el.type==='checkbox')return el.getAttribute('role')==='switch'?'switch':'check';
 if(el.type==='radio')return 'radio';
 if(el.type==='color')return 'color';
 if(textTypes.has(el.type))return el.type==='search'?'search':el.type==='number'?'number':'text';
 return null;
}
// AppKit overlays have independent frame acknowledgements. The editor's moving
// workspace must use one Chromium composition tree, just like its range inputs.
// Native menus, dialogs outside the workspace and settings remain supported.
export function usesNativeControlMirror(el){return !el.closest?.('.studio-workspace,.studio-canvas-edit-panel,.studio-adjustment-dialog,.studio-gradient-dialog,.studio-export-dialog,.chomp-metadata-workspace,.toolbar-customizer,.studio-preview-picker');}
export function installNativeControls(api,root=document.documentElement){
 if(root.dataset.platform!=='darwin'||!api?.setNativeControls)return;
 let serial=0,frame=0,busy=false,again=false,last='',editing=null,initial='',epoch=0;
 const ids=new WeakMap(),nodes=new Map(),painted=new Set(),icons=new Map();
 const eligible=()=>root.dataset.glass==='native'&&!matchMedia('(forced-colors: active)').matches&&!matchMedia('(prefers-reduced-transparency: reduce)').matches;
 function schedule(){if(busy){again=true;return;}if(!frame)frame=requestAnimationFrame(sync);}
 function id(el,kind){let record=ids.get(el);if(!record||record.kind!==kind){record={id:'control-'+(++serial),kind};ids.set(el,record);}nodes.set(record.id,{el,kind});return record.id;}
 function clear(){for(const el of painted)el.removeAttribute('data-native-control');painted.clear();last='';}
 function geometry(el){
  if(!usesNativeControlMirror(el)||!el.isConnected||el.closest('[hidden],[inert]')||!el.getClientRects().length)return null;
  const r=el.getBoundingClientRect(),s=getComputedStyle(el);
  if(r.width<10||r.height<10||r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight||s.visibility!=='visible'||s.opacity==='0'&&!el.hasAttribute('data-native-control'))return null;
  const hit=(x,y)=>{const t=document.elementFromPoint(x,y);return t===el||el.contains(t);};
  if(!hit(r.left+Math.min(3,r.width/4),r.top+r.height/2)||!hit(r.right-Math.min(3,r.width/4),r.top+r.height/2)||!hit(r.left+r.width/2,r.top+2)||!hit(r.left+r.width/2,r.bottom-2))return null;
  return {x:r.x,y:r.y,width:r.width,height:r.height};
 }
 function icon(el){
  const svg=el.querySelector(':scope > svg');if(!svg)return '';
  const clone=svg.cloneNode(true);clone.setAttribute('xmlns','http://www.w3.org/2000/svg');clone.setAttribute('width','64');clone.setAttribute('height','64');clone.setAttribute('color','#ffffff');
  const markup=new XMLSerializer().serializeToString(clone).replaceAll('currentColor','#ffffff');
  if(icons.has(markup))return icons.get(markup);
  if(icons.size>1024)icons.clear();icons.set(markup,null);
  const image=new Image();image.onload=()=>{try{const c=document.createElement('canvas');c.width=c.height=64;c.getContext('2d').drawImage(image,0,0,64,64);icons.set(markup,c.toDataURL('image/png').split(',')[1]);}catch{icons.set(markup,'');}schedule();};image.onerror=()=>{icons.set(markup,'');schedule();};image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(markup);return null;
 }
 function describe(el,kind,buttons=[]){
  const r=geometry(el);if(!r)return null;
  // Rich canvas widgets and drag surfaces cannot be flattened into generic
  // buttons without losing their interaction semantics.
  if(el.matches('[draggable=true],.studio-layer-row,.studio-document-tab,.studio-panel-grip')||el.closest('.studio-layer-row,.studio-document-tab,[contenteditable=true]'))return null;
  if(['button','tool','toolbar'].includes(kind)&&(el.querySelector('img,canvas,video')))return null;
  if(['text','number','search','multiline'].includes(kind)&&document.activeElement===el&&editing!==ids.get(el)?.id)return null;
  let label=plain(el.getAttribute('aria-label')||el.title||el.textContent),value='',image='',options=[],selected=!!el.checked||el.getAttribute('aria-pressed')==='true',primary=el.classList.contains('primary')||el.dataset.welcome==='new'||el.id==='editor-update-indicator',readonly=!!el.readOnly,iconOnly=false,sidebar=!!el.closest('.preferences-nav');
  if(kind==='disclosure'){return null;}
  if(['button','tool','toolbar'].includes(kind)){
   const text=plain(el.textContent);if(el.querySelector('svg')&&(!text||sidebar||el.id==='s-export'||kind==='tool'||kind==='toolbar')){image=icon(el);if(!image)return null;iconOnly=!text&&!sidebar&&el.id!=='s-export';}if(text)label=text;else if(el.id==='s-export')label='Export';if(sidebar)selected=el.classList.contains('active');
   if(!image&&!label)return null;
   if(!iconOnly&&label.length>1){const ctx=document.createElement('canvas').getContext('2d');ctx.font='12px -apple-system, sans-serif';if(ctx.measureText(label).width+(image?40:22)>r.width)return null;}
  }else if(kind==='select'){options=[...el.options].map(o=>({label:plain(o.label).slice(0,512),disabled:o.disabled||!!o.closest('optgroup:disabled')}));if(!options.length||options.length>2048)return null;value=String(el.selectedIndex);}
  else if(kind==='segments'){options=buttons.map(b=>({label:plain(b.textContent).slice(0,512),disabled:b.disabled}));value=String(buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true'));}
  else if(kind==='progress')value=String(Math.max(0,Math.min(1,el.value/el.max)));
  else if(['text','number','search','multiline','color'].includes(kind)){value=String(el.value??'');if(value.length>4096)return null;}
  return {...r,id:id(el,kind),kind,label,value,image,options,selected,primary,readonly,iconOnly,sidebar,disabled:!!el.disabled,placeholder:plain(el.placeholder)};
 }
 async function sync(){
  frame=0;if(busy){again=true;return;}busy=true;const ticket=epoch;
  try{
   if(!eligible()){if(last||painted.size)await api.setNativeControls(null);clear();return;}
   const descriptors=[],grouped=new Set();
   for(const group of root.querySelectorAll(groups)){if(!usesNativeControlMirror(group))continue;
    const buttons=[...group.querySelectorAll(':scope > button')].filter(b=>!b.hidden);
    if(buttons.length<2||buttons.some(b=>b.querySelector('svg')||!b.textContent.trim())||buttons.filter(b=>b.getAttribute('aria-pressed')==='true').length!==1)continue;
    const d=describe(group,'segments',buttons);if(d){descriptors.push(d);nodes.get(d.id).buttons=buttons;buttons.forEach(b=>grouped.add(b));}
   }
   for(const el of root.querySelectorAll(selector)){if(grouped.has(el)||!usesNativeControlMirror(el))continue;const kind=controlKind(el);if(!kind)continue;const d=describe(el,kind);if(d)descriptors.push(d);if(descriptors.length>=200)break;}
   for(const [key,n] of nodes)if(!n.el.isConnected)nodes.delete(key);
   const payload={dark:root.dataset.theme==='dark',systemNative:root.dataset.glassMode==='system',controls:descriptors},key=JSON.stringify(payload);if(key===last)return;
   const accepted=await api.setNativeControls(payload);if(!Array.isArray(accepted)||(!accepted.length&&descriptors.length))await api.setNativeControls(null);
   if(ticket!==epoch||!eligible()){clear();await api.setNativeControls(null);return;}
   const next=new Set((Array.isArray(accepted)?accepted:[]).map(key=>nodes.get(key)?.el).filter(Boolean));
   for(const el of painted)if(!next.has(el))el.removeAttribute('data-native-control');painted.clear();
   for(const el of next){el.setAttribute('data-native-control',ids.get(el).kind);painted.add(el);}last=key;
  }catch{clear();try{await api.setNativeControls(null);}catch{}}finally{busy=false;if(again){again=false;schedule();}}
 }
 const emit=(el,type)=>el.dispatchEvent(new Event(type,{bubbles:true}));
 api.onNativeControlAction?.(({id,value,phase})=>{
  const item=nodes.get(id);if(!item||!usesNativeControlMirror(item.el)||!item.el.isConnected||item.el.disabled)return;
  const {el,kind}=item;
  if(['text','number','search','multiline'].includes(kind)){
   if(phase==='begin'){editing=id;initial=el.value;return;}
   if(editing!==id)return;
   if(phase==='input'||phase==='end'){const old=el.value;el.value=value;if(old!==el.value)emit(el,'input');if(phase==='end'){editing=null;if(el.value!==initial)emit(el,'change');last='';schedule();}}return;
  }
  if(phase==='context'&&['button','tool','toolbar'].includes(kind)){const r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:r.x+r.width/2,clientY:r.y+r.height/2}));}
  else if(phase==='action'){
   if(kind==='button'||kind==='tool'||kind==='toolbar'||kind==='check'||kind==='radio'||kind==='switch'||kind==='disclosure')el.click();
   else if(kind==='select'){const i=Number(value);if(Number.isInteger(i)&&el.options[i]&&!el.options[i].disabled&&!el.options[i].closest('optgroup:disabled')){el.selectedIndex=i;emit(el,'input');emit(el,'change');}}
   else if(kind==='segments'){item.buttons?.[Number(value)]?.click();}
   else if(kind==='color'&&/^#[0-9a-f]{6}$/i.test(value)){el.value=value;emit(el,'input');emit(el,'change');}
  }
  last='';schedule();
 });
 // Programmatic assignments need a refresh even without an HTML event.
 const watched=new WeakSet();
 function watch(el){if(watched.has(el))return;watched.add(el);for(const key of ['value','checked','selectedIndex','disabled','readOnly']){if(Object.hasOwn(el,key))continue;let proto=Object.getPrototypeOf(el),d;while(proto&&!d){d=Object.getOwnPropertyDescriptor(proto,key);proto=Object.getPrototypeOf(proto);}if(!d?.get||!d?.set)continue;Object.defineProperty(el,key,{configurable:true,get(){return d.get.call(this);},set(v){d.set.call(this,v);schedule();}});}}
 function scan(n){if(n.nodeType!==1)return;if(n.matches(selector))watch(n);n.querySelectorAll(selector).forEach(watch);}
 scan(root);
 new MutationObserver(records=>{for(const r of records)if(r.type==='childList')r.addedNodes.forEach(scan);schedule();}).observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','hidden','open','disabled','inert','aria-pressed','checked','selected','data-theme','data-glass','data-glass-mode','style','value','type','title','aria-label','placeholder']});
 for(const e of ['input','change','focusin','focusout','scroll','reset'])root.addEventListener(e,schedule,true);
 window.addEventListener('resize',schedule);window.addEventListener('focus',schedule);new ResizeObserver(schedule).observe(root);
 for(const q of ['(prefers-reduced-transparency: reduce)','(forced-colors: active)'])matchMedia(q).addEventListener('change',()=>{epoch++;schedule();});
 schedule();
}
