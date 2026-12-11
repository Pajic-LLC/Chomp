const test=require('node:test'),assert=require('node:assert/strict');
test('tile regions cover 74.7 MP source exactly once, with bounded scratch surfaces',async()=>{
 const {tileRegions}=await import('../src/studio-tile-render.js');
 const w=8645,h=8639,tiles=[...tileRegions(w,h)];assert.equal(tiles.length,81);
 assert.equal(tiles.reduce((n,t)=>n+t.w*t.h,0),w*h);
 for(const t of tiles){assert.equal(t.region.x+t.sx,t.x);assert.equal(t.region.y+t.sy,t.y);assert.ok(t.sx+t.w<=t.region.w&&t.sy+t.h<=t.region.h);assert.ok(t.region.w<=1216&&t.region.h<=1216);assert.ok(t.region.x+t.region.w<=w&&t.region.y+t.region.h<=h);}
});
test('surface cache is bounded and evicts least recently used derived surfaces',async()=>{
 const {createSurfaceCache}=await import('../src/studio-tile-render.js'),c=createSurfaceCache(100,3),entry=(w,h)=>({surface:{canvas:{width:w,height:h}}});
 c.set('a',entry(5,10));c.set('b',entry(5,10));c.get('a');c.set('c',entry(5,10));assert.equal(c.get('b'),undefined);assert.ok(c.get('a'));assert.equal(c.pixels,100);c.set('d',entry(11,10));assert.equal(c.get('d'),undefined);c.delete('a');assert.equal(c.pixels,50);c.clear();assert.equal(c.pixels,0);
});
test('undo hydration is all-or-nothing; failed disk read does not replace live entries',async()=>{
 const {hydrateSnapshot,residentPixels,rasterIds}=await import('../src/studio-history-store.js');let closed=0,decodedClosed=0;
 const a={archived:true,width:20,height:20,close(){closed++;}},b={...a},live={width:10,height:10},map=new Map([[1,a],[2,b],[3,live]]);
 const hydrate=async entry=>({width:entry.width,height:entry.height,close(){decodedClosed++;}});
 await assert.rejects(hydrateSnapshot(map,new Set([1,2]),{hydrate:entry=>entry===b?Promise.reject(Error('read failed')):hydrate(entry)}),/read failed/);
 assert.equal(map.get(1),a);assert.equal(map.get(2),b);assert.equal(closed,0);assert.equal(decodedClosed,1);assert.equal(residentPixels(map),100);
 await hydrateSnapshot(map,new Set([1,2,3]),{hydrate});assert.equal(closed,2);assert.equal(map.get(3),live);assert.equal(residentPixels(map),900);assert.deepEqual([...rasterIds([{type:'image',image:1},{type:'path'},{type:'image',image:1}])],[1]);
});

test('selection texture regions match whole-image preview across tile edges',async()=>{const {selectionPreview,selectionPreviewRegion}=await import('../src/studio-raster.js');const {tileRegions}=await import('../src/studio-tile-render.js');const w=19,h=13,mask=Uint8Array.from({length:w*h},(_,i)=>i%7!==0?1:0);for(const outline of [false,true]){const expected=selectionPreview(mask,w,h,outline),actual=new Uint8ClampedArray(w*h*4);for(const t of tileRegions(w,h,4,0)){const data=selectionPreviewRegion(mask,w,h,t,outline);for(let y=0;y<t.h;y++)actual.set(data.subarray(y*t.w*4,(y+1)*t.w*4),((t.y+y)*w+t.x)*4);}assert.deepEqual(actual,expected);}});