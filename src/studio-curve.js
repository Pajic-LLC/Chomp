import {snapAngle} from './studio-constraints.js';
const fmt=n=>Number(n.toFixed(4));
const point=p=>p.map(fmt).join(' ');
export const strokeDash={solid:[],dash:[4,3],dot:[1,2],dashdot:[4,2,1,2]};
export function initialCurve(a,b,constrain=false,center=false){let dx=b[0]-a[0],dy=b[1]-a[1];if(constrain){const angle=snapAngle(Math.atan2(dy,dx)),len=Math.hypot(dx,dy);dx=Math.cos(angle)*len;dy=Math.sin(angle)*len;}const start=center?[a[0]-dx,a[1]-dy]:a,end=[a[0]+dx,a[1]+dy];return [0,1/3,2/3,1].map(t=>[start[0]+(end[0]-start[0])*t,start[1]+(end[1]-start[1])*t]);}
export function curvePath(p,mode){if(mode==='straight')return 'M '+point(p[0])+' L '+point(p.at(-1));if(mode==='bezier'&&p.length===4)return 'M '+point(p[0])+' C '+p.slice(1).map(point).join(' ');let d='M '+point(p[0]);for(let i=0;i<p.length-1;i++){const a=p[Math.max(0,i-1)],b=p[i],c=p[i+1],e=p[Math.min(p.length-1,i+2)],u=b.map((v,k)=>v+(c[k]-a[k])/6),v=c.map((x,k)=>x-(e[k]-b[k])/6);d+=' C '+[u,v,c].map(point).join(' ');}return d;}
export function moveCurve(p,dx,dy){return p.map(([x,y])=>[x+dx,y+dy]);}
export function rotateCurve(p,center,delta){const c=Math.cos(delta),s=Math.sin(delta);return p.map(([x,y])=>[center[0]+(x-center[0])*c-(y-center[1])*s,center[1]+(x-center[0])*s+(y-center[1])*c]);}
export const curveCenter=p=>[(p[0][0]+p.at(-1)[0])/2,(p[0][1]+p.at(-1)[1])/2];
export function moveNub(p,i,target,shift=false){const q=p.map(a=>[...a]);if(shift&&(i===0||i===q.length-1)){const a=q[q.length-1-i],dx=target[0]-a[0],dy=target[1]-a[1],t=snapAngle(Math.atan2(dy,dx)),d=Math.hypot(dx,dy);target=[a[0]+Math.cos(t)*d,a[1]+Math.sin(t)*d];}q[i]=target;return q;}

export function nearestNub(p,x,y,r){let index=-1,best=r;for(let i=0;i<p.length;i++){const d=Math.hypot(p[i][0]-x,p[i][1]-y);if(d<best){best=d;index=i;}}return index;}
export function insertCurvePoint(p,target){if(p.length>=64)return p;let index=1,best=Infinity;for(let i=0;i<p.length-1;i++){const a=p[i],b=p[i+1],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((target[0]-a[0])*dx+(target[1]-a[1])*dy)/(dx*dx+dy*dy||1))),dist=Math.hypot(target[0]-a[0]-dx*t,target[1]-a[1]-dy*t);if(dist<best){best=dist;index=i+1;}}const q=p.map(a=>[...a]);q.splice(index,0,[...target]);return q;}

// Choose an adjacent segment from the selected point, or the longest segment
// when no anchor is selected. Return its exact inserted index, never re-hit-test.
export function addCurvePoint(p,selected=-1,mode='spline'){
 if(p.length<2||p.length>=64)return {points:p,index:-1};
 let segment=selected>=0&&selected<p.length?Math.min(selected,p.length-2):-1;
 if(segment<0){let best=-1;for(let i=0;i<p.length-1;i++){const d=Math.hypot(p[i+1][0]-p[i][0],p[i+1][1]-p[i][1]);if(d>best){best=d;segment=i;}}}
 const a=p[segment],b=p[segment+1];let target=a.map((v,k)=>(v+b[k])/2);
 // Catmull-Rom cubic midpoint, so adding a point follows the current curve.
 if(mode==='spline'){const prev=p[Math.max(0,segment-1)],next=p[Math.min(p.length-1,segment+2)];target=target.map((v,k)=>v+(b[k]-prev[k]-next[k]+a[k])/16);}
 const points=p.map(q=>[...q]);points.splice(segment+1,0,target);return {points,index:segment+1};
}
export function placeCurvePoint(p,target){if(p.length<2||p.length>=64)return {points:p,index:-1};let segment=0,best=Infinity;for(let i=0;i<p.length-1;i++){const a=p[i],b=p[i+1],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((target[0]-a[0])*dx+(target[1]-a[1])*dy)/(dx*dx+dy*dy||1))),dist=Math.hypot(target[0]-a[0]-dx*t,target[1]-a[1]-dy*t);if(dist<best){best=dist;segment=i;}}const points=p.map(q=>[...q]);points.splice(segment+1,0,[...target]);return {points,index:segment+1};}
