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

// Lazily decode source tiles on demand, with a fixed LRU budget. Sampling
// across a tile edge reads both tiles, so interpolation has no seams.
export function createTilePixelSampler(w,h,readTile,{edge=512,maxTiles=16}={}){
 const cache=new Map();let previousKey=-1,previous=null;
 function get(x,y){const tx=Math.floor(x/edge),ty=Math.floor(y/edge),key=ty*Math.ceil(w/edge)+tx;let tile;
  if(key===previousKey)tile=previous;else{tile=cache.get(key);if(tile)cache.delete(key);else{const left=tx*edge,top=ty*edge,tw=Math.min(edge,w-left),th=Math.min(edge,h-top);tile={left,top,w:tw,data:readTile(left,top,tw,th)};}cache.set(key,tile);while(cache.size>maxTiles)cache.delete(cache.keys().next().value);previousKey=key;previous=tile;}
  return [tile.data,((y-tile.top)*tile.w+x-tile.left)*4];
 }
 const sample=(x,y,out,offset=0)=>{x=Math.max(0,Math.min(w-1,x));y=Math.max(0,Math.min(h-1,y));const x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(w-1,x0+1),y1=Math.min(h-1,y0+1),u=x-x0,v=y-y0;
  const [a,ai]=get(x0,y0),[b,bi]=get(x1,y0),[c,ci]=get(x0,y1),[d,di]=get(x1,y1),wa=(1-u)*(1-v)*a[ai+3]/255,wb=u*(1-v)*b[bi+3]/255,wc=(1-u)*v*c[ci+3]/255,wd=u*v*d[di+3]/255,alpha=wa+wb+wc+wd;
  out[offset+3]=alpha*255;for(let k=0;k<3;k++)out[offset+k]=alpha?(a[ai+k]*wa+b[bi+k]*wb+c[ci+k]*wc+d[di+k]*wd)/alpha:0;
 };
 return {sample,get size(){return cache.size;},clear(){cache.clear();previousKey=-1;previous=null;}};
}
export function createImageTileSampler(image,edge=512){const scratch=document.createElement('canvas');scratch.width=scratch.height=edge;const ctx=scratch.getContext('2d',{willReadFrequently:true});const reader=createTilePixelSampler(image.width,image.height,(x,y,w,h)=>{ctx.clearRect(0,0,edge,edge);ctx.drawImage(image,x,y,w,h,0,0,w,h);return ctx.getImageData(0,0,w,h).data;},{edge});return {sample:reader.sample,close(){reader.clear();scratch.width=scratch.height=1;}};}
