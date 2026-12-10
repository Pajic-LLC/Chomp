// Actual AppKit glass is acknowledged by the main process before making
// the Chromium material transparent. Controls stay real DOM elements.
// Floating controls overlap the full artwork scrollport. The native mirror
// uses the same scroll geometry; CSS fallback blurs the actual DOM artwork.
const selectors=['.studio-file-group','.studio-header-actions','.studio-layers-panel','.studio-inspector','.studio-tools','.studio-zoom-controls'];
const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
const visible=el=>!!el&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden'&&el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0;
const round=n=>Math.round(n*100)/100;
// Keep unaffected native surfaces alive even when one panel intersects another.
export function eligibleGlassPanels(panels,bounds,headerBounds){const overlap=(a,b)=>a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;const contains=(a,b)=>b.x>=a.x&&b.y>=a.y&&b.x+b.width<=a.x+a.width&&b.y+b.height<=a.y+a.height;return panels.filter((p,i)=>!panels.some((q,j)=>j!==i&&overlap(p,q))&&(!p.custom||contains(bounds,p)||contains(headerBounds,p)));}
export function cutoutPath(bounds,panels){const w=round(bounds.width),h=round(bounds.height);let p='M0 0H'+w+'V'+h+'H0Z';for(const r of panels){if(r.x>=bounds.x+bounds.width||r.y>=bounds.y+bounds.height||r.x+r.width<=bounds.x||r.y+r.height<=bounds.y)continue;const x=round(r.x-bounds.x),y=round(r.y-bounds.y),right=round(x+r.width),bottom=round(y+r.height),a=round(Math.min(r.radius,r.width/2,r.height/2));const b=r.squareRight?0:a;
 p+=' M'+(x+a)+' '+y+'H'+(right-b)+(b?'A'+b+' '+b+' 0 0 1 '+right+' '+(y+b):'')+'V'+(bottom-b)+(b?'A'+b+' '+b+' 0 0 1 '+(right-b)+' '+bottom:'')+'H'+(x+a)+(a?'A'+a+' '+a+' 0 0 1 '+x+' '+(bottom-a):'')+'V'+(y+a)+(a?'A'+a+' '+a+' 0 0 1 '+(x+a)+' '+y:'')+'Z';}return 'path(evenodd,"'+p+'")';}
