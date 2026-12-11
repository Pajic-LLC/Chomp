const test=require('node:test'),assert=require('node:assert/strict');
test('independent line endpoints share valid vector geometry and omit closed paths',async()=>{
 const {endpointCapPath}=await import('../src/studio-line-caps.js');const {parseVectorPath}=await import('../src/vector-path.js');
 for(const a of ['butt','round','square','arrow','open-arrow'])for(const b of ['butt','round','square','arrow','open-arrow']){
 const d=endpointCapPath('M10 10C10 10 60 80 90 90',4,a,b);
 if(a==='butt'&&b==='butt')assert.equal(d,'');else assert.ok(parseVectorPath(d).length>2);
 }
 assert.equal(endpointCapPath('M0 0L5 0Z',4,'arrow','arrow'),'');
});
test('endpoint styles survive CXD and both vector exports',async()=>{
 const {encodeProject,decodeProject}=await import('../src/studio-project.js');const {vectorSvg}=await import('../src/studio-export.js');const {vectorPdf}=await import('../src/pdf-export.js');
 const l={type:'path',name:'Arrow',x:0,y:0,w:100,h:100,originalW:100,originalH:100,d:'M20 20L80 80',noFill:true,color:'#123456',stroke:'#123456',strokeWidth:4,opacity:1,startCap:'round',endCap:'arrow',lineDash:'dash'};
 const p={format:'chomp-cxd',version:2,width:100,height:100,assets:[],layers:[l],metadata:{},history:[],future:[]};
 assert.deepEqual(decodeProject(encodeProject(p)),p);const svg=vectorSvg([l],100,100);assert.equal((svg.match(/<path /g)||[]).length,2);
 assert.ok(vectorPdf([l],100,100).length>100);
});
