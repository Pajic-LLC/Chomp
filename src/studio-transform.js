import {parseVectorPath,serializeVectorPath} from './vector-path.js';
import {identityWarp,validWarp,warpSize,warpRows,evalSurface,compileSurface,forwardWarp,meshNodeTangents} from './studio-warp.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function selectionBounds(mask,w,h){if(mask.length!==w*h)throw Error('Selection dimensions do not match artwork.');let x=w,y=h,right=-1,bottom=-1;for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(mask[j*w+i]){x=Math.min(x,i);y=Math.min(y,j);right=Math.max(right,i);bottom=Math.max(bottom,j);}return right<0?null:{x,y,w:right-x+1,h:bottom-y+1};}
export function splitSelectedPixels(source,mask,w,bounds,alpha=null){const selected=new Uint8ClampedArray(source.length),remaining=new Uint8ClampedArray(source);for(let j=0;j<bounds.h;j++)for(let i=0;i<bounds.w;i++){const index=(j+bounds.y)*w+i+bounds.x;if(!mask[index])continue;const k=(j*bounds.w+i)*4,a=alpha?alpha[index]/255:1;selected.set(source.subarray(k,k+4),k);selected[k+3]=Math.round(source[k+3]*a);remaining[k+3]=Math.round(source[k+3]*(1-a));if(!remaining[k+3])remaining.fill(0,k,k+4);}return {selected,remaining};}
export const quad=()=>identityWarp('perspective');
export function moveTransformPoint(warp,index,p,mode,original=warp){
 const next=structuredClone(original),old=original.points[index],dx=clamp(p[0],-2,3)-old[0],dy=clamp(p[1],-2,3)-old[1];
 if(mode==='mesh'||mode==='distort'){next.points[index]=[old[0]+dx,old[1]+dy];}
 else if(mode==='skew'){
  const horizontal=Math.abs(dx)>=Math.abs(dy),pair=horizontal?(index<2?[0,1]:[2,3]):(index===0||index===3?[0,3]:[1,2]);
  for(const i of pair)next.points[i][horizontal?0:1]+=horizontal?dx:dy;
 }else if(mode==='perspective'){
  if(Math.abs(dx)>=Math.abs(dy)){const other=[1,0,3,2][index];next.points[index][0]+=dx;next.points[other][0]-=dx;}
  else{const other=[3,2,1,0][index];next.points[index][1]+=dy;next.points[other][1]-=dy;}
 }else return null;
 return normalizeTransformWarp(next)?next:null;
}
// Convert unrestricted session coordinates into a bounded, persistable warp
// and a corresponding layer frame. Include the original rectangle so cropping
// never discards newly exposed pixels. Mesh curves can overshoot their nodes.
export function normalizeTransformWarp(warp){
 let minX=0,minY=0,maxX=1,maxY=1;
 const add=([x,y])=>{minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);};
 warp.points.forEach(add);
 if(warp.mode==='mesh'){const surface=compileSurface(warp.points,warpSize(warp),warp.tangents,warpRows(warp)),steps=(Math.max(warpSize(warp),warpRows(warp))-1)*16;for(let y=0;y<=steps;y++)for(let x=0;x<=steps;x++){const p=evalSurface(surface,x/steps,y/steps);add([p[0],p[1]]);}}
 const w=maxX-minX,h=maxY-minY;if(w>5||h>5)return null;
 const normalized={...warp,points:warp.points.map(([x,y])=>[(x-minX)/w,(y-minY)/h]),...(warp.tangents?{tangents:warp.tangents.map(t=>t&&[t[0]/w,t[1]/h,t[2]/w,t[3]/h])}:{})};
 return validWarp(normalized)?{warp:normalized,x:minX,y:minY,w,h}:null;
}
export function meshFromQuad(warp,n,rows=n){if(warp.mode==='mesh')return warp;const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=warp.points,dx1=x1-x2,dx2=x3-x2,dy1=y1-y2,dy2=y3-y2,dx3=x0-x1+x2-x3,dy3=y0-y1+y2-y3,det=dx1*dy2-dx2*dy1,g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
 const out=identityWarp('mesh',n,rows);out.points=out.points.map(([u,v])=>{const d=1+g*u+h*v;return [((x1-x0+g*x1)*u+(x3-x0+h*x3)*v+x0)/d,((y1-y0+g*y1)*u+(y3-y0+h*y3)*v+y0)/d];});return normalizeTransformWarp(out)?out:null;}
