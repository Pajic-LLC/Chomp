const test=require('node:test'),assert=require('node:assert/strict');test('liquify composes displacement without mutating input; local restore and fixed edges',async()=>{const {identityLiquify,validLiquify,brushLiquify,applyLiquify}=await import('../src/studio-liquify.js');const f=identityLiquify(),before=structuredClone(f),d=brushLiquify(f,{kind:'push',x:.5,y:.5,dx:.03,radius:.2,strength:1});assert.deepEqual(f,before);assert.equal(validLiquify(d),true);const mid=24*49+24;assert.ok(d.points[mid][0]<.5);assert.deepEqual(d.points[0],[0,0]);const restored=brushLiquify(d,{kind:'restore',x:.5,y:.5,radius:.2,strength:1});assert.deepEqual(restored.points[mid],[.5,.5]);const pixels=new Uint8ClampedArray(32*32*4).fill(255);applyLiquify(pixels,32,32,d);assert.ok(pixels.every(v=>v===255));});
test('freeze protects the field and thaw restores brush access',async()=>{const {identityLiquify,brushLiquify,validLiquify}=await import('../src/studio-liquify.js');const f=identityLiquify(),options={x:.5,y:.5,radius:.2,strength:1},frozen=brushLiquify(f,{...options,kind:'freeze'}),protectedField=brushLiquify(frozen,{...options,kind:'push',dx:.03});assert.equal(validLiquify(protectedField),true);assert.deepEqual(protectedField.points[1200],[.5,.5]);const thawed=brushLiquify(protectedField,{...options,kind:'thaw'}),moved=brushLiquify(thawed,{...options,kind:'push',dx:.03});assert.ok(moved.points[1200][0]<.5);});

test('optimized Liquify sampling matches the reference spline renderer',async()=>{const {identityLiquify,brushLiquifySegment,applyLiquify}=await import('../src/studio-liquify.js'),{compileSurface,evalSurface}=await import('../src/studio-warp.js'),{samplePremultiplied}=await import('../src/studio-filter-effects.js');const w=79,h=43,source=Uint8ClampedArray.from({length:w*h*4},(_,i)=>(i*73+Math.floor(i/31)*29)%256),actual=source.slice(),expected=source.slice();const f=brushLiquifySegment(identityLiquify(),[.22,.45],[.77,.62],{kind:'expand',radius:.22,strength:.9,aspect:w/h});applyLiquify(actual,w,h,f);const surface=compileSurface(f.points,f.size),clamp=v=>Math.max(0,Math.min(1,v)),p=new Float64Array(6);for(let y=0;y<h;y++)for(let x=0;x<w;x++){evalSurface(surface,(x+.5)/w,(y+.5)/h,p);samplePremultiplied(source,w,h,clamp(p[0])*w-.5,clamp(p[1])*h-.5,expected,(y*w+x)*4);}assert.ok(actual.every((v,i)=>Math.abs(v-expected[i])<=1));});
test('distance-based brush strokes remain bounded on rotated-layer local coordinates and preserve undo snapshots',async()=>{const {identityLiquify,brushLiquifySegment,validLiquify}=await import('../src/studio-liquify.js'),before=identityLiquify(),options={kind:'push',radius:.15,strength:1,aspect:2};const after=brushLiquifySegment(before,[.3,.5],[.7,.5],options);assert.equal(validLiquify(after),true);assert.notDeepEqual(after,before);assert.deepEqual(before,identityLiquify());assert.equal(brushLiquifySegment(before,[.5,.5],[.5,.5],options),before);});

