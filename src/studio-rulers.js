import {shortcutLabels} from './platform-shortcuts.js';
import {presentNativeMenu,menuAction} from './editor-context-menu.js';
// All guide coordinates are document pixels. Rulers convert only their display units.
export const unitPixels=(unit,dpi=96)=>({px:1,in:dpi,cm:dpi/2.54,mm:dpi/25.4,pt:dpi/72}[unit]||1);
export function rulerStep(scale,unit=1){const min=64/(scale*unit),power=10**Math.floor(Math.log10(min));return [1,2,5,10].map(v=>v*power).find(v=>v>=min)||power*10;}
export const RULER_SIZE=20;
export function rulerTicks(length,origin,scale,factor=1,documentPixels=Infinity){
 if(![length,origin,scale,factor].every(Number.isFinite)||length<=0||scale<=0||factor<=0)return [];
 const major=rulerStep(scale,factor),minor=major/5,span=minor*factor*scale;
 if(!Number.isFinite(span)||span<=0)return [];
 const first=Math.ceil(-origin/span-1e-8),last=Math.floor((length-origin)/span+1e-8),out=[];
 for(let i=first;i<=last&&out.length<2500;i++){
   const value=i*minor,px=value*factor;
   out.push({position:origin+i*span,major:i%5===0,value:Object.is(value,-0)?0:value,inDocument:px>=-1e-7&&px<=documentPixels+1e-7});
 }
 return out;
}
export function validGuides(g){return Array.isArray(g)&&g.length<=200&&g.every(p=>p&&['x','y'].includes(p.axis)&&typeof p.value==='number'&&Number.isFinite(p.value)&&Math.abs(p.value)<=32768);}
export function snapGuideTargets(list,axis,grid=false,value=0,size=0){const out=list.filter(g=>g.axis===axis).map(g=>g.value);if(grid)for(const offset of [0,size/2,size])out.push(Math.round(value+offset));return out;}
export const guideFractions=[0,.25,1/3,.5,2/3,.75,1];
export function placementPosition(value,size,scale,existing=[],free=false){
 const limit=Math.max(0,size),v=Math.max(0,Math.min(limit,value));
 if(free)return Math.round(v*100)/100;
 const candidates=[...guideFractions.map(f=>f*limit),...existing];let nearest=v,best=7/Math.max(.001,scale);
 for(const candidate of candidates){const distance=Math.abs(v-candidate);if(distance<=best){nearest=candidate;best=distance;}}
 return Math.round(nearest*100)/100;
}
export function divisionGuides(list,axis,size,parts){
 if(![2,3,4].includes(parts))return list;
 const next=list.slice();for(let i=1;i<parts&&next.length<200;i++){const value=Math.round(size*i/parts*100)/100;if(!next.some(g=>g.axis===axis&&Math.abs(g.value-value)<.011))next.push({axis,value});}return next;
}
export function guidePresetValues(size,parts){return [2,3,4].includes(parts)?Array.from({length:parts-1},(_,i)=>Math.round(size*(i+1)/parts*100)/100):[];}
export function guidePresetActive(list,axis,size,parts){const values=guidePresetValues(size,parts);return values.length>0&&values.every(value=>list.some(g=>g.axis===axis&&Math.abs(g.value-value)<.011));}
export function toggleGuidePreset(list,axis,size,parts){const values=guidePresetValues(size,parts);return guidePresetActive(list,axis,size,parts)?list.filter(g=>g.axis!==axis||!values.some(v=>Math.abs(g.value-v)<.011)):divisionGuides(list,axis,size,parts);}
const el=(tag,cls)=>{const n=document.createElement(tag);n.className=cls;return n;};
export function mountRulers({api,workspace,viewport,board,wrap,canvas,getPrefs,getOverlayInsets=()=>({left:0,right:0}),getGuides,changeGuides,canEdit,status}){
 const top=el('div','studio-ruler studio-ruler-top'),left=el('div','studio-ruler studio-ruler-left'),corner=el('div','studio-ruler-corner'),grid=el('div','studio-pixel-grid'),lines=el('div','studio-reference-guides');workspace.style.setProperty('--studio-ruler-size',RULER_SIZE+'px');top.dataset.axis='y';left.dataset.axis='x';top.setAttribute('aria-label','Horizontal ruler');left.setAttribute('aria-label','Vertical ruler');const tc=el('canvas','studio-ruler-ticks'),lc=el('canvas','studio-ruler-ticks');top.append(tc);left.append(lc);viewport.append(top,left,corner);wrap.append(grid,lines);grid.setAttribute('aria-hidden','true');lines.setAttribute('aria-hidden','true');let frame=0,drag=null;const menu=el('div','studio-guide-menu');menu.hidden=true;menu.setAttribute('role','menu');document.body.append(menu);const badge=el('div','studio-guide-position');badge.hidden=true;document.body.append(badge);
 function schedule(){if(!frame)frame=requestAnimationFrame(draw);}
 function ticks(c,vertical,len,origin,scale,p){
   const dpr=Math.min(3,devicePixelRatio||1),size=RULER_SIZE,w=vertical?size:len,h=vertical?len:size;if(w<=0||h<=0)return;
   c.width=Math.max(1,Math.round(w*dpr));c.height=Math.max(1,Math.round(h*dpr));c.style.width=w+'px';c.style.height=h+'px';
   const ctx=c.getContext('2d'),style=getComputedStyle(workspace);ctx.scale(dpr,dpr);ctx.clearRect(0,0,w,h);
   ctx.strokeStyle=style.getPropertyValue('--studio-ruler-tick').trim()||style.getPropertyValue('--muted').trim()||'#777';
   ctx.fillStyle=style.getPropertyValue('--studio-ruler-label').trim()||ctx.strokeStyle;
   ctx.font='10px -apple-system, BlinkMacSystemFont, sans-serif';ctx.textBaseline='middle';ctx.lineWidth=1/dpr;
   const factor=unitPixels(p.units,p.dpi),items=rulerTicks(len,origin,scale,factor,vertical?canvas.height:canvas.width);
   for(const t of items){
     const pos=(Math.floor(t.position*dpr)+.5)/dpr,depth=t.major?6:3;
     ctx.globalAlpha=(t.inDocument?1:.6)*(t.major?.85:.6);ctx.beginPath();
     if(vertical){ctx.moveTo(size-depth-1,pos);ctx.lineTo(size-1,pos);}else{ctx.moveTo(pos,size-depth-1);ctx.lineTo(pos,size-1);}ctx.stroke();
     if(!t.major)continue;
     const label=String(Number(t.value.toPrecision(8))),width=ctx.measureText(label).width,start=pos+4;
     // Omit partially clipped labels instead of showing truncated digits at the ends.
     if(start<1||start+width>len-14)continue;
     ctx.globalAlpha=t.inDocument?1:.72;
     if(vertical){ctx.save();ctx.translate(6,start+width);ctx.rotate(-Math.PI/2);ctx.fillText(label,0,0);ctx.restore();}
     else ctx.fillText(label,start,6);
   }
   ctx.globalAlpha=1;
 }

 function draw(){frame=0;const p=getPrefs(),hidden=workspace.hidden||workspace.classList.contains('studio-canvas-only'),raw=board.getBoundingClientRect(),overlay=getOverlayInsets(),r={left:raw.left+overlay.left,top:raw.top,width:Math.max(0,board.clientWidth-overlay.left-overlay.right),height:Math.max(0,board.clientHeight-(overlay.bottom||0))},v=viewport.getBoundingClientRect(),a=wrap.getBoundingClientRect(),scale=a.width/Math.max(1,canvas.width);const ruler=p.rulers&&!hidden&&r.width>RULER_SIZE+1&&r.height>RULER_SIZE+1;top.hidden=left.hidden=corner.hidden=!ruler;grid.hidden=hidden||!p.pixelGrid||scale*100<p.gridThreshold;lines.hidden=hidden||!p.guides;grid.style.backgroundSize=scale+'px '+scale+'px';grid.style.setProperty('--pixel-line',p.gridColor);grid.style.opacity=p.gridOpacity/100;lines.replaceChildren();const list=drag?drag.preview:getGuides();if(p.guides&&!hidden)for(const g of list){const max=g.axis==='x'?canvas.width:canvas.height;if(g.value<0||g.value>max)continue;const line=el('div','studio-guide-line '+g.axis);line.style[g.axis==='x'?'left':'top']=g.value/max*100+'%';line.style.borderColor=p.guideColor;lines.append(line);}if(!ruler||!Number.isFinite(scale)||scale<=0)return;const x=r.left-v.left,y=r.top-v.top;Object.assign(top.style,{left:x+RULER_SIZE+'px',top:y+'px',width:r.width-RULER_SIZE+'px'});Object.assign(left.style,{left:x+'px',top:y+RULER_SIZE+'px',height:r.height-RULER_SIZE+'px'});Object.assign(corner.style,{left:x+'px',top:y+'px'});corner.textContent=p.units;ticks(tc,false,r.width-RULER_SIZE,a.left-r.left-RULER_SIZE,scale,p);ticks(lc,true,r.height-RULER_SIZE,a.top-r.top-RULER_SIZE,scale,p);for(const n of [top,left])for(const b of n.querySelectorAll('.studio-guide-marker'))b.remove();if(p.guides&&!drag)for(const [index,g] of list.entries()){const rail=g.axis==='x'?top:left,b=el('button','studio-guide-marker');b.type='button';const pos=g.axis==='x'?a.left-r.left-RULER_SIZE+g.value*scale:a.top-r.top-RULER_SIZE+g.value*scale;if(pos<0||pos>(g.axis==='x'?r.width:r.height)-RULER_SIZE)continue;b.style[g.axis==='x'?'left':'top']=pos+'px';b.style.background=p.guideColor;b.title=(g.axis==='x'?'Vertical':'Horizontal')+' guide: '+Math.round(g.value*100)/100+' px · drag to move or drag outside to remove';b.setAttribute('aria-label',b.title);b.dataset.guideIndex=index;b.disabled=p.guideLocked;rail.append(b);b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();openMenu(e,g.axis,index);};b.onkeydown=e=>{if(!canEdit()||p.guideLocked)return;if(['Delete','Backspace'].includes(e.key)){e.preventDefault();e.stopPropagation();changeGuides(getGuides().filter((_,i)=>i!==index));}};}}
 function position(e,axis){const a=wrap.getBoundingClientRect();return Math.round((axis==='x'?(e.clientX-a.left)*canvas.width/a.width:(e.clientY-a.top)*canvas.height/a.height)*100)/100;}
 function closeMenu(){menu.hidden=true;menu.replaceChildren();badge.hidden=true;}
 function add(axis,value){const list=getGuides();if(list.length>=200)return status('Maximum 200 guides per document.');if(!list.some(g=>g.axis===axis&&Math.abs(g.value-value)<.011))changeGuides([...list,{axis,value}]);}
 function openMenu(e,axis,index=-1){
  if(!canEdit()||getPrefs().guideLocked)return;closeMenu();
  const size=axis==='x'?canvas.width:canvas.height,heading=axis==='x'?'Vertical guides':'Horizontal guides',here=placementPosition(position(e,axis),size,wrap.clientWidth/canvas.width,[],e.altKey),list=getGuides(),target=list[index];
  const presets=[[2,'Center · 50%'],[3,'Thirds · 33⅓%, 66⅔%'],[4,'Quarters · 25%, 50%, 75%']];
  const actions=new Map(),items=[{type:'heading',label:heading,enabled:false}];
  const item=(id,label,fn,enabled=true,checked)=>{actions.set(id,fn);items.push(menuAction(id,label,enabled,checked));};
  if(target)item('remove','Remove guide',()=>changeGuides(getGuides().filter(g=>g.axis!==target.axis||Math.abs(g.value-target.value)>=.011)));
  const hereActive=list.some(g=>g.axis===axis&&Math.abs(g.value-here)<.011);
  item('here','Guide here',()=>{const current=getGuides();if(current.some(g=>g.axis===axis&&Math.abs(g.value-here)<.011))changeGuides(current.filter(g=>g.axis!==axis||Math.abs(g.value-here)>=.011));else add(axis,here);},hereActive||list.length<200,hereActive);
  items.push({type:'separator'});
  for(const [parts,label] of presets){const active=guidePresetActive(list,axis,size,parts);const missing=guidePresetValues(size,parts).filter(v=>!list.some(g=>g.axis===axis&&Math.abs(g.value-v)<.011)).length;item('preset-'+parts,label,()=>changeGuides(toggleGuidePreset(getGuides(),axis,size,parts)),active||list.length+missing<=200,active);}
  items.push({type:'separator'});item('clear','Clear '+heading.toLowerCase(),()=>changeGuides(getGuides().filter(g=>g.axis!==axis)),list.some(g=>g.axis===axis));
  const run=id=>{closeMenu();if(canEdit()&&!getPrefs().guideLocked&&items.some(i=>i.id===id&&i.enabled))actions.get(id)?.();};
  const fallback=()=>{for(const i of items){if(i.type==='heading'){const h=el('small','');h.textContent=i.label;menu.append(h);}else if(i.type==='separator'){const sep=el('div','');sep.setAttribute('role','separator');menu.append(sep);}else{const b=el('button','');b.type='button';b.setAttribute('role',i.type==='checkbox'?'menuitemcheckbox':'menuitem');if(i.type==='checkbox')b.setAttribute('aria-checked',String(i.checked));b.textContent=i.label;b.disabled=!i.enabled;b.onclick=()=>run(i.id);menu.append(b);}}menu.hidden=false;menu.style.left=Math.max(4,Math.min(e.clientX,innerWidth-menu.offsetWidth-4))+'px';menu.style.top=Math.max(4,Math.min(e.clientY,innerHeight-menu.offsetHeight-4))+'px';menu.querySelector('button:not(:disabled)')?.focus({preventScroll:true});};
  if(!presentNativeMenu(api,{x:e.clientX,y:e.clientY,items,onSelect:run,onFallback:fallback}))fallback();
 }
 document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!menu.contains(e.target))closeMenu();},true);menu.addEventListener('keydown',e=>{const buttons=[...menu.querySelectorAll('button:not(:disabled)')],i=buttons.indexOf(document.activeElement);if(e.key==='Escape'){e.preventDefault();closeMenu();workspace.focus();}else if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();buttons[(i+(e.key==='ArrowDown'?1:buttons.length-1))%buttons.length]?.focus();}});
 function start(e){const p=getPrefs();if(e.button!==0||p.guideLocked||!canEdit())return;const marker=e.target.closest('.studio-guide-marker'),index=marker?Number(marker.dataset.guideIndex):-1,original=getGuides();if(index<0&&original.length>=200){status('Maximum 200 guides per document.');return;}e.preventDefault();e.stopPropagation();const axis=index>=0?original[index].axis:e.currentTarget===top?'x':'y';drag={axis,index,original,preview:original,pointer:e.pointerId,startX:e.clientX,startY:e.clientY,moved:false};try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}move(e);}
 function move(e){if(!drag||e.pointerId!==drag.pointer)return;if(!drag.moved&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<3)return;drag.moved=true;const raw=position(e,drag.axis),max=drag.axis==='x'?canvas.width:canvas.height,next=drag.original.slice(),value=placementPosition(raw,max,wrap.clientWidth/canvas.width,next.filter((g,i)=>g.axis===drag.axis&&i!==drag.index).map(g=>g.value),e.altKey);const a=wrap.getBoundingClientRect(),b=board.getBoundingClientRect(),inside=raw>=0&&raw<=max&&e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom;if(drag.index>=0){if(inside&&value>=0&&value<=max)next[drag.index]={axis:drag.axis,value};else next.splice(drag.index,1);}else if(inside&&value>=0&&value<=max)next.push({axis:drag.axis,value});drag.preview=next;badge.hidden=!inside;if(inside){badge.textContent=Number(value.toFixed(2))+' px · '+Number((value/max*100).toFixed(1))+'%';badge.style.left=Math.min(innerWidth-110,e.clientX+12)+'px';badge.style.top=Math.max(4,e.clientY-30)+'px';}schedule();}
 function end(e){if(!drag||e.pointerId!==drag.pointer)return;move(e);const next=drag.preview;drag=null;badge.hidden=true;if(canEdit()&&!getPrefs().guideLocked&&JSON.stringify(next)!==JSON.stringify(getGuides()))changeGuides(next);schedule();}
 for(const rail of [top,left]){rail.onpointerdown=start;rail.onlostpointercapture=e=>{if(drag?.pointer===e.pointerId)cancel();};rail.oncontextmenu=e=>{e.preventDefault();if(!e.target.closest('.studio-guide-marker'))openMenu(e,rail===top?'y':'x');};rail.ondblclick=e=>{if(!canEdit()||getPrefs().guideLocked||e.target.closest('.studio-guide-marker'))return;const axis=rail===top?'y':'x',size=axis==='x'?canvas.width:canvas.height;add(axis,placementPosition(position(e,axis),size,wrap.clientWidth/canvas.width,[],e.altKey));};rail.title='Drag onto canvas to add guide · double-click or right-click for exact placement · '+shortcutLabels().alternate+' bypasses snapping';}function cancel(){drag=null;badge.hidden=true;schedule();}window.addEventListener('pointermove',move,true);window.addEventListener('pointerup',end,true);window.addEventListener('pointercancel',e=>{if(drag?.pointer===e.pointerId)cancel();},true);window.addEventListener('blur',cancel);window.addEventListener('keydown',e=>{if(drag&&e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel();}},true);board.addEventListener('scroll',schedule,{passive:true});const resize=new ResizeObserver(schedule);for(const n of [board,wrap,viewport])resize.observe(n);const themeObserver=new MutationObserver(schedule);themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-platform']});return {layout:schedule,closeMenu};
}
