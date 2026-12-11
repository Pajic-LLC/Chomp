import {identityWarp,validWarp,warpSize,evalSurface,compileSurface} from './studio-warp.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function selectionBounds(mask,w,h){if(mask.length!==w*h)throw Error('Selection dimensions do not match artwork.');let x=w,y=h,right=-1,bottom=-1;for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(mask[j*w+i]){x=Math.min(x,i);y=Math.min(y,j);right=Math.max(right,i);bottom=Math.max(bottom,j);}return right<0?null:{x,y,w:right-x+1,h:bottom-y+1};}
export function splitSelectedPixels(source,mask,w,bounds){const selected=new Uint8ClampedArray(source.length),remaining=new Uint8ClampedArray(source);for(let j=0;j<bounds.h;j++)for(let i=0;i<bounds.w;i++){if(!mask[(j+bounds.y)*w+i+bounds.x])continue;const k=(j*bounds.w+i)*4;selected.set(source.subarray(k,k+4),k);remaining.fill(0,k,k+4);}return {selected,remaining};}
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
 if(warp.mode==='mesh'){const surface=compileSurface(warp.points,warpSize(warp)),steps=(warpSize(warp)-1)*16;for(let y=0;y<=steps;y++)for(let x=0;x<=steps;x++){const p=evalSurface(surface,x/steps,y/steps);add([p[0],p[1]]);}}
 const w=maxX-minX,h=maxY-minY;if(w>5||h>5)return null;
 const normalized={...warp,points:warp.points.map(([x,y])=>[(x-minX)/w,(y-minY)/h])};
 return validWarp(normalized)?{warp:normalized,x:minX,y:minY,w,h}:null;
}
export function meshFromQuad(warp,n){if(warp.mode==='mesh')return warp;const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=warp.points,dx1=x1-x2,dx2=x3-x2,dy1=y1-y2,dy2=y3-y2,dx3=x0-x1+x2-x3,dy3=y0-y1+y2-y3,det=dx1*dy2-dx2*dy1,g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
 const out=identityWarp('mesh',n);out.points=out.points.map(([u,v])=>{const d=1+g*u+h*v;return [((x1-x0+g*x1)*u+(x3-x0+h*x3)*v+x0)/d,((y1-y0+g*y1)*u+(y3-y0+h*y3)*v+y0)/d];});return normalizeTransformWarp(out)?out:null;}
export function resampleTransformMesh(warp,n){if(warp.mode!=='mesh')return meshFromQuad(warp,n);const surface=compileSurface(warp.points,warpSize(warp)),out=identityWarp('mesh',n);out.points=out.points.map(([u,v])=>Array.from(evalSurface(surface,u,v).slice(0,2)));return normalizeTransformWarp(out)?out:null;}
export function presetMesh(n,kind,amount){const a=clamp(amount,-100,100)/100*.22,out=identityWarp('mesh',n);out.points=out.points.map(([u,v])=>{if(kind==='arc')return [u,v+a*Math.sin(Math.PI*u)];if(kind==='flag')return [u,v+a*Math.sin(2*Math.PI*u)];if(kind==='bulge')return [u+(u-.5)*a*Math.sin(Math.PI*v),v+(v-.5)*a*Math.sin(Math.PI*u)];return [u,v];});return normalizeTransformWarp(out)?out:null;}


// Shared world-space geometry for pivots, grouped transform frames and
// selection-only transformations. Rotation and flip are part of each frame.
export function frameWorld(f,p){const a=(f.rotation||0)*Math.PI/180,x=(p[0]-.5)*f.w*(f.flipX?-1:1),y=(p[1]-.5)*f.h*(f.flipY?-1:1);return [f.x+f.w/2+x*Math.cos(a)-y*Math.sin(a),f.y+f.h/2+x*Math.sin(a)+y*Math.cos(a)];}
export function frameLocal(f,p){const a=-(f.rotation||0)*Math.PI/180,x=p[0]-f.x-f.w/2,y=p[1]-f.y-f.h/2;return [.5+(x*Math.cos(a)-y*Math.sin(a))*(f.flipX?-1:1)/f.w,.5+(x*Math.sin(a)+y*Math.cos(a))*(f.flipY?-1:1)/f.h];}
export function holdPivot(before,after,pivot){const a=frameWorld(before,pivot),b=frameWorld(after,pivot);return {...after,x:after.x+a[0]-b[0],y:after.y+a[1]-b[1]};}
export function layerFrame(layers){let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;for(const l of layers)for(const p of [[0,0],[1,0],[1,1],[0,1]]){const [a,b]=frameWorld(l,p);x=Math.min(x,a);y=Math.min(y,b);right=Math.max(right,a);bottom=Math.max(bottom,b);}return {x,y,w:Math.max(.001,right-x),h:Math.max(.001,bottom-y),rotation:0};}
// Uniform scale, translation, rotation and reflection are representable by
// every layer type without introducing an unrepresentable shear.
export function transformLayerSet(layers,from,to){const sx=to.w/from.w,sy=to.h/from.h;if(Math.abs(sx-sy)>1e-6*Math.max(sx,sy))return null;
 const flipX=!!from.flipX!==!!to.flipX,flipY=!!from.flipY!==!!to.flipY,rot=(to.rotation||0)-(from.rotation||0);
 return layers.map(l=>{const n=structuredClone(l),center=frameWorld(to,frameLocal(from,[l.x+l.w/2,l.y+l.h/2]));n.w=l.w*sx;n.h=l.h*sx;n.x=center[0]-n.w/2;n.y=center[1]-n.h/2;n.rotation=(flipX!==flipY?-(l.rotation||0):(l.rotation||0))+rot;n.flipX=!!l.flipX!==flipX;n.flipY=!!l.flipY!==flipY;if(l.type==='text'){n.size=l.size*sx;if(l.runs)n.runs=l.runs.map(r=>({...r,size:r.size*sx}));}else if(['rect','ellipse','shape'].includes(l.type)){if(l.strokeWidth!==undefined)n.strokeWidth=l.strokeWidth*sx;if(l.radius!==undefined)n.radius=l.radius*sx;}return n;});
}
export function transformSelectionMask(mask,w,h,layer,from,to){if(mask.length!==w*h)throw Error('Invalid selection mask');const out=new Uint8Array(mask.length),bounds=layerFrame([[0,0],[1,0],[1,1],[0,1]].map(p=>{const q=frameLocal(layer,frameWorld(to,p));return {x:q[0]*w,y:q[1]*h,w:.001,h:.001};}));const x0=Math.max(0,Math.floor(bounds.x)),y0=Math.max(0,Math.floor(bounds.y)),x1=Math.min(w,Math.ceil(bounds.x+bounds.w)),y1=Math.min(h,Math.ceil(bounds.y+bounds.h));
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const p=frameLocal(to,frameWorld(layer,[(x+.5)/w,(y+.5)/h]));if(p.some(v=>v<0||v>=1))continue;const q=frameLocal(layer,frameWorld(from,p)),ix=Math.floor(q[0]*w),iy=Math.floor(q[1]*h);if(ix>=0&&ix<w&&iy>=0&&iy<h)out[y*w+x]=mask[iy*w+ix];}return out;
}
