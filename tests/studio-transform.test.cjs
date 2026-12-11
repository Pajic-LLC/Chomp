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

test('destination tile warp matches whole raster sampling',async()=>{const {identityWarp,applyWarp,createWarpSampler}=await import('../src/studio-warp.js');const {tileRegions}=await import('../src/studio-tile-render.js');const w=41,h=33,source=Uint8ClampedArray.from({length:w*h*4},(_,i)=>(i*17)%256);for(const mode of ['mesh','perspective']){const warp=identityWarp(mode);if(mode==='mesh')warp.points[4]=[.55,.45];else warp.points[0]=[.12,.1];const expected=source.slice();applyWarp(expected,w,h,warp);const actual=new Uint8ClampedArray(source.length),sample=createWarpSampler(warp,w,h);for(const tile of tileRegions(w,h,13,0)){const data=new Uint8ClampedArray(tile.w*tile.h*4);sample(source,data,tile);for(let y=0;y<tile.h;y++)actual.set(data.subarray(y*tile.w*4,(y+1)*tile.w*4),((tile.y+y)*w+tile.x)*4);}let max=0;for(let i=0;i<actual.length;i++)max=Math.max(max,Math.abs(actual[i]-expected[i]));assert.ok(max<=1,mode+' seam difference '+max);}});