export function resampleTransformMesh(warp,n,rows=n){if(warp.mode!=='mesh')return meshFromQuad(warp,n);const surface=compileSurface(warp.points,warpSize(warp),warp.tangents,warpRows(warp)),out=identityWarp('mesh',n,rows);const samples=out.points.map(([u,v])=>Array.from(evalSurface(surface,u,v)));out.points=samples.map(a=>a.slice(0,2));if(warp.tangents)out.tangents=samples.map(a=>[a[2]/(n-1),a[4]/(n-1),a[3]/(rows-1),a[5]/(rows-1)]);return normalizeTransformWarp(out)?out:null;}
export function presetMesh(n,kind,amount,rows=n){const a=clamp(amount,-100,100)/100*.22,out=identityWarp('mesh',n,rows);out.points=out.points.map(([u,v])=>{if(kind==='arc')return [u,v+a*Math.sin(Math.PI*u)];if(kind==='flag')return [u,v+a*Math.sin(2*Math.PI*u)];if(kind==='bulge')return [u+(u-.5)*a*Math.sin(Math.PI*v),v+(v-.5)*a*Math.sin(Math.PI*u)];return [u,v];});return normalizeTransformWarp(out)?out:null;}


// Shared world-space geometry for pivots, grouped transform frames and
// selection-only transformations. Rotation and flip are part of each frame.
export const validAffine=a=>Array.isArray(a)&&a.length===4&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<=1000)&&Math.abs(a[0]*a[3]-a[1]*a[2])>1e-8;
export function frameWorld(f,p){const a=(f.rotation||0)*Math.PI/180,x=(p[0]-.5)*f.w*(f.flipX?-1:1),y=(p[1]-.5)*f.h*(f.flipY?-1:1);const u=x*Math.cos(a)-y*Math.sin(a),v=x*Math.sin(a)+y*Math.cos(a),m=f.affine||[1,0,0,1];return [f.x+f.w/2+m[0]*u+m[2]*v,f.y+f.h/2+m[1]*u+m[3]*v];}
export function frameLocal(f,p){const a=-(f.rotation||0)*Math.PI/180,dx=p[0]-f.x-f.w/2,dy=p[1]-f.y-f.h/2,m=f.affine||[1,0,0,1],det=m[0]*m[3]-m[1]*m[2],x=(m[3]*dx-m[2]*dy)/det,y=(-m[1]*dx+m[0]*dy)/det;return [.5+(x*Math.cos(a)-y*Math.sin(a))*(f.flipX?-1:1)/f.w,.5+(x*Math.sin(a)+y*Math.cos(a))*(f.flipY?-1:1)/f.h];}
export function holdPivot(before,after,pivot){const a=frameWorld(before,pivot),b=frameWorld(after,pivot);return {...after,x:after.x+a[0]-b[0],y:after.y+a[1]-b[1]};}
export function layerFrame(layers){let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;for(const l of layers)for(const p of [[0,0],[1,0],[1,1],[0,1]]){const [a,b]=frameWorld(l,p);x=Math.min(x,a);y=Math.min(y,b);right=Math.max(right,a);bottom=Math.max(bottom,b);}return {x,y,w:Math.max(.001,right-x),h:Math.max(.001,bottom-y),rotation:0};}
// Uniform scale, translation, rotation and reflection are representable by
// every layer type without introducing an unrepresentable shear.
export function transformLayerSet(layers,from,to){const sx=to.w/from.w,sy=to.h/from.h;if(Math.abs(sx-sy)>1e-6*Math.max(sx,sy)||layers.some(l=>l.affine)||from.affine||to.affine){const map=p=>frameWorld(to,frameLocal(from,p)),o=map([0,0]),a=map([1,0]),b=map([0,1]),g=[a[0]-o[0],a[1]-o[1],b[0]-o[0],b[1]-o[1]];const next=layers.map(l=>{const n=structuredClone(l),c=map([l.x+l.w/2,l.y+l.h/2]),m=l.affine||[1,0,0,1];n.x=c[0]-l.w/2;n.y=c[1]-l.h/2;n.affine=[g[0]*m[0]+g[2]*m[1],g[1]*m[0]+g[3]*m[1],g[0]*m[2]+g[2]*m[3],g[1]*m[2]+g[3]*m[3]];return n;});return next.every(l=>validAffine(l.affine))?next:null;}
 const flipX=!!from.flipX!==!!to.flipX,flipY=!!from.flipY!==!!to.flipY,rot=(to.rotation||0)-(from.rotation||0);
 return layers.map(l=>{const n=structuredClone(l),center=frameWorld(to,frameLocal(from,[l.x+l.w/2,l.y+l.h/2]));n.w=l.w*sx;n.h=l.h*sx;n.x=center[0]-n.w/2;n.y=center[1]-n.h/2;n.rotation=(flipX!==flipY?-(l.rotation||0):(l.rotation||0))+rot;n.flipX=!!l.flipX!==flipX;n.flipY=!!l.flipY!==flipY;if(l.type==='text'){n.size=l.size*sx;if(l.runs)n.runs=l.runs.map(r=>({...r,size:r.size*sx}));}else if(['rect','ellipse','shape'].includes(l.type)){if(l.strokeWidth!==undefined)n.strokeWidth=l.strokeWidth*sx;if(l.radius!==undefined)n.radius=l.radius*sx;}return n;});
}
export function transformSelectionMask(mask,w,h,layer,from,to){if(mask.length!==w*h)throw Error('Invalid selection mask');const out=new Uint8Array(mask.length),bounds=layerFrame([[0,0],[1,0],[1,1],[0,1]].map(p=>{const q=frameLocal(layer,frameWorld(to,p));return {x:q[0]*w,y:q[1]*h,w:.001,h:.001};}));const x0=Math.max(0,Math.floor(bounds.x)),y0=Math.max(0,Math.floor(bounds.y)),x1=Math.min(w,Math.ceil(bounds.x+bounds.w)),y1=Math.min(h,Math.ceil(bounds.y+bounds.h));
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const p=frameLocal(to,frameWorld(layer,[(x+.5)/w,(y+.5)/h]));if(p.some(v=>v<0||v>=1))continue;const q=frameLocal(layer,frameWorld(from,p)),ix=Math.floor(q[0]*w),iy=Math.floor(q[1]*h);if(ix>=0&&ix<w&&iy>=0&&iy<h)out[y*w+x]=mask[iy*w+ix];}return out;
}

