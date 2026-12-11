import {forwardWarp,validWarp,warpSize,warpRows} from './studio-warp.js';
// Affine patches of a reusable vector source. No bitmap or external font file.
// Refine until the sampled projective/mesh mapping error is small in output px.
export function vectorWarpPatches(warp,sw,sh,dw,dh,{tolerance=.25,maxGrid=96}={}){
 if(!validWarp(warp)||![sw,sh,dw,dh].every(v=>Number.isFinite(v)&&v>0))throw Error('Invalid vector warp geometry.');
 const project=forwardWarp(warp),map=(u,v)=>{const p=project(u,v);return [p[0]*dw,p[1]*dh];};
 let nx=warp.mode==='mesh'?warpSize(warp)-1:1,ny=warp.mode==='mesh'?warpRows(warp)-1:1;
 const patch=(a,b,c)=>{const p=a.map((v,i)=>v*(i?sh:sw)),q=b.map((v,i)=>v*(i?sh:sw)),r=c.map((v,i)=>v*(i?sh:sw)),A=map(...a),B=map(...b),C=map(...c),ux=q[0]-p[0],uy=q[1]-p[1],vx=r[0]-p[0],vy=r[1]-p[1],det=ux*vy-uy*vx;
 const m=[( (B[0]-A[0])*vy-(C[0]-A[0])*uy)/det,((B[1]-A[1])*vy-(C[1]-A[1])*uy)/det,((C[0]-A[0])*ux-(B[0]-A[0])*vx)/det,((C[1]-A[1])*ux-(B[1]-A[1])*vx)/det];m.push(A[0]-m[0]*p[0]-m[2]*p[1],A[1]-m[1]*p[0]-m[3]*p[1]);
 let error=0;for(const weights of [[.5,.5,0],[0,.5,.5],[.5,0,.5],[1/3,1/3,1/3],[.7,.2,.1],[.1,.7,.2],[.2,.1,.7]]){const u=a[0]*weights[0]+b[0]*weights[1]+c[0]*weights[2],v=a[1]*weights[0]+b[1]*weights[1]+c[1]*weights[2],exact=map(u,v);error=Math.max(error,Math.hypot(exact[0]-(m[0]*u*sw+m[2]*v*sh+m[4]),exact[1]-(m[1]*u*sw+m[3]*v*sh+m[5])));}
 return {matrix:m,polygon:[A,B,C],error};};
 for(;;){const out=[];let error=0;for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const a=[x/nx,y/ny],b=[(x+1)/nx,y/ny],c=[(x+1)/nx,(y+1)/ny],d=[x/nx,(y+1)/ny];for(const t of [patch(a,b,c),patch(a,c,d)]){out.push(t);error=Math.max(error,t.error);}}if(error<=tolerance)return out;if(nx*2>maxGrid||ny*2>maxGrid)throw Error('Warped text exceeds SVG vector patch precision. Choose raster export or simplify the warp.');nx*=2;ny*=2;}
}
const num=n=>String(Number(n.toFixed(7)));
export function vectorWarpMarkup(node,warp,sw,sh,dw,dh,defs){const patches=vectorWarpPatches(warp,sw,sh,dw,dh),id='chomp-warp-source-'+defs.length;defs.push('<g id="'+id+'">'+node+'</g>');return patches.map((p,i)=>{const clip=id+'-'+i;defs.push('<clipPath id="'+clip+'" clipPathUnits="userSpaceOnUse"><polygon points="'+p.polygon.map(v=>v.map(num).join(',')).join(' ')+'"/></clipPath>');return '<g clip-path="url(#'+clip+')"><use href="#'+id+'" transform="matrix('+p.matrix.map(num).join(' ')+')"/></g>';}).join('');}
