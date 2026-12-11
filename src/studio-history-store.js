import {tileRegions} from './studio-tile-render.js';
// Lossless, local, session-scoped raster archive. Only history-only images
// may be evicted. Never replace a bitmap until the IndexedDB write commits.
export const residentPixels=images=>[...images.values()].reduce((n,im)=>n+(im.archived?0:im.width*im.height),0);
export function rasterIds(layers){return new Set(layers.filter(l=>l.type==='image').map(l=>l.image));}
export function createHistoryStore({database=()=>indexedDB,makeKey=()=>crypto.randomUUID(),encode=async image=>{
 const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;canvas.getContext('2d').drawImage(image,0,0);
 try{return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('History PNG could not be encoded')),'image/png'));}
 finally{canvas.width=canvas.height=1;}
},decode=blob=>createImageBitmap(blob),tileThreshold=16_000_000,tileEdge=1024}={}){
 let opening;
 const db=()=>opening??=(new Promise((resolve,reject)=>{const req=database().open('ChompRasterHistory',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('rasters'))req.result.createObjectStore('rasters');};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('Raster history storage unavailable'));})).catch(e=>{opening=null;throw e;});
 async function transact(mode,operation){const connection=await db();return new Promise((resolve,reject)=>{const tx=connection.transaction('rasters',mode),req=operation(tx.objectStore('rasters'));tx.oncomplete=()=>resolve(req.result);tx.onerror=tx.onabort=()=>reject(tx.error||req.error||Error('Raster archive transaction failed'));});}
 const remove=key=>transact('readwrite',s=>s.delete(key));
 async function archive(image){
  let payload;
  if(image.width*image.height>tileThreshold){
   const tiles=[],scratch=document.createElement('canvas');
   try{for(const t of tileRegions(image.width,image.height,tileEdge,0)){scratch.width=t.w;scratch.height=t.h;scratch.getContext('2d').drawImage(image,t.x,t.y,t.w,t.h,0,0,t.w,t.h);const blob=await encode(scratch);if(!blob?.size)throw Error('Raster history tile encoding failed.');tiles.push({x:t.x,y:t.y,w:t.w,h:t.h,blob});}}finally{scratch.width=scratch.height=1;}
   payload={tiles,width:image.width,height:image.height};
  }else{const blob=await encode(image);if(!blob?.size)throw Error('Raster history encoding failed.');payload={blob};}
  const key=makeKey();await transact('readwrite',s=>s.add({...payload,created:Date.now()},key));
  return {archived:true,key,width:image.width,height:image.height,close(){remove(key).catch(()=>{});}};
 }
 async function itemFor(entry){const item=await transact('readonly',s=>s.get(entry.key));if(!item?.blob&&!item?.tiles)throw Error('An archived undo image is unavailable. Current document preserved.');return item;}
 async function assemble(entry,item){if(item.width!==entry.width||item.height!==entry.height)throw Error('Archived undo dimensions do not match. Current document preserved.');const c=document.createElement('canvas');c.width=entry.width;c.height=entry.height;const ctx=c.getContext('2d');try{let count=0;for(const t of item.tiles){const im=await decode(t.blob);try{if(im.width!==t.w||im.height!==t.h||t.x<0||t.y<0||t.x+t.w>c.width||t.y+t.h>c.height)throw Error('Archived undo tile dimensions do not match.');ctx.drawImage(im,t.x,t.y);count+=t.w*t.h;}finally{im.close?.();}}if(count!==c.width*c.height)throw Error('Incomplete archived undo image.');return c;}catch(error){c.width=c.height=1;throw error;}}
 async function read(entry){const item=await itemFor(entry);if(item.blob)return item.blob;const c=await assemble(entry,item);try{return await encode(c);}finally{c.width=c.height=1;}}
 async function hydrate(entry){const item=await itemFor(entry);let im;if(item.blob)im=await decode(item.blob);else{const c=await assemble(entry,item);try{im=await createImageBitmap(c);}finally{c.width=c.height=1;}}if(im.width!==entry.width||im.height!==entry.height){im.close?.();throw Error('Archived undo dimensions do not match. Current document preserved.');}return im;}
 async function sweep(now=Date.now()){
  const connection=await db();await new Promise((resolve,reject)=>{const tx=connection.transaction('rasters','readwrite'),req=tx.objectStore('rasters').openCursor();
   req.onsuccess=()=>{const cursor=req.result;if(!cursor)return;if(cursor.value.created<now-7*86400000)cursor.delete();cursor.continue();};tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error);});
 }
 return {archive,read,hydrate,sweep};
}
// A history snapshot must be fully restored before changing the live layers.
export async function hydrateSnapshot(images,ids,store){
 const staged=new Map();try{for(const id of ids){const entry=images.get(id);if(!entry)throw Error('Missing undo image. Current document preserved.');if(entry.archived)staged.set(id,{entry,image:await store.hydrate(entry)});}
  for(const [id,{entry}] of staged)if(images.get(id)!==entry)throw Error('Undo image changed during restoration.');
  for(const [id,{entry,image}] of staged){images.set(id,image);entry.close();}staged.clear();
 }finally{for(const {image} of staged.values())image.close?.();}
}
