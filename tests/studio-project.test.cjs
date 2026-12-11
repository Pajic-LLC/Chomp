const {test}=require('node:test');const assert=require('node:assert/strict');
test('editable project validates, round trips and rejects invalid layer data',async()=>{
 const {encodeProject,decodeProject}=await import('../src/studio-project.js');
 const p={format:'chomp-studio',version:1,width:1200,height:800,assets:[],layers:[{type:'rect',name:'Logo',x:0,y:0,w:100,h:100,opacity:1,color:'#abcdef'}]};
 assert.deepEqual(decodeProject(encodeProject(p)),p);
 assert.deepEqual(decodeProject(encodeProject({...p,width:8645,height:8639})),{...p,width:8645,height:8639});assert.throws(()=>encodeProject({...p,width:16385}),/Invalid/);assert.throws(()=>encodeProject({...p,width:16384,height:16384}),/Invalid/);
 assert.throws(()=>encodeProject({...p,layers:[{...p.layers[0],color:'url(evil)'}]}),/Invalid/);
 assert.throws(()=>encodeProject({...p,layers:[{...p.layers[0],type:'image',image:1}]}),/Invalid/);
});