test('one-pixel Liquify brush changes a single pixel on an 1100px layer and preserves editable source',async()=>{
 const {identityLiquify,validLiquify,brushLiquify,applyLiquify,liquifyProtection}=await import('../src/studio-liquify.js');
 const w=1100,h=1000,x=550,y=500,i=(y*w+x)*4,src=new Uint8ClampedArray(w*h*4);
 for(let j=0;j<h;j++)for(let k=0;k<w;k++)src.set([k%2?255:0,j%2?255:0,100,255],(j*w+k)*4);
 const base={...identityLiquify(),dabs:[]},opts={x:(x+.5)/w,y:(y+.5)/h,radius:1/(2*h),aspect:w/h,strength:1,dx:.25/w,dy:0};
 const moved=brushLiquify(base,{...opts,kind:'push'}),out=src.slice();
 assert.ok(validLiquify(moved));assert.equal(moved.dabs.length,1);assert.deepEqual(base.dabs,[]);
 applyLiquify(out,w,h,moved);assert.notEqual(out[i],src[i]);let changed=0;for(let k=0;k<out.length;k+=4)if(out[k]!==src[k]||out[k+1]!==src[k+1]||out[k+2]!==src[k+2]||out[k+3]!==src[k+3])changed++;assert.equal(changed,1);
 const frozen=brushLiquify(base,{...opts,kind:'freeze'}),locked=brushLiquify(frozen,{...opts,kind:'push'}),protectedOut=src.slice();
 applyLiquify(protectedOut,w,h,locked);assert.equal(protectedOut[i],src[i]);assert.equal(liquifyProtection(frozen,w,h)[y*w+x],255);
 const restored=brushLiquify(moved,{...opts,kind:'restore'}),restoredOut=src.slice();applyLiquify(restoredOut,w,h,restored);assert.equal(restoredOut[i],src[i]);
 assert.equal(validLiquify({...moved,dabs:[['push',.5,.5,0,0,0,0,1,1]]}),false);
});
test('fine deformation survives JSON round trip and both twirl directions are distinct',async()=>{
 const {identityLiquify,brushLiquify,applyLiquify,validLiquify}=await import('../src/studio-liquify.js');
 const w=128,h=128,src=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)src.set([x*2,y*2,30,255],(y*w+x)*4);
 const opts={kind:'twirl',x:.5,y:.5,radius:.045,strength:1},base={...identityLiquify(),dabs:[]};
 const right=brushLiquify(base,{...opts,direction:1}),left=brushLiquify(base,{...opts,direction:-1}),round=JSON.parse(JSON.stringify(right));assert.ok(validLiquify(round));const a=src.slice(),b=src.slice(),c=src.slice();applyLiquify(a,w,h,right);applyLiquify(b,w,h,left);applyLiquify(c,w,h,round);assert.notDeepEqual(a,b);assert.deepEqual(a,c);
});

