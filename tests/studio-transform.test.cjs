const test=require('node:test'),assert=require('node:assert/strict');
test('irregular selection splits only selected pixels in its tight bounds',async()=>{
 const {selectionBounds,splitSelectedPixels}=await import('../src/studio-transform.js');
 const mask=Uint8Array.from([0,0,0,0,0,1,0,0,0,1,1,0]);
 const b=selectionBounds(mask,4,3);assert.deepEqual(b,{x:1,y:1,w:2,h:2});
 const src=Uint8ClampedArray.from([255,0,0,255,0,255,0,255,0,0,255,255,255,255,0,128]);
 const {selected,remaining}=splitSelectedPixels(src,mask,4,b);
 assert.deepEqual([...selected],[255,0,0,255,0,0,0,0,0,0,255,255,255,255,0,128]);
 assert.deepEqual([...remaining],[0,0,0,0,0,255,0,255,0,0,0,0,0,0,0,0]);
 assert.equal(src[3],255);assert.equal(selectionBounds(new Uint8Array(12),4,3),null);
});
test('distort extends outside source without invalid stored coordinates; skew and perspective constrain opposite corners',async()=>{
 const {quad,moveTransformPoint,normalizeTransformWarp}=await import('../src/studio-transform.js');
 const {validWarp}=await import('../src/studio-warp.js');
 const q=quad(),d=moveTransformPoint(q,0,[-.25,-.2],'distort');assert.deepEqual(d.points[0],[-.25,-.2]);const bounds=normalizeTransformWarp(d);assert.ok(validWarp(bounds.warp));assert.equal(bounds.x,-.25);assert.equal(bounds.w,1.25);
 const skew=moveTransformPoint(q,0,[.2,0],'skew');assert.deepEqual(skew.points,[[.2,0],[1.2,0],[1,1],[0,1]]);
 const perspective=moveTransformPoint(q,0,[.2,0],'perspective');assert.deepEqual(perspective.points,[[.2,0],[.8,0],[1,1],[0,1]]);
 assert.equal(moveTransformPoint(q,0,[1.2,1.2],'distort'),null);
});
test('mesh presets and density changes preserve valid expanded geometry',async()=>{
 const {quad,moveTransformPoint,normalizeTransformWarp,meshFromQuad,resampleTransformMesh,presetMesh}=await import('../src/studio-transform.js');
 const q=moveTransformPoint(quad(),0,[.1,.1],'distort'),m=meshFromQuad(q,5);assert.ok(m);assert.equal(m.points.length,25);assert.ok(normalizeTransformWarp(m));assert.ok(resampleTransformMesh(m,7));
 for(const kind of ['arc','flag','bulge'])for(const amount of [-100,30,100]){const m=presetMesh(5,kind,amount);assert.ok(m,kind);assert.ok(normalizeTransformWarp(m));}
});
