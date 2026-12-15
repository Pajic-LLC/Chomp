import {validLiquifyRegions,registerLiquifyRegion,liquifyRegionCoverage} from './studio-liquify-selection.js';
import {compileFineField,validFineDabs,appendFineDab} from './studio-liquify-fine.js';
import {compileSurface,evalSurface} from './studio-warp.js';
import {samplePremultiplied} from './studio-filter-effects.js';
export const FIELD_SIZE=49;
export const brushKinds=['push','expand','contract','twirl','restore','freeze','thaw'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function identityLiquify(){return {size:FIELD_SIZE,points:Array.from({length:FIELD_SIZE**2},(_,i)=>[i%FIELD_SIZE/(FIELD_SIZE-1),Math.floor(i/FIELD_SIZE)/(FIELD_SIZE-1)]),dabs:[]};}
export function validLiquify(f){return !!f&&f.size===FIELD_SIZE&&Array.isArray(f.points)&&f.points.length===FIELD_SIZE**2&&f.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1))&&validLiquifyRegions(f.regions)&&(f.dabs===undefined||validFineDabs(f.dabs,f.regions?.length||0))&&(f.frozen===undefined||Array.isArray(f.frozen)&&f.frozen.length===FIELD_SIZE**2&&f.frozen.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1));}
function fieldSample(points,x,y){const n=FIELD_SIZE-1,xx=clamp(x,0,1)*n,yy=clamp(y,0,1)*n,i=Math.min(n-1,Math.floor(xx)),j=Math.min(n-1,Math.floor(yy)),u=xx-i,v=yy-j,a=points[j*FIELD_SIZE+i],b=points[j*FIELD_SIZE+i+1],c=points[(j+1)*FIELD_SIZE+i],d=points[(j+1)*FIELD_SIZE+i+1];return [0,1].map(k=>(a[k]*(1-u)+b[k]*u)*(1-v)+(c[k]*(1-u)+d[k]*u)*v);}
export function brushLiquify(field,options){if(!validLiquify(field))return field;const registered=registerLiquifyRegion(field,options),result=dab(registered.field,registered.options);return result===registered.field?field:result;}
function needsFine(field,radius,aspect){return !!field.dabs&&(field.dabs.length>0||radius/Math.max(1,aspect)<2.5/(FIELD_SIZE-1)||radius*Math.min(1,aspect)<2.5/(FIELD_SIZE-1));}
function dab(field,{kind,x,y,dx=0,dy=0,radius=.15,strength=.4,aspect=1,direction=1,regionIndex},batch=false){if(!brushKinds.includes(kind)||![x,y,dx,dy,radius,strength,aspect].every(Number.isFinite)||radius<=0||aspect<=0||strength<=0)return field;if(regionIndex!==undefined||needsFine(field,radius,aspect))return appendFineDab(field,{kind,x,y,dx,dy,radius,strength,aspect,direction,regionIndex},batch);const n=FIELD_SIZE-1,rx=radius/Math.max(1,aspect),ry=radius*Math.min(1,aspect),points=field.points.slice(),frozen=field.frozen?.slice()||Array(FIELD_SIZE**2).fill(0),a=clamp(strength,0,1);for(let j=Math.max(1,Math.ceil((y-ry)*n));j<=Math.min(n-1,Math.floor((y+ry)*n));j++)for(let i=Math.max(1,Math.ceil((x-rx)*n));i<=Math.min(n-1,Math.floor((x+rx)*n));i++){const u=i/n,v=j/n,nx=(u-x)/rx,ny=(v-y)/ry,r=Math.hypot(nx,ny);if(r>=1)continue;const base=(1-r*r)**2*a,index=j*FIELD_SIZE+i,p=field.points[index];if(kind==='freeze'||kind==='thaw'){frozen[index]=clamp(frozen[index]+(kind==='freeze'?base:-base),0,1);continue;}const weight=base*(1-frozen[index]);if(weight<=0)continue;if(kind==='restore'){points[index]=[p[0]+(u-p[0])*weight,p[1]+(v-p[1])*weight];continue;}let sx=u,sy=v;if(kind==='push'){sx-=clamp(dx,-rx*.5,rx*.5)*weight;sy-=clamp(dy,-ry*.5,ry*.5)*weight;}else if(kind==='expand'||kind==='contract'){const z=1+(kind==='expand'?-1:1)*weight*.15;sx=x+(u-x)*z;sy=y+(v-y)*z;}else if(kind==='twirl'){const t=-weight*.22*(direction<0?-1:1);sx=x+(nx*Math.cos(t)-ny*Math.sin(t))*rx;sy=y+(nx*Math.sin(t)+ny*Math.cos(t))*ry;}points[index]=fieldSample(field.points,sx,sy).map(v=>clamp(v,0,1));}return {size:FIELD_SIZE,points,...(field.dabs?{dabs:field.dabs}:{}),...(field.regions?{regions:field.regions}:{}),...(frozen.some(v=>v>0)?{frozen}:{})};}
// Resample a drag in layer space, not by pointer event frequency. Validate the
// persisted field once per segment; every generated dab is already bounded.
export function brushLiquifySegment(field,from,to,options){
 if(!validLiquify(field)||!Array.isArray(from)||!Array.isArray(to)||from.length!==2||to.length!==2||![...from,...to,options.radius,options.aspect].every(Number.isFinite)||options.radius<=0||options.aspect<=0)return field;
 const ax=Math.max(1,options.aspect),ay=1/Math.min(1,options.aspect),dx=to[0]-from[0],dy=to[1]-from[1],distance=Math.hypot(dx*ax,dy*ay);
 if(distance<1e-8)return field;
 const original=field,registered=registerLiquifyRegion(field,options);field=registered.field;options=registered.options;
 // A moving brush must transport the pixels at its center, rather than repeatedly
 // attenuate the displacement until the subject falls behind the cursor. Keep
 // these dabs at source-pixel resolution, independently of the legacy 49x49 grid.
 if(options.kind==='push'&&options.strength>0){const step=Math.max(options.radius*.24,1e-7),n=Math.max(1,Math.ceil(distance/step));if(n>20000)throw Error('Liquify segment exceeds the editable stroke budget.');let next={...field,dabs:[...(field.dabs||[])]};for(let i=1;i<=n;i++){const t=i/n,x=from[0]+dx*t,y=from[1]+dy*t;if(x<0||x>1||y<0||y>1)continue;next=appendFineDab(next,{...options,kind:'drag',x,y,dx:dx/n,dy:dy/n},true);}return next.dabs.length===(original.dabs?.length||0)?original:next;}
 const fine=options.regionIndex!==undefined||needsFine(field,options.radius,options.aspect),step=Math.max(options.radius*.22,options.pixelStep||0),n=Math.min(fine?1024:96,Math.max(1,Math.ceil(distance/step)));if(fine)field={...field,dabs:field.dabs.slice()};
 for(let i=1;i<=n;i++){const t=(i-.5)/n,x=from[0]+dx*t,y=from[1]+dy*t;if(x<0||x>1||y<0||y>1)continue;
  // Push integrates displacement. Other brushes integrate travelled distance.
  const strength=options.kind==='push'?options.strength:options.strength*Math.min(1,distance/n/step);
  field=dab(field,{...options,x,y,dx:dx/n,dy:dy/n,strength},fine);
 }return fine&&field.dabs.length===(original.dabs?.length||0)?original:field;
}
function coarseIdentity(field){const n=FIELD_SIZE-1;return field.points.every((p,i)=>p[0]===i%FIELD_SIZE/n&&p[1]===Math.floor(i/FIELD_SIZE)/n);}
function fineMapping(w,h,field){const identity=coarseIdentity(field),surface=identity?null:compileSurface(field.points,FIELD_SIZE),scratch=new Float64Array(6);return compileFineField(w,h,field.dabs,(u,v)=>{if(identity)return [u,v];evalSurface(surface,u,v,scratch);return [clamp(scratch[0],0,1),clamp(scratch[1],0,1)];},(u,v)=>{if(!field.frozen)return 0;const n=FIELD_SIZE-1,x=clamp(u,0,1)*n,y=clamp(v,0,1)*n,i=Math.min(n-1,Math.floor(x)),j=Math.min(n-1,Math.floor(y)),a=x-i,b=y-j,f=field.frozen;return (f[j*FIELD_SIZE+i]*(1-a)+f[j*FIELD_SIZE+i+1]*a)*(1-b)+(f[(j+1)*FIELD_SIZE+i]*(1-a)+f[(j+1)*FIELD_SIZE+i+1]*a)*b;},(index,u,v)=>liquifyRegionCoverage(field.regions?.[index],u,v),!!field.frozen?.some(v=>v>0));}
export function liquifyProtection(field,w,h){const result=new Uint8ClampedArray(w*h);if(!validLiquify(field)||!field.frozen&&!field.dabs?.some(d=>d[0]==='freeze'||d[0]==='thaw'))return result;const map=fineMapping(w,h,{...identityLiquify(),frozen:field.frozen,regions:field.regions,dabs:(field.dabs||[]).filter(d=>d[0]==='freeze'||d[0]==='thaw')}),p=new Float64Array(3);for(let y=0;y<h;y++)for(let x=0;x<w;x++){map.read(x,y,p);result[y*w+x]=p[2]*255;}return result;}
export function applyLiquify(data,w,h,field){if(!validLiquify(field))return data;if(field.dabs?.some(d=>d[0]!=='freeze'&&d[0]!=='thaw')){const source=new Uint8ClampedArray(data),mapping=fineMapping(w,h,field);if(!coarseIdentity(field))applyCoarseLiquify(data,w,h,field);for(const t of mapping.tiles.values()){for(let j=0;j<mapping.edge&&t.y+j<h;j++)for(let i=0;i<mapping.edge&&t.x+i<w;i++){const k=j*mapping.edge+i;if(!t.set[k])continue;const x=t.x+i,y=t.y+j,sx=t.data[k*3],sy=t.data[k*3+1];samplePremultiplied(source,w,h,sx*w-.5,sy*h-.5,data,(y*w+x)*4);}}return data;}return applyCoarseLiquify(data,w,h,field);}
function applyCoarseLiquify(data,w,h,field){
 if(!validLiquify(field))return data;const n=FIELD_SIZE-1;
 if(field.points.every((p,i)=>p[0]===i%FIELD_SIZE/n&&p[1]===Math.floor(i/FIELD_SIZE)/n))return data;
 const src=new Uint8ClampedArray(data),surface=compileSurface(field.points,FIELD_SIZE),xs=new Int16Array(w),us=new Float64Array(w),row=new Float64Array(n*8);
 for(let x=0;x<w;x++){const t=(x+.5)/w*n;xs[x]=Math.min(n-1,Math.floor(t));us[x]=t-xs[x];}
 // Catmull-Rom remains identical to the final renderer; avoid evaluating unused
 // Jacobians and collapse the vertical polynomial once per cell per scanline.
 for(let y=0;y<h;y++){const t=(y+.5)/h*n,j=Math.min(n-1,Math.floor(t)),v=t-j;
  for(let i=0;i<n;i++){const c=surface.patches[j*n+i];for(let k=0;k<2;k++)for(let a=0;a<4;a++){const p=k*16+a;row[i*8+k*4+a]=((c[p+12]*v+c[p+8])*v+c[p+4])*v+c[p];}}
  for(let x=0;x<w;x++){const i=xs[x]*8,u=us[x],sx=((row[i+3]*u+row[i+2])*u+row[i+1])*u+row[i],sy=((row[i+7]*u+row[i+6])*u+row[i+5])*u+row[i+4];samplePremultiplied(src,w,h,clamp(sx,0,1)*w-.5,clamp(sy,0,1)*h-.5,data,(y*w+x)*4);}
 }return data;
}
