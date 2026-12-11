const test=require('node:test'),assert=require('node:assert/strict');
test('Shift snaps drawing to sixteen directions across all quadrants',async()=>{
 const {anglePoint,strokePoint,snapAngle,SHIFT_ANGLE_STEP}=await import('../src/studio-constraints.js');
 const {initialCurve,moveNub}=await import('../src/studio-curve.js');
 const {shapeDrag}=await import('../src/studio-shapes.js');
 assert.equal(SHIFT_ANGLE_STEP,Math.PI/8);
 const norm=a=>(a%(2*Math.PI)+2*Math.PI)%(2*Math.PI);
 const check=(actual,expected)=>assert.ok(Math.abs(Math.atan2(Math.sin(actual-expected),Math.cos(actual-expected)))<1e-7);
 const direction=p=>Math.atan2(p[1],p[0]);
 const directions=new Set();
 for(let i=0;i<16;i++){
  const expected=i*Math.PI/8,raw=expected+Math.PI/32,p=[100*Math.cos(raw),100*Math.sin(raw)];
  check(snapAngle(raw),expected);
  const snapped=anglePoint([0,0],p);check(direction(snapped),expected);
  directions.add(Math.round(norm(direction(snapped))/(Math.PI/8))%16);
  check(direction(initialCurve([0,0],p,true).at(-1)),expected);
  check(direction(moveNub(initialCurve([0,0],[100,0]),3,p,true).at(-1)),expected);
  for(const kind of ['line','arrow'])check(shapeDrag(kind,0,0,...p,{shift:true}).rotation*Math.PI/180,expected);
  const state={last:[0,0]};check(direction(strokePoint(state,p,true)),expected);
  assert.deepEqual(strokePoint(state,p,false),p);
 }
 assert.equal(directions.size,16);
 assert.deepEqual(initialCurve([0,0],[100,35],false).at(-1),[100,35]);
 const square=shapeDrag('rect',0,0,80,30,{shift:true});assert.equal(square.w,square.h);
});
