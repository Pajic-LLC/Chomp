const {test}=require('node:test');const assert=require('node:assert/strict');
test('ICO pack and parse preserves directory, dimensions and PNG bytes',async()=>{
 const {packIco,icoFrames}=await import('../src/ico.js');
 const png=Uint8Array.from([137,80,78,71,13,10,26,10,1,2,3]);
 const bytes=packIco([16,32,256].map(size=>({width:size,height:size,data:png})));
 assert.deepEqual(icoFrames(bytes).map(f=>[f.width,f.height,f.png]),[[16,16,true],[32,32,true],[256,256,true]]);
 assert.deepEqual(icoFrames(bytes)[2].data,png);assert.throws(()=>icoFrames(bytes.slice(0,20)),/directory/);
 const broken=bytes.slice();new DataView(broken.buffer).setUint32(18,99999,true);assert.throws(()=>icoFrames(broken),/frame/);
});
test('export presets preserve web aspect ratio and SVG escapes text',async()=>{
 const {exportDimensions,vectorSvg}=await import('../src/studio-export.js');
 assert.deepEqual(exportDimensions({edge:1600},3200,1200),[1600,600]);
 assert.deepEqual(exportDimensions({width:1080,height:1920},1200,800),[1080,1920]);
 const l={type:'text',x:0,y:0,w:100,h:30,size:24,color:'#ff0000',opacity:1,text:'<script>&'};
 const svg=vectorSvg([l],120,80);assert.match(svg,/&lt;script&gt;&amp;/);assert.doesNotMatch(svg,/<script>/);assert.throws(()=>vectorSvg([{type:'image'}],120,80),/shape/);
});

test('SVG exports reversible vector masks and blend styles',async()=>{
 const {vectorSvg}=await import('../src/studio-export.js');
 const s=vectorSvg([{type:'path',x:0,y:0,w:100,h:100,originalW:100,originalH:100,d:'M0 0L100 0L100 100Z',color:'#ff0000',opacity:1,blend:'multiply',mask:[{size:.2,points:[[.1,.1],[.5,.5]],restore:false}]}],100,100);
 assert.match(s,/<mask id="chomp-mask-0"/);assert.match(s,/mask="url\(#chomp-mask-0\)"/);assert.match(s,/mix-blend-mode:multiply/);assert.match(s,/stroke="black"/);
});

test('mixed SVG retains vector markup beside locally embedded raster artwork',async()=>{const {vectorSvg}=await import('../src/studio-export.js');const s=vectorSvg([{type:'image',opacity:1},{type:'rect',x:0,y:0,w:10,h:10,opacity:1,color:'#ff0000'}],100,100,{rasterLayer:()=> 'data:image/png;base64,AAAA'});assert.match(s,/<image width="100"/);assert.match(s,/<rect width="10"/);assert.throws(()=>vectorSvg([{type:'image',clipToBelow:true}],100,100,{rasterLayer:()=> 'data:image/png;base64,AAAA'}),/clipping/);});

test('SVG retains both pieces of a split clipping base and clipped raster children',async()=>{
 const {vectorSvg}=await import('../src/studio-export.js');const a={type:'rect',x:0,y:0,w:10,h:10,opacity:1,color:'#ff0000'},b={...a,x:20,clipJoinPrevious:true};
 const svg=vectorSvg([a,b,{type:'image',clipToBelow:true,opacity:1}],40,20,{rasterLayer:()=> 'data:image/png;base64,AAAA'});
 const mask=svg.match(/<mask id="chomp-clip-[^"]+"[^>]*>(.*?)<\/mask>/)[1];assert.equal((mask.match(/<rect /g)||[]).length,2);assert.match(svg,/<g mask="url\(#chomp-clip-/);
});
test('warped text SVG uses vector references and bounded geometric error',async()=>{
 const {vectorWarpPatches}=await import('../src/studio-vector-warp-export.js');const {identityWarp}=await import('../src/studio-warp.js');const {vectorSvg}=await import('../src/studio-export.js');
 const warp=identityWarp('perspective');warp.points[0]=[.15,.1];const patches=vectorWarpPatches(warp,160,60,200,80);assert.ok(patches.length>2);assert.ok(patches.every(p=>p.error<=.25));
 const l={type:'text',x:0,y:0,w:200,h:80,opacity:1,color:'#ff0000',size:24,text:'Warp & text',textWarpSource:{w:160,h:60},warp};const svg=vectorSvg([l],200,80);assert.match(svg,/Warp &amp; text/);assert.match(svg,/<use href=/);assert.doesNotMatch(svg,/<image /);
});

test('SVG keeps isolated group opacity and blending as vectors and rejects unsupported masks',async()=>{const {vectorSvg,canExportGroupSvg}=await import('../src/studio-export.js');const group={id:'g',name:'Group',opacity:.5,blend:'multiply'},a={type:'rect',x:0,y:0,w:20,h:20,opacity:1,color:'#ff0000',group},b={...a,x:10};const svg=vectorSvg([a,b],40,40);assert.match(svg,/<g opacity="0.5" style="isolation:isolate;mix-blend-mode:multiply">/);assert.equal((svg.match(/<rect /g)||[]).length,2);assert.doesNotMatch(svg,/<image /);assert.equal(canExportGroupSvg([{...a,group:{...group,mask:{shape:'rect',x:0,y:0,w:1,h:1,feather:2,invert:false}}}]),false);assert.doesNotMatch(vectorSvg([{...a,group:{...group,hidden:true}}],40,40),/<rect /);});

test('vector PDF represents isolated opacity and blend using transparency forms',async()=>{const {vectorPdf}=await import('../src/pdf-export.js');const g={id:'g',name:'Group',opacity:.5,blend:'multiply'},l={type:'rect',x:0,y:0,w:10,h:10,opacity:1,color:'#123456',group:g};const pdf=new TextDecoder().decode(vectorPdf([l,{...l,x:5}],20,20));assert.match(pdf,/\/Subtype \/Form/);assert.match(pdf,/\/S \/Transparency \/I true/);assert.match(pdf,/\/ca 0.5 \/CA 0.5 \/BM \/Multiply/);assert.doesNotMatch(pdf,/\/Subtype \/Image/);assert.throws(()=>vectorPdf([{...l,group:{...g,mask:{shape:'rect',x:0,y:0,w:1,h:1,feather:2,invert:false}}}],20,20),/raster PDF/);});

test('transformed hard group masks remain vector in SVG and PDF',async()=>{const {vectorSvg,canExportGroupSvg}=await import('../src/studio-export.js'),{vectorPdf}=await import('../src/pdf-export.js');const layer={type:'rect',x:0,y:0,w:20,h:20,opacity:1,color:'#123456',group:{id:'g',name:'G',mask:{shape:'ellipse',x:0,y:0,w:1,h:.5,feather:0,invert:true,rotation:30,scaleX:.7}}};assert.ok(canExportGroupSvg([layer]));const svg=vectorSvg([layer],20,20);assert.match(svg,/chomp-group-mask/);assert.match(svg,/<ellipse /);assert.doesNotMatch(svg,/<image /);const pdf=new TextDecoder().decode(vectorPdf([layer],20,20));assert.match(pdf,/W\* n/);assert.doesNotMatch(pdf,/\/Subtype \/Image/);});
