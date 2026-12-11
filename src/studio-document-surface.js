import {tileRegions} from './studio-tile-render.js';
export function displaySize(w,h,maxEdge=2048,maxPixels=4_000_000){const scale=Math.min(1,maxEdge/Math.max(w,h),Math.sqrt(maxPixels/(w*h)));return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))};}
export function viewportTiles(w,h,region,edge=512){const left=Math.max(0,Math.floor(region.x/edge)*edge),top=Math.max(0,Math.floor(region.y/edge)*edge),right=Math.min(w,Math.ceil((region.x+region.w)/edge)*edge),bottom=Math.min(h,Math.ceil((region.y+region.h)/edge)*edge);if(right<=left||bottom<=top)return [];return Array.from(tileRegions(right-left,bottom-top,edge,0),t=>({x:left+t.x,y:top+t.y,w:t.w,h:t.h}));}
export function createDocumentSurface({canvas,wrap,board,size,renderer,threshold=16_000_000,edge=512,maxVisible=64}){
 const make=()=>document.createElement('canvas'),scratch=make(),details=document.createElement('div');details.className='studio-document-tiles';details.setAttribute('aria-hidden','true');canvas.after(details);
 let snapshot=[],generation=0,visible=new Map(),scheduled=0,halo=96;
 const large=()=>size.width*size.height>threshold;
 function resize(c,w,h){if(c.width!==w||c.height!==h){c.width=w;c.height=h;}return c.getContext('2d');}
 function clearDetails(){canvas.style.opacity='';for(const c of visible.values()){c.remove();c.width=c.height=1;}visible.clear();}
 function paintTile(c,t){const ctx=resize(c,t.w,t.h);renderer.renderTile(snapshot,ctx,t,halo);return c;}
 function copyTo(target,dx=0,dy=0,dw=size.width,dh=size.height){const w=size.width,h=size.height;if(!large()){target.drawImage(canvas,dx,dy,dw,dh);return;}for(const t of tileRegions(w,h,edge,0)){paintTile(scratch,t);const x0=Math.round(dx+t.x*dw/w),y0=Math.round(dy+t.y*dh/h),x1=Math.round(dx+(t.x+t.w)*dw/w),y1=Math.round(dy+(t.y+t.h)*dh/h);if(x1>x0&&y1>y0)target.drawImage(scratch,x0,y0,x1-x0,y1-y0);}}
 function updateDetails(){scheduled=0;if(!large()||!wrap.clientWidth||!wrap.clientHeight){clearDetails();return;}
  const a=wrap.getBoundingClientRect(),b=board.getBoundingClientRect(),scale=a.width/size.width,ratio=window.devicePixelRatio||1;if(scale*ratio<=canvas.width/size.width||a.width<=0||a.height<=0){clearDetails();return;}
  const region={x:Math.max(0,(b.left-a.left)/a.width*size.width),y:Math.max(0,(b.top-a.top)/a.height*size.height),w:Math.min(size.width,b.width/a.width*size.width),h:Math.min(size.height,b.height/a.height*size.height)},tiles=viewportTiles(size.width,size.height,region,edge);
  if(tiles.length>maxVisible){clearDetails();return;}
  const needed=new Set(tiles.map(t=>t.x+','+t.y));for(const [k,c] of visible)if(!needed.has(k)){c.remove();c.width=c.height=1;visible.delete(k);}
  for(const t of tiles){const key=t.x+','+t.y;let c=visible.get(key);if(!c){c=make();c.style.cssText='position:absolute;left:'+t.x/size.width*100+'%;top:'+t.y/size.height*100+'%;width:'+t.w/size.width*100+'%;height:'+t.h/size.height*100+'%;';details.append(c);visible.set(key,c);}if(c.dataset.generation!==String(generation)){paintTile(c,t);c.dataset.generation=String(generation);}}canvas.style.opacity=tiles.length?'0':'';
 }
 function schedule(){if(!scheduled)scheduled=requestAnimationFrame(updateDetails);}
 function render(layers){snapshot=layers.slice();generation++;renderer.beginComposition(snapshot);halo=renderer.guardBand(snapshot);if(!large()){resize(canvas,size.width,size.height);renderer.renderComposition(snapshot);clearDetails();details.hidden=true;return;}
  details.hidden=false;const {width,height}=displaySize(size.width,size.height),ctx=resize(canvas,width,height);ctx.clearRect(0,0,width,height);if(!renderer.renderOverview(snapshot,ctx,width,height))copyTo(ctx,0,0,width,height);updateDetails();
 }
 function getImageData(x,y,w,h){if(!large())return canvas.getContext('2d').getImageData(x,y,w,h);if(x<0||y<0||x+w>size.width||y+h>size.height)throw Error('Requested sample outside document.');paintTile(scratch,{x,y,w,h});return scratch.getContext('2d').getImageData(0,0,w,h);}
 function bounds(){let l=size.width,t=size.height,r=-1,b=-1;for(const tile of tileRegions(size.width,size.height,edge,0)){const data=getImageData(tile.x,tile.y,tile.w,tile.h).data;for(let y=0;y<tile.h;y++)for(let x=0;x<tile.w;x++)if(data[(y*tile.w+x)*4+3]){l=Math.min(l,tile.x+x);t=Math.min(t,tile.y+y);r=Math.max(r,tile.x+x);b=Math.max(b,tile.y+y);}}return r<l?null:{x:l,y:t,width:r-l+1,height:b-t+1};}
 function materialize(){if(!large())return canvas;const c=make();c.width=size.width;c.height=size.height;copyTo(c.getContext('2d'));return c;}
 async function withMaterialized(fn){const c=materialize();try{return await fn(c);}finally{if(c!==canvas)c.width=c.height=1;}}
 board.addEventListener('scroll',schedule,{passive:true});return {render,schedule,copyTo,getImageData,bounds,materialize,withMaterialized,large,release(){if(scheduled)cancelAnimationFrame(scheduled);scheduled=0;clearDetails();scratch.width=scratch.height=1;snapshot=[];}};
}