test('pivot rotation and grouped uniform transforms preserve relative world geometry',async()=>{
 const {frameWorld,holdPivot,layerFrame,transformLayerSet}=await import('../src/studio-transform.js');
 const a={type:'rect',x:10,y:20,w:40,h:20,rotation:30},b={type:'path',x:100,y:30,w:50,h:50,rotation:10},f=layerFrame([a,b]),pivot=[.1,.7],to=holdPivot(f,{...f,w:f.w*2,h:f.h*2,rotation:90},pivot);
 assert.ok(Math.hypot(...frameWorld(f,pivot).map((v,i)=>v-frameWorld(to,pivot)[i]))<1e-8);
 const next=transformLayerSet([a,b],f,to);assert.equal(next[0].rotation,120);assert.equal(next[1].w,100);
 const distance=ls=>Math.hypot(ls[0].x+ls[0].w/2-ls[1].x-ls[1].w/2,ls[0].y+ls[0].h/2-ls[1].y-ls[1].h/2);
 assert.ok(Math.abs(distance(next)-distance([a,b])*2)<1e-8);const stretched={...f,w:f.w*2},members=transformLayerSet([a,b],f,stretched);for(let i=0;i<2;i++)for(const p of [[0,0],[1,0],[1,1],[0,1]]){const q=frameWorld([a,b][i],p),actual=frameWorld(members[i],p);assert.ok(Math.hypot(actual[0]-(f.x+2*(q[0]-f.x)),actual[1]-q[1])<1e-8);}
});
test('selection boundary translates or mirrors mask without modifying its source',async()=>{
 const {transformSelectionMask}=await import('../src/studio-transform.js');const layer={x:0,y:0,w:4,h:3},from={x:0,y:0,w:2,h:2},mask=Uint8Array.from([1,1,0,0,1,0,0,0,0,0,0,0]);
 const before=mask.slice(),shift=transformSelectionMask(mask,4,3,layer,from,{...from,x:1,y:1});assert.deepEqual([...shift],[0,0,0,0,0,1,1,0,0,1,0,0]);assert.deepEqual(mask,before);
 const mirror=transformSelectionMask(mask,4,3,layer,from,{...from,flipX:true});assert.deepEqual([...mirror],[1,1,0,0,0,1,0,0,0,0,0,0]);
});
test('custom mesh density and Bezier tangent controls preserve knot and derivative continuity',async()=>{
 const {identityWarp,validWarp,compileSurface,evalSurface}=await import('../src/studio-warp.js');const {setMeshTangent,normalizeTransformWarp,resampleTransformMesh}=await import('../src/studio-transform.js');
 for(let n=2;n<=12;n++)assert.ok(validWarp(identityWarp('mesh',n)));
 const w=setMeshTangent(identityWarp('mesh',5),12,0,[.6,.52]);assert.ok(w);const s=compileSurface(w.points,5,w.tangents),a=evalSurface(s,.5,.5);
 assert.ok(Math.abs(a[0]-.5)<1e-9&&Math.abs(a[1]-.5)<1e-9);assert.ok(Math.abs(a[2]-1.2)<1e-9&&Math.abs(a[4]-.24)<1e-9);
 const l=evalSurface(s,.5-1e-7,.52),r=evalSurface(s,.5+1e-7,.52);for(let k=0;k<6;k++)assert.ok(Math.abs(l[k]-r[k])<1e-4);
 assert.ok(normalizeTransformWarp(resampleTransformMesh(w,9)));
});
test('vector deformation retains cubic geometry and closed subpaths',async()=>{
 const {identityWarp}=await import('../src/studio-warp.js');const {deformVectorPath,presetMesh}=await import('../src/studio-transform.js');const {parseVectorPath}=await import('../src/vector-path.js');
 const d='M0 0C20 10 70 80 100 100L0 100Z';assert.equal(deformVectorPath(d,100,100,identityWarp('perspective')),d);
 const w=identityWarp('perspective');w.points[0]=[.1,.2];const p=parseVectorPath(deformVectorPath(d,100,100,w));assert.deepEqual(p[0].values,[10,20]);assert.equal(p.at(-1).type,'Z');assert.ok(p.some(c=>c.type==='C'));
 assert.equal(parseVectorPath(deformVectorPath(d,100,100,presetMesh(5,'arc',40))).at(-1).type,'Z');
});
test('bounded source tile cache matches full-buffer premultiplied interpolation across tile boundaries',async()=>{
 const {createTilePixelSampler}=await import('../src/studio-tile-render.js');const {samplePremultiplied}=await import('../src/studio-filter-effects.js');const w=19,h=13,src=Uint8ClampedArray.from({length:w*h*4},(_,i)=>i*17%256);
 const reader=createTilePixelSampler(w,h,(x,y,tw,th)=>{const a=new Uint8ClampedArray(tw*th*4);for(let j=0;j<th;j++)a.set(src.subarray(((y+j)*w+x)*4,((y+j)*w+x+tw)*4),j*tw*4);return a;},{edge:4,maxTiles:3});
 for(let y=.3;y<h;y+=.7)for(let x=.6;x<w;x+=.8){const a=new Uint8ClampedArray(4),b=new Uint8ClampedArray(4);reader.sample(x,y,a);samplePremultiplied(src,w,h,x,y,b);assert.deepEqual(a,b);assert.ok(reader.size<=3);}
});

test('rectangular mesh retains separate axis derivatives and survives resampling',async()=>{const {identityWarp,validWarp,warpRows,warpSize,compileSurface,evalSurface,warpGridLines}=await import('../src/studio-warp.js');const {resampleTransformMesh,setMeshTangent}=await import('../src/studio-transform.js');const m=identityWarp('mesh',4,7);assert.equal(m.points.length,28);assert.ok(validWarp(m));assert.equal(warpGridLines(m).length,11);const p=evalSurface(compileSurface(m.points,4,undefined,7),.31,.62);assert.ok(Math.abs(p[0]-.31)<1e-8&&Math.abs(p[1]-.62)<1e-8&&Math.abs(p[2]-1)<1e-8&&Math.abs(p[5]-1)<1e-8);const n=resampleTransformMesh(m,7,4);assert.ok(validWarp(n));assert.equal(warpSize(n),7);assert.equal(warpRows(n),4);assert.equal(n.points.length,28);assert.ok(setMeshTangent(m,13,0,[m.points[13][0]+.1,m.points[13][1]+.01]));});
