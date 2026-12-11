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
export function meshFromQuad(warp,n){if(warp.mode==='mesh')return warp;const [a,b,c,d]=warp.points;const out=identityWarp('mesh',n);out.points=out.points.map(([u,v])=>[0,1].map(k=>(1-v)*((1-u)*a[k]+u*b[k])+v*((1-u)*d[k]+u*c[k])));return out;}