export function setMeshTangent(w,index,axis,point){const next=structuredClone(w),t=meshNodeTangents(w,index).slice(),p=w.points[index];t[axis*2]=3*(point[0]-p[0]);t[axis*2+1]=3*(point[1]-p[1]);next.tangents??=Array(w.points.length).fill(null);next.tangents[index]=t;return normalizeTransformWarp(next)?next:null;}
// Map geometry rather than rasterizing. Cubics under projective or mesh
// mapping are approximated by adaptive cubic segments in artwork coordinates.
export function deformVectorPath(d,w,h,warp,tolerance=.25){
 const map=forwardWarp(warp),out=[];let prev=null,start=null;
 const at=p=>{const a=map(p[0]/w,p[1]/h);return [a[0]*w,a[1]*h];};
 const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 const cubic=(a,b,c,d,t)=>lerp(lerp(lerp(a,b,t),lerp(b,c,t),t),lerp(lerp(b,c,t),lerp(c,d,t),t),t);
 function emit(curve,t0,t1,depth=0){const p=at(curve(t0)),q=at(curve(t1)),a=at(curve(t0+(t1-t0)/3)),b=at(curve(t0+2*(t1-t0)/3));const c1=p.map((v,i)=>(18*a[i]-9*b[i]-5*v+2*q[i])/6),c2=p.map((v,i)=>(18*b[i]-9*a[i]+2*v-5*q[i])/6);let err=0;for(const t of [.125,.25,.5,.75,.875]){const exact=at(curve(t0+(t1-t0)*t)),approx=cubic(p,c1,c2,q,t);err=Math.max(err,Math.hypot(exact[0]-approx[0],exact[1]-approx[1]));}
  if(err>tolerance&&depth<10){const mid=(t0+t1)/2;emit(curve,t0,mid,depth+1);emit(curve,mid,t1,depth+1);return;}
  if(err>tolerance||out.length>12000)throw Error('Vector deformation exceeds precision or complexity limits.');out.push({type:'C',values:[...c1,...c2,...q]});
 }
 for(const c of parseVectorPath(d)){if(c.type==='M'){prev=c.values;start=prev;out.push({type:'M',values:at(prev)});}else if(c.type==='Z'){if(warp.mode==='mesh'&&prev&&start&&Math.hypot(prev[0]-start[0],prev[1]-start[1])>1e-8)emit(t=>lerp(prev,start,t),0,1);out.push({type:'Z',values:[]});prev=start;}else{const end=c.values.slice(-2);if(c.type==='L'&&warp.mode==='perspective')out.push({type:'L',values:at(end)});else if(c.type==='L')emit(t=>lerp(prev,end,t),0,1);else if(c.type==='C'){const a=c.values.slice(0,2),b=c.values.slice(2,4);emit(t=>cubic(prev,a,b,end,t),0,1);}prev=end;}}
 const result=serializeVectorPath(out);if(result.length>500000)throw Error('Vector deformation exceeds path capacity.');return result;
}