test('selected Liquify strokes preserve every unselected pixel, even after JSON round trip and another selection',async()=>{
 const {identityLiquify,brushLiquify,brushLiquifySegment,applyLiquify,validLiquify,liquifyProtection}=await import('../src/studio-liquify.js');
 const {encodeLiquifyRegion,liquifyRegionCoverage}=await import('../src/studio-liquify-selection.js');
 const w=96,h=80,source=new Uint8ClampedArray(w*h*4),mask=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){source.set([x*2,y*3,(x*13+y*7)%256,255],(y*w+x)*4);mask[y*w+x]=Number(x<48&&y>10&&y<70);}
 const region=encodeLiquifyRegion(mask,null,w,h),opts={kind:'push',radius:.27,strength:1,aspect:w/h,region};
 const field=brushLiquifySegment(identityLiquify(),[.32,.48],[.68,.53],opts),saved=JSON.parse(JSON.stringify(field));
 assert.ok(validLiquify(saved));assert.equal(saved.regions.length,1);assert.ok(saved.dabs.every(d=>d[9]===0));
 const out=source.slice();applyLiquify(out,w,h,saved);let changed=0;for(let i=0;i<mask.length;i++){const a=i*4;const diff=out.subarray(a,a+4).some((v,k)=>v!==source[a+k]);if(!mask[i])assert.equal(diff,false,'outside selection changed at '+i);else if(diff)changed++;}assert.ok(changed>0);
 const other=encodeLiquifyRegion(Uint8Array.from(mask,v=>1-v),null,w,h);
 const next=brushLiquify(field,{...opts,kind:'expand',x:.7,y:.5,region:other});assert.equal(next.regions.length,2);assert.equal(next.dabs.at(-1)[9],1);
 const frozen=brushLiquify(identityLiquify(),{...opts,kind:'freeze',x:.49,y:.5}),coverage=liquifyProtection(frozen,w,h);assert.ok(coverage.some(v=>v>0));assert.ok(coverage.every((v,i)=>mask[i]||v===0));assert.equal(liquifyRegionCoverage(region,.8,.5),0);
 assert.equal(validLiquify({...saved,regions:[]}),false);
});
test('soft selections retain alpha coverage and one-pixel protection survives at preview resolution',async()=>{
 const {encodeLiquifyRegion,liquifyRegionCoverage}=await import('../src/studio-liquify-selection.js');
 const {identityLiquify,brushLiquify,liquifyProtection}=await import('../src/studio-liquify.js');
 const mask=new Uint8Array([0,1,1,0]),alpha=new Uint8Array([0,128,255,0]),r=encodeLiquifyRegion(mask,alpha,2,2);
 assert.deepEqual(r.runs,[1,2,128,2,3,255]);assert.equal(liquifyRegionCoverage(r,.75,.25),128/255);
 const f=brushLiquify(identityLiquify(),{kind:'freeze',x:(550+.5)/1100,y:(500+.5)/1000,radius:.0005,aspect:1.1,strength:1});
 assert.ok(liquifyProtection(f,1100,1000).some(v=>v>0));
});

test('continuous push carries original pixels across many brush diameters without drift',async()=>{
 const {identityLiquify,brushLiquifySegment,applyLiquify,validLiquify}=await import('../src/studio-liquify.js');
 const w=256,h=129,source=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)source.set([x,y,30,255],(y*w+x)*4);
 for(const radius of [.015,.05,.12])for(const strength of [.4,1]){
  const opts={kind:'push',radius,strength,aspect:w/h},start=[.2,.5],end=[.8,.5],field=brushLiquifySegment(identityLiquify(),start,end,opts),out=source.slice();
  assert.ok(validLiquify(field));assert.equal(field.dabs.length,1);assert.equal(field.dabs[0][0],'drag');
  applyLiquify(out,w,h,field);assert.ok(Math.abs(out[(64*w+204)*4]-51)<=2,'the brush center must transport its original source pixels');assert.deepEqual(out.subarray(0,w*4),source.subarray(0,w*4));
  let incremental=identityLiquify();for(let j=1;j<=60;j++){const before=incremental;incremental=brushLiquifySegment(incremental,[.2+.6*(j-1)/60,.5],[.2+.6*j/60,.5],opts);assert.notEqual(incremental,before);}
  assert.equal(incremental.dabs.length,1);const second=source.slice();applyLiquify(second,w,h,JSON.parse(JSON.stringify(incremental)));assert.ok(second.every((v,i)=>Math.abs(v-out[i])<=1),'event frequency must not change straight stroke output');
  const reversed=brushLiquifySegment(field,end,[.8,.75],opts),result=source.slice();applyLiquify(result,w,h,reversed);const p=(96*w+204)*4;assert.ok(Math.abs(result[p]-51)<=3);assert.ok(Math.abs(result[p+1]-64)<=3);assert.equal(field.dabs.length,1,'undo snapshot must remain immutable');
 }
});
test('one-pixel long strokes are stored compactly and cannot exhaust the dab budget',async()=>{
 const {identityLiquify,brushLiquifySegment,validLiquify}=await import('../src/studio-liquify.js');
 const f=brushLiquifySegment(identityLiquify(),[.1,.5],[.9,.5],{kind:'push',radius:1/16000,strength:.4,aspect:1,pixelStep:.5/8000});
 assert.ok(validLiquify(f));assert.equal(f.dabs.length,1);assert.ok(Math.abs(f.dabs[0][3]-.8)<1e-9);
});
