// Lossless, local, session-scoped raster archive. Only history-only images
// may be evicted. Never replace a bitmap until the IndexedDB write commits.
export const residentPixels=images=>[...images.values()].reduce((n,im)=>n+(im.archived?0:im.width*im.height),0);
export function rasterIds(layers){return new Set(layers.filter(l=>l.type==='image').map(l=>l.image));}
export function createHistoryStore({database=()=>indexedDB,makeKey=()=>crypto.randomUUID(),encode=async image=>{
 const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;canvas.getContext('2d').drawImage(image,0,0);
 try{return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('History PNG could not be encoded')),'image/png'));}
 finally{canvas.width=canvas.height=1;}
},decode=blob=>createImageBitmap(blob)}={}){
 let opening;
 const db=()=>opening??=(new Promise((resolve,reject)=>{const req=database().open('ChompRasterHistory',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('rasters'))req.result.createObjectStore('rasters');};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('Raster history storage unavailable'));})).catch(e=>{opening=null;throw e;});
 async function transact(mode,operation){const connection=await db();return new Promise((resolve,reject)=>{const tx=connection.transaction('rasters',mode),req=operation(tx.objectStore('rasters'));tx.oncomplete=()=>resolve(req.result);tx.onerror=tx.onabort=()=>reject(tx.error||req.error||Error('Raster archive transaction failed'));});}
 const remove=key=>transact('readwrite',s=>s.delete(key));
 async function archive(image){
  const blob=await encode(image);if(!blob||!blob.size)throw Error('Raster history encoding failed.');
  const key=makeKey();await transact('readwrite',s=>s.add({blob,created:Date.now()},key));
  return {archived:true,key,width:image.width,height:image.height,close(){remove(key).catch(()=>{});}};
 }
 async function read(entry){const item=await transact('readonly',s=>s.get(entry.key));if(!item?.blob)throw Error('An archived undo image is unavailable. Current document preserved.');return item.blob;}
 async function hydrate(entry){const im=await decode(await read(entry));if(im.width!==entry.width||im.height!==entry.height){im.close?.();throw Error('Archived undo dimensions do not match. Current document preserved.');}return im;}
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
