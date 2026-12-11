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

