const {test}=require('node:test');const assert=require('node:assert/strict');
test('editable project validates, round trips and rejects invalid layer data',async()=>{
 const {encodeProject,decodeProject}=await import('../src/studio-project.js');
 const p={format:'chomp-studio',version:1,width:1200,height:800,assets:[],layers:[{type:'rect',name:'Logo',x:0,y:0,w:100,h:100,opacity:1,color:'#abcdef'}]};
 assert.deepEqual(decodeProject(encodeProject(p)),p);
 assert.deepEqual(decodeProject(encodeProject({...p,width:8645,height:8639})),{...p,width:8645,height:8639});assert.throws(()=>encodeProject({...p,width:16385}),/Invalid/);assert.throws(()=>encodeProject({...p,width:16384,height:16384}),/Invalid/);
 assert.throws(()=>encodeProject({...p,layers:[{...p.layers[0],color:'url(evil)'}]}),/Invalid/);
 assert.throws(()=>encodeProject({...p,layers:[{...p.layers[0],type:'image',image:1}]}),/Invalid/);
});

test('affine layers and editable text warp survive CXD; singular transforms are rejected',async()=>{
 const {encodeProject,decodeProject}=await import('../src/studio-project.js');const {identityWarp}=await import('../src/studio-warp.js');const {vectorSvg}=await import('../src/studio-export.js');
 const rect={type:'rect',name:'Shape',x:10,y:20,w:100,h:80,opacity:1,color:'#abcdef',affine:[1.5,.2,.3,.8]};
 const text={type:'text',name:'Text',x:10,y:20,w:100,h:80,opacity:1,color:'#abcdef',text:'Chomp',font:'sans-serif',size:24,textWarpSource:{w:100,h:80},warp:identityWarp('mesh',3,5)};
 const p={format:'chomp-cxd',version:2,width:400,height:400,assets:[],layers:[rect,text],history:[],future:[],metadata:{}};
 assert.deepEqual(decodeProject(encodeProject(p)),p);assert.match(vectorSvg([rect],400,400),/matrix\(1.5 0.2 0.3 0.8 0 0\)/);
 assert.throws(()=>encodeProject({...p,layers:[{...rect,affine:[1,1,1,1]}]}),/Invalid/);
 assert.throws(()=>encodeProject({...p,layers:[{...text,textWarpSource:undefined}]}),/Invalid/);
 const svg=vectorSvg([text],400,400);assert.match(svg,/<text /);assert.match(svg,/<use href=/);assert.doesNotMatch(svg,/<image /);
});
