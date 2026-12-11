// Document-space tiles with overlapping guard bands. Intermediate compositing
// surfaces are bounded independently of the document's backing canvas.
export function* tileRegions(width,height,edge=1024,halo=96){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||edge<1||halo<0)throw Error('Invalid tile geometry');
 for(let y=0;y<height;y+=edge)for(let x=0;x<width;x+=edge){
  const w=Math.min(edge,width-x),h=Math.min(edge,height-y);
  const left=Math.max(0,x-halo),top=Math.max(0,y-halo),right=Math.min(width,x+w+halo),bottom=Math.min(height,y+h+halo);
  yield {x,y,w,h,region:{x:left,y:top,w:right-left,h:bottom-top},sx:x-left,sy:y-top};
 }
}
// Bound derived surfaces; the source image and layer state remain authoritative.
export function createSurfaceCache(maxPixels=24_000_000,maxEntries=32){
 const entries=new Map();let pixels=0;
 function remove(key){const old=entries.get(key);if(old){pixels-=old.pixels;entries.delete(key);}}
 return {get(key){const entry=entries.get(key);if(!entry)return;entries.delete(key);entries.set(key,entry);return entry.value;},
 set(key,value){remove(key);const n=value.surface.canvas.width*value.surface.canvas.height;if(n>maxPixels)return;
 while(entries.size&&(pixels+n>maxPixels||entries.size>=maxEntries))remove(entries.keys().next().value);
 entries.set(key,{value,pixels:n});pixels+=n;},delete:remove,clear(){entries.clear();pixels=0;},get pixels(){return pixels;},get size(){return entries.size;}};
}
