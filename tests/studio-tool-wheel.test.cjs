const test=require('node:test'),assert=require('node:assert/strict');
test('primary tool dimensions are resolved from active tool and mode',async()=>{
 const {toolWheelSize}=await import('../src/studio-tool-wheel.js');
 const {retouchTools}=await import('../src/studio-retouch.js');
 for(const [tool,id] of Object.entries({brush:'size',eraser:'eraser-size',mask:'mask-size',heal:'heal-size',clone:'clone-size',curve:'curve-width',shape:'shape-stroke-width'}))assert.equal(toolWheelSize(tool).id,id);
 for(const tool of retouchTools)assert.equal(toolWheelSize(tool).id,'retouch-size');
 assert.equal(toolWheelSize('select',{selectionKind:'quick'}).id,'quick-size');
 assert.equal(toolWheelSize('select',{selectionKind:'rectangle'}),null);
 assert.equal(toolWheelSize('shape',{shapeKind:'line'}).fallback,3);
 assert.equal(toolWheelSize('shape',{shapeKind:'arrow',arrow:'open'}).minimum,1);
 assert.equal(toolWheelSize('move'),null);
});
test('size gestures take priority over Windows Ctrl zoom only when the tool supports sizing',async()=>{
 const {wheelIntent,toolWheelSize}=await import('../src/studio-tool-wheel.js');
 const target=toolWheelSize('curve');
 assert.equal(wheelIntent({mac:true,metaKey:true,target}),'size');
 assert.equal(wheelIntent({mac:false,ctrlKey:true,target}),'size');
 assert.equal(wheelIntent({mac:false,ctrlKey:true}),'zoom');
 assert.equal(wheelIntent({mac:true,ctrlKey:true,target}),'zoom');
 assert.equal(wheelIntent({mac:true,altKey:true,target}),'zoom');
 assert.equal(wheelIntent({mac:true,metaKey:true,liquify:true,target}),'liquify');
 for(const extra of [{shiftKey:true},{altKey:true},{ctrlKey:true}])assert.equal(wheelIntent({mac:true,metaKey:true,target,...extra}),null);
 assert.equal(wheelIntent({mac:true,metaKey:true}),null);
});
test('wheel sizing is bounded, fractional for thin strokes, and keeps the original brush response',async()=>{
 const {nextToolSize,wheelDelta}=await import('../src/studio-tool-wheel.js');
 assert.equal(wheelDelta(3,1),48);assert.equal(wheelDelta(1,2),100);
 assert.equal(nextToolSize(24,1,200,-100),44);
 assert.equal(nextToolSize(24,1,200,100),13);
 assert.equal(nextToolSize(1,1,200,100),1);
 assert.equal(nextToolSize(199,1,200,-100),200);
 assert.equal(nextToolSize(2,1,100,-1,{fine:true}),2.1);
 assert.equal(nextToolSize(2,1,100,1,{fine:true}),1.9);
 assert.equal(nextToolSize(0,0,100,-1,{fine:true}),.1);
 assert.equal(nextToolSize(0,1,100,-1,{fine:true,fallback:3}),3.1);
 assert.equal(nextToolSize(4,1,100,0,{fine:true}),4);
});
