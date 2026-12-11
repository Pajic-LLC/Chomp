// The select owns the committed value. A DOM-only menu provides reversible
// artwork previews without allowing an independent native overlay to repaint it.
let opened=null;
const blendSections=[['pass-through','source-over'],['darken','multiply','color-burn'],['lighten','screen','color-dodge'],['overlay','soft-light','hard-light'],['difference','exclusion'],['hue','saturation','color','luminosity']];
export function closePreviewPicker(){opened?.();}
export function mountPreviewPicker(select,{font=false,preview=()=>{},restore=()=>{},onOpen=()=>{}}={}){
 function show(){
  if(select.disabled)return;closePreviewPicker();onOpen();
  const pop=document.createElement('div');pop.className='studio-preview-picker';pop.dataset.pickerKind=font?'font':'blend';pop.setAttribute('role','dialog');pop.setAttribute('aria-label',font?'Fonts':'Blend modes');
  const list=document.createElement('div');list.className='studio-preview-picker-list';list.setAttribute('role','listbox');list.setAttribute('aria-label',font?'Font families':'Blend modes');
  let filter=null,frame=0,pending=null,closed=false,observer=null,previewed=false;const previousFocus=document.activeElement;
  const rows=()=>[...list.querySelectorAll('[role=option]')];
  function queue(value){if(pending===value&&previewed)return;pending=value;if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(!closed){previewed=true;preview(pending);}});}
  function resetPreview(){cancelAnimationFrame(frame);frame=0;pending=null;if(previewed){previewed=false;restore();}}
  function close(value,returnFocus=true){
   if(closed)return;closed=true;observer?.disconnect();const hadFocus=pop.contains(document.activeElement);
   resetPreview();pop.remove();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',keys,true);window.removeEventListener('resize',dismiss);window.removeEventListener('scroll',scroll,true);select.setAttribute('aria-expanded','false');opened=null;
   if(value!==undefined&&select.value!==value){select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));}
   if(returnFocus&&(hadFocus||previousFocus===select)&&select.isConnected)select.focus({preventScroll:true});
  }
  function outside(e){if(!pop.contains(e.target)&&e.target!==select)close(undefined,false);}
  function dismiss(){close(undefined,false);}
  function scroll(e){if(!pop.contains(e.target))dismiss();}
  function keys(e){
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return;}
   if(e.key==='Tab'){close();return;}
   if(!['ArrowDown','ArrowUp','Home','End','Enter'].includes(e.key))return;
   const options=rows(),i=options.indexOf(document.activeElement);
   if(!options.length)return;
   if((e.key==='Home'||e.key==='End')&&document.activeElement===filter)return;
   if(e.key==='Enter'&&i<0){e.preventDefault();if(options.length===1)options[0].click();return;}
   e.preventDefault();e.stopPropagation();
   if(e.key==='Enter'){options[i].click();return;}
   const next=e.key==='Home'?0:e.key==='End'?options.length-1:i<0?(e.key==='ArrowUp'?options.length-1:0):Math.max(0,Math.min(options.length-1,i+(e.key==='ArrowDown'?1:-1)));
   options[next].focus({preventScroll:true});options[next].scrollIntoView({block:'nearest'});
  }
  function position(){
   if(closed)return;
   const r=select.getBoundingClientRect(),edge=8,gap=5,availableWidth=Math.max(0,innerWidth-edge*2);
   pop.style.width=Math.min(availableWidth,Math.max(r.width,font?330:214))+'px';
   const below=innerHeight-r.bottom-edge-gap,above=r.top-edge-gap;
   const room=Math.max(below,above),desired=Math.min(font?432:490,innerHeight-edge*2);
   pop.style.maxHeight=Math.min(desired,Math.max(100,room))+'px';
   const box=pop.getBoundingClientRect();
   pop.style.left=Math.max(edge,Math.min(r.left,innerWidth-box.width-edge))+'px';
   pop.style.top=Math.max(edge,Math.min(below>=box.height||below>=above?r.bottom+gap:r.top-gap-box.height,innerHeight-box.height-edge))+'px';
  }
  function rebuild(){
   resetPreview();list.replaceChildren();const search=filter?.value.trim().toLocaleLowerCase()||'';let lastSection=-1;
   for(const opt of select.options){
    if(opt.disabled||!opt.text.toLocaleLowerCase().includes(search))continue;
    if(!font){
     const section=blendSections.findIndex(keys=>keys.includes(opt.value));
     if(lastSection!==-1&&section!==lastSection&&section!==-1){const sep=document.createElement('div');sep.className='studio-preview-picker-divider';sep.setAttribute('role','presentation');list.append(sep);}
     lastSection=section;
    }
    const b=document.createElement('button');b.type='button';b.setAttribute('role','option');b.setAttribute('aria-selected',String(opt.value===select.value));b.dataset.value=opt.value;b.title=opt.text;
    const check=document.createElement('span');check.className='studio-preview-picker-check';check.setAttribute('aria-hidden','true');check.textContent='✓';
    const name=document.createElement('span');name.className='studio-preview-picker-name';name.textContent=opt.text;b.append(check,name);
    if(font){const sample=document.createElement('span');sample.className='studio-preview-picker-sample';sample.setAttribute('aria-hidden','true');sample.style.fontFamily=opt.value;sample.textContent='Aa Bb';b.append(sample);}
    b.onpointerenter=()=>queue(opt.value);b.onfocus=()=>queue(opt.value);b.onclick=()=>close(opt.value);list.append(b);
   }
   if(!rows().length){const empty=document.createElement('p');empty.className='studio-preview-picker-empty';empty.textContent='No matching fonts';list.append(empty);}
   position();
  }
  if(font){filter=document.createElement('input');filter.type='search';filter.placeholder='Search fonts';filter.setAttribute('aria-label','Search fonts');filter.oninput=rebuild;pop.append(filter);}
  pop.append(list);document.body.append(pop);rebuild();observer=new MutationObserver(rebuild);observer.observe(select,{childList:true});
  opened=close;select.setAttribute('aria-expanded','true');document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',keys,true);window.addEventListener('resize',dismiss);window.addEventListener('scroll',scroll,true);
  list.addEventListener('pointerleave',()=>{if(!list.contains(document.activeElement))resetPreview();});
  const selected=list.querySelector('[aria-selected=true]');if(selected){list.scrollTop=Math.max(0,selected.offsetTop-list.offsetTop-list.clientHeight/2+selected.offsetHeight/2);}
  if(filter)filter.focus({preventScroll:true});else if(selected)selected.focus({preventScroll:true});
 }
 select.setAttribute('aria-haspopup','listbox');select.setAttribute('aria-expanded','false');
 select.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();e.stopPropagation();if(select.getAttribute('aria-expanded')==='true')closePreviewPicker();else show();});
 select.addEventListener('keydown',e=>{if(['Enter',' ','ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();e.stopPropagation();show();}});
}