export function mountGlassPanels({api,workspace,canvas,board,header}) {
 if(!api?.setGlassPanels||!/Mac/.test(navigator.platform))return {layout(){},artwork(){}};
 const root=document.documentElement,preview=document.createElement('canvas'),elements=[...selectors.map(s=>workspace.querySelector(s)),document.getElementById('app-sidebar')].filter(Boolean);const panelIds=new Map(elements.map((el,i)=>[el,i+1]));
 let scheduled=0,inflight=false,again=false,revision=0,sentRevision=-1,lastImage=0,imageTimer=0,lastGeometry='',native=false,lastMaterial='',fallbackUntil=0,settleTimer=0,lastAperture='',encoded=null,encoding=false,failedRevision=-1;
 const settings=()=>document.querySelector('.mac-settings-overlay[open]');
 const sidebar=()=>settings()?.querySelector('.preferences-nav');
 const start=()=>workspace.classList.contains('studio-starting')?workspace.querySelector('.studio-start-view'):null;
 const modeElements=()=>settings()?[sidebar()].filter(Boolean):elements;
 const enabled=()=>root.dataset.platform==='darwin'&&root.dataset.glass==='native'&&!workspace.hidden&&(!!settings()||!start()&&!workspace.classList.contains('studio-canvas-only')&&!workspace.classList.contains('studio-live-edit'))&&(!document.querySelector('dialog[open]')||!!settings())&&!matchMedia('(prefers-reduced-transparency: reduce)').matches;
 function clearVisual(){lastAperture='';workspace.querySelector('.studio-start-view')?.style.removeProperty('--native-start-clip');workspace.removeAttribute('data-native-panels');for(const el of elements)el.removeAttribute('data-native-glass-panel');board.style.removeProperty('--native-board-clip');header.style.removeProperty('--native-header-clip');const modal=document.querySelector('.mac-settings-overlay');modal?.querySelector('.preferences-nav')?.removeAttribute('data-native-glass-panel');modal?.removeAttribute('data-native-settings-glass');modal?.style.removeProperty('--native-settings-backdrop-clip');modal?.style.removeProperty('--native-settings-surface-clip');for(const el of elements)el.style.removeProperty('--native-settings-panel-clip');}
 function schedule(){if(inflight){again=true;return;}if(!scheduled)scheduled=requestAnimationFrame(sync);}
 function artwork(){revision++;schedule();}
 async function makeImage(){if(start()){preview.width=preview.height=2;const c=preview.getContext('2d');c.fillStyle=getComputedStyle(start()).backgroundColor;c.fillRect(0,0,2,2);return encodePreview();}const z=Math.min(1,1024/Math.max(canvas.width,canvas.height));preview.width=Math.max(1,Math.round(canvas.width*z));preview.height=Math.max(1,Math.round(canvas.height*z));const c=preview.getContext('2d'),checker=workspace.dataset.checker,dark=root.dataset.theme==='dark';
   // A blurred transparency checker should sample its neutral average, not a
   // glaring white raster. The visible artwork still has the real checker.
   c.fillStyle=checker==='dark'?'#30353b':checker==='light'?'#ffffff':dark?'#3c3c44':'#e6e6eb';c.fillRect(0,0,preview.width,preview.height);c.drawImage(canvas,0,0,preview.width,preview.height);return encodePreview();}
 function encodePreview(){return new Promise((resolve,reject)=>{preview.toBlob(blob=>{if(!blob){reject(Error('Artwork mirror encoding failed'));return;}const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);},'image/png');});}

 async function sync(){scheduled=0;if(inflight){again=true;return;}inflight=true;try{
   if(!enabled()||(!start()&&(!visible(board)||!visible(canvas)))){clearVisual();if(native||lastGeometry){await api.setGlassPanels(null);native=false;lastGeometry='';sentRevision=-1;}return;}
   const candidates=modeElements().filter(visible),allPanels=candidates.map(el=>{const r=rect(el);return {...r,id:panelIds.get(el)||8,custom:el.hasAttribute('data-studio-panel-custom'),radius:Math.min(40,r.width/2,r.height/2,parseFloat(getComputedStyle(el).borderTopLeftRadius)||0),squareRight:el===sidebar()&&!!settings()?.classList.contains('mac-settings-split')};});
   const bounds=rect(start()||board),headerBounds=rect(header);
   const eligible=eligibleGlassPanels(allPanels,bounds,headerBounds),active=candidates.filter((el,i)=>eligible.includes(allPanels[i])),panels=eligible.map(({custom,...p})=>p);
   if(!panels.length){clearVisual();if(native)await api.setGlassPanels(null);native=false;lastGeometry='';sentRevision=-1;return;}
   if(!native&&performance.now()<fallbackUntil){if(!settleTimer)settleTimer=setTimeout(()=>{settleTimer=0;schedule();},Math.max(1,fallbackUntil-performance.now()));return;}
   const art=rect(start()||canvas),geometry={panels,board:bounds,artwork:art,dark:root.dataset.theme==='dark'},key=JSON.stringify([geometry,!!settings()]),now=performance.now();
   const material=root.dataset.theme+'|'+workspace.dataset.checker+'|'+(start()?'start':settings()?'settings':'artwork');if(material!==lastMaterial){lastMaterial=material;revision++;}
   const needImage=sentRevision!==revision;
   if(needImage&&!encoding&&failedRevision!==revision&&(!encoded||encoded.revision!==revision)&&(sentRevision<0||now-lastImage>=120)){encoding=true;const capturing=revision;makeImage().then(png=>{encoded={revision:capturing,png};}).catch(()=>{failedRevision=capturing;}).finally(()=>{encoding=false;schedule();});}
   const sendImage=!!encoded&&encoded.revision!==sentRevision&&(sentRevision<0||now-lastImage>=120),sending=encoded?.revision;
   if(needImage&&!sendImage&&!encoding&&!imageTimer&&failedRevision!==revision)imageTimer=setTimeout(()=>{imageTimer=0;schedule();},Math.max(1,120-(now-lastImage)));
   if(!native&&!sendImage)return;
   if(key===lastGeometry&&!sendImage&&native&&workspace.dataset.nativePanels==='true')return;
   // Keep the last acknowledged material while IPC updates the artwork mirror.
   // Scrolling changes artwork coordinates, not the actual panel apertures.
   const payload=sendImage?{...geometry,png:encoded.png}:geometry,ok=await api.setGlassPanels(payload);
   if(!ok){clearVisual();await api.setGlassPanels(null);native=false;lastGeometry='';sentRevision=-1;fallbackUntil=performance.now()+180;return;}
   native=true;lastGeometry=key;if(sendImage){sentRevision=sending;lastImage=now;}
   if(!enabled()){clearVisual();await api.setGlassPanels(null);native=false;lastGeometry='';sentRevision=-1;return;}
   // Commit apertures against the acknowledged native frames, never clear them
   // merely because the canvas scrolled during the request. Coalesce newer geometry.
   const current=modeElements().filter(visible),sameMode=current.length===candidates.length&&candidates.every((el,i)=>el===current[i]);
   if(!sameMode){again=true;return;}
   if(candidates.some((el,i)=>JSON.stringify(rect(el))!==JSON.stringify({x:allPanels[i].x,y:allPanels[i].y,width:allPanels[i].width,height:allPanels[i].height}))||JSON.stringify(rect(start()||board))!==JSON.stringify(bounds)||JSON.stringify(rect(start()||canvas))!==JSON.stringify(art))again=true;
   const aperture=JSON.stringify([bounds,headerBounds,panels,!!settings()]);if(aperture===lastAperture&&workspace.dataset.nativePanels==='true')return;lastAperture=aperture;
   board.style.setProperty('--native-board-clip',cutoutPath(bounds,panels));header.style.setProperty('--native-header-clip',cutoutPath(headerBounds,panels));for(const el of elements)el.toggleAttribute('data-native-glass-panel',active.includes(el));const modal=settings();if(modal&&active.includes(sidebar())){if(start())start().style.setProperty('--native-start-clip',cutoutPath(rect(start()),panels));modal.style.setProperty('--native-settings-backdrop-clip',cutoutPath({x:0,y:0,width:innerWidth,height:innerHeight},panels));if(!modal.classList.contains('mac-settings-split'))modal.style.setProperty('--native-settings-surface-clip',cutoutPath(rect(modal),panels));for(const el of elements)el.style.setProperty('--native-settings-panel-clip',cutoutPath(rect(el),panels));sidebar().setAttribute('data-native-glass-panel','true');modal.setAttribute('data-native-settings-glass','true');}workspace.dataset.nativePanels='true';
 }catch{clearVisual();try{await api.setGlassPanels(null);}catch{}native=false;lastGeometry='';sentRevision=-1;}finally{inflight=false;if(again){again=false;schedule();}}}
 const observer=new ResizeObserver(schedule);for(const el of [workspace,board,header,canvas,...elements])observer.observe(el);
 const mutation=new MutationObserver(schedule);mutation.observe(root,{attributes:true,attributeFilter:['data-glass','data-theme','data-platform','data-sidebar','data-active-workspace']});mutation.observe(workspace,{attributes:true,attributeFilter:['class','hidden','data-checker']});for(const el of elements)mutation.observe(el,{attributes:true,attributeFilter:['hidden','class']});const dialogs=new MutationObserver(records=>{if(records.some(r=>r.target instanceof HTMLDialogElement)){const nav=sidebar();if(nav)observer.observe(nav);schedule();}});dialogs.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
 board.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);matchMedia('(prefers-reduced-transparency: reduce)').addEventListener('change',schedule);schedule();return {layout:schedule,artwork};
}
