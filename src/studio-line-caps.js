import {parseVectorPath} from './vector-path.js';
export const endpointCaps=['butt','round','square','arrow','open-arrow'];
export function hasEndpointCaps(l){return l.startCap!==undefined||l.endCap!==undefined;}
const fmt=v=>Number(v.toFixed(4));
const pair=p=>p.map(fmt).join(' ');
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function capPath(tip,interior,kind,width){
 if(kind==='butt'||!kind||!interior||length(tip,interior)<1e-8)return '';
 const len=length(tip,interior),u=[(tip[0]-interior[0])/len,(tip[1]-interior[1])/len],v=[-u[1],u[0]],r=width/2;
 const p=(x,y)=>[tip[0]+u[0]*x+v[0]*y,tip[1]+u[1]*x+v[1]*y];
 const poly=points=>'M '+points.map(pair).join(' L ')+' Z';
 if(kind==='square')return poly([p(0,-r),p(r,-r),p(r,r),p(0,r)]);
 if(kind==='round'){const k=.552284749831;return 'M '+pair(p(0,-r))+' C '+[p(k*r,-r),p(r,-k*r),p(r,0)].map(pair).join(' ')+' C '+[p(r,k*r),p(k*r,r),p(0,r)].map(pair).join(' ')+' Z';}
 if(kind==='arrow')return poly([p(0,0),p(-3*width,-1.35*width),p(-2*width,0),p(-3*width,1.35*width)]);
 if(kind==='open-arrow')return poly([p(0,0),p(-3*width,-1.5*width),p(-3.25*width,-.65*width),p(-.9*width,0),p(-3.25*width,.65*width),p(-3*width,1.5*width)]);
 return '';
}
// The same filled cap geometry is used by Canvas, SVG and PDF. Cubic tangent
// direction is taken from the nearest noncoincident control point.
export function endpointCapPath(d,width,startCap,endCap){
 if(!(width>0))return '';
 const paths=[];for(const c of parseVectorPath(d)){if(c.type==='M')paths.push([c]);else paths.at(-1).push(c);}
 const out=[];
 for(const p of paths){
  if(p.length<2||p.some(c=>c.type==='Z'))continue;
  const points=p.flatMap(c=>Array.from({length:c.values.length/2},(_,i)=>c.values.slice(2*i,2*i+2)));
  const first=points[0],last=points.at(-1);
  const firstInside=points.find(pt=>length(first,pt)>1e-8),lastInside=points.slice().reverse().find(pt=>length(last,pt)>1e-8);
  out.push(capPath(first,firstInside,startCap,width),capPath(last,lastInside,endCap,width));
 }
 return out.filter(Boolean).join(' ');
}
