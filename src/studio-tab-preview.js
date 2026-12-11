// One portal for the tab strip; never put the popout inside its clipped scroller.
export function mountTabPreview(bar,{getPreview,canShow=()=>true,delay=350}){
 const card=document.createElement('div');card.className='studio-tab-hover-preview';card.hidden=true;card.setAttribute('aria-hidden','true');
 const picture=document.createElement('div');picture.className='studio-tab-hover-artwork';
 const image=document.createElement('img');image.alt='';image.draggable=false;picture.append(image);
 const title=document.createElement('div');title.className='studio-tab-hover-title';
 const meta=document.createElement('div');meta.className='studio-tab-hover-meta';
 card.append(picture,title,meta);document.body.append(card);
 let target=null,timer=0,visible=false;
 const clear=()=>{clearTimeout(timer);timer=0;};
 function hide(){clear();target=null;visible=false;card.hidden=true;image.removeAttribute('src');}
 function allowed(row){return row?.isConnected&&bar.contains(row)&&!bar.inert&&!bar.classList.contains('is-reordering')&&bar.getClientRects().length>0&&canShow();}
 function position(){if(!allowed(target)){hide();return;}const r=target.getBoundingClientRect(),strip=bar.getBoundingClientRect(),w=card.offsetWidth,h=card.offsetHeight,pad=8;
  if(r.right<=strip.left||r.left>=strip.right||r.bottom<=0||r.top>=innerHeight){hide();return;}
  const center=(Math.max(r.left,strip.left)+Math.min(r.right,strip.right))/2;
  card.style.left=Math.max(pad,Math.min(innerWidth-w-pad,center-w/2))+'px';
  const below=r.bottom+7;card.style.top=(below+h<=innerHeight-pad?below:Math.max(pad,r.top-h-7))+'px';
 }
 function refresh(){if(!visible)return;if(!allowed(target)){hide();return;}const data=getPreview(Number(target.dataset.tabIndex));if(!data){hide();return;}
  if(data.src){if(image.getAttribute('src')!==data.src)image.src=data.src;}else image.removeAttribute('src');
  title.textContent=data.name||'Untitled';meta.textContent=[data.width&&data.height?data.width+' × '+data.height+' px':'',data.dirty?'Unsaved changes':''].filter(Boolean).join(' · ');position();
 }
 function schedule(row){if(target===row)return;hide();if(!allowed(row))return;target=row;timer=setTimeout(()=>{timer=0;if(!allowed(row)||target!==row){hide();return;}card.hidden=false;visible=true;refresh();},delay);}
 bar.addEventListener('pointerover',e=>{if(e.pointerType==='touch'||e.buttons)return;const button=e.target.closest('.studio-tab-select');if(button)schedule(button.closest('.studio-document-tab'));else hide();});
 bar.addEventListener('pointerout',e=>{const button=e.target.closest('.studio-tab-select');if(button&&!button.contains(e.relatedTarget))hide();});
 bar.addEventListener('pointerdown',hide,true);bar.addEventListener('scroll',hide,{passive:true});
 bar.addEventListener('focusin',e=>{if(e.target.matches('.studio-tab-select:focus-visible'))schedule(e.target.closest('.studio-document-tab'));});
 bar.addEventListener('focusout',hide);
 document.addEventListener('pointerdown',hide,true);window.addEventListener('resize',hide);window.addEventListener('blur',hide);
 window.addEventListener('keydown',e=>{if(e.key==='Escape')hide();},true);
 const observer=new MutationObserver(()=>{if(target&&!allowed(target))hide();});observer.observe(bar,{childList:true,attributes:true,attributeFilter:['class','inert']});
 return {hide,refresh,get activeIndex(){return visible&&target?Number(target.dataset.tabIndex):null;}};
}
