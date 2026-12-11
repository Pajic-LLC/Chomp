const test=require('node:test'),assert=require('node:assert/strict');
const base={type:'path',name:'Curve',x:0,y:0,w:100,h:100,originalW:100,originalH:100,d:'M0 0C25 10 75 90 100 100',color:'#00aa91',stroke:'#00aa91',strokeWidth:4,noFill:true,opacity:1,lineCap:'round'};
test('compatible vector paths preserve geometry and stroke while merging, including transformed paths',async()=>{
 const {mergeVectorPaths}=await import('../src/studio-vector-merge.js');const {parseVectorPath}=await import('../src/vector-path.js');
 const merged=mergeVectorPaths([base,{...base,x:100,y:100,flipX:true,rotation:180}]);
 assert.equal(merged.type,'path');assert.equal(merged.strokeWidth,4);
 const c=parseVectorPath(merged.d);assert.equal(c.filter(c=>c.type==='M').length,2);assert.equal(c.filter(c=>c.type==='C').length,2);
 assert.deepEqual(c[0].values.map((v,i)=>v+(i?merged.y:merged.x)),[0,0]);
 assert.deepEqual(c[2].values.map((v,i)=>Math.round(v+(i?merged.y:merged.x))),[100,200]);
 assert.equal(merged.originalW,merged.w);
});
test('incompatible visual styles, text, opacity and stretched strokes do not merge destructively',async()=>{
 const {mergeVectorPaths,isVectorLayer}=await import('../src/studio-vector-merge.js');
 for(const change of [{stroke:'#ff0000'},{opacity:.5},{w:110},{type:'text'},{mask:[{}]},{lineDash:'dash'},{noFill:false}])assert.equal(mergeVectorPaths([base,{...base,...change}]),null);
 assert.equal(isVectorLayer({type:'text'}),true);assert.equal(isVectorLayer({type:'image'}),false);
});
test('touching cubic paths weld in either direction and keep control geometry',async()=>{
 const {joinTouchingPaths}=await import('../src/studio-vector-merge.js');
 const out=joinTouchingPaths('M0 0L10 0M20 0C18 2 12 3 10 0M80 80L90 90');
 assert.equal(out.joins,1);assert.equal(out.d,'M0 0L10 0C12 3 18 2 20 0M80 80L90 90');
});
test('gaps, closed paths and ambiguous branches are never automatically bridged',async()=>{
 const {joinTouchingPaths}=await import('../src/studio-vector-merge.js');
 for(const d of ['M0 0L10 0M11 0L20 0','M0 0L10 0ZM0 0L20 0','M0 0L10 0M10 0L20 0M10 0L10 10'])assert.deepEqual(joinTouchingPaths(d),{d,joins:0});
});

test('merged and joined paths remain editable after a CXD save and reopen',async()=>{
 const {mergeVectorPaths,joinTouchingPaths}=await import('../src/studio-vector-merge.js');const {encodeProject,decodeProject}=await import('../src/studio-project.js');const {moveVectorPathPoint}=await import('../src/vector-path.js');
 const layer=mergeVectorPaths([base,{...base,x:100,y:100}]);const joined=joinTouchingPaths(layer.d);assert.equal(joined.joins,1);layer.d=joined.d;
 const p={format:'chomp-cxd',version:2,width:400,height:400,layers:[layer],assets:[],metadata:{},history:[],future:[]};const reopened=decodeProject(encodeProject(p));assert.deepEqual(reopened,p);assert.notEqual(moveVectorPathPoint(reopened.layers[0].d,1,'anchor',50,50),layer.d);
});

test('different stroke colors and widths become one editable compound layer and survive exports and CXD',async()=>{
 const {mergeVectorPaths}=await import('../src/studio-vector-merge.js');const {styledPathParts,pathPartIndex}=await import('../src/studio-path-parts.js');const {encodeProject,decodeProject}=await import('../src/studio-project.js');const {vectorSvg}=await import('../src/studio-export.js');const {vectorPdf}=await import('../src/pdf-export.js');const {moveVectorPathPoint}=await import('../src/vector-path.js');
 const l=mergeVectorPaths([base,{...base,x:100,stroke:'#ff0000',strokeWidth:8}],true);assert.equal(l.type,'path');assert.equal(l.pathStyles.length,2);assert.deepEqual(styledPathParts(l).map(p=>[p.stroke,p.strokeWidth]),[['#00aa91',4],['#ff0000',8]]);assert.equal(pathPartIndex(l.d,3),1);
 l.d=moveVectorPathPoint(l.d,3,'anchor',100,50);const p={format:'chomp-cxd',version:2,width:400,height:400,layers:[l],assets:[],metadata:{},history:[],future:[]};assert.deepEqual(decodeProject(encodeProject(p)),p);assert.match(vectorSvg([l],400,400),/stroke="#ff0000" stroke-width="8"/);assert.ok(vectorPdf([l],400,400).length>100);
});
