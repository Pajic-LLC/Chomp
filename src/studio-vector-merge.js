import {parseVectorPath,serializeVectorPath} from './vector-path.js';
import {styledPathParts,pathSubpaths} from './studio-path-parts.js';
export const isVectorLayer=l=>['path','rect','ellipse','shape','text'].includes(l?.type);
const near=(a,b,epsilon=.02)=>Math.hypot(a[0]-b[0],a[1]-b[1])<=epsilon;
const end=c=>c.values.slice(-2);
function world(l,x,y){
 const a=(l.rotation||0)*Math.PI/180,dx=(x/l.originalW*l.w-l.w/2)*(l.flipX?-1:1),dy=(y/l.originalH*l.h-l.h/2)*(l.flipY?-1:1);
 return [l.x+l.w/2+dx*Math.cos(a)-dy*Math.sin(a),l.y+l.h/2+dx*Math.sin(a)+dy*Math.cos(a)];
}
function pathStyle(l){if(l.affine)return null;
 if(l.type!=='path'||!l.noFill||!(l.strokeWidth>0)||l.opacity!==1||l.mask?.length||l.layerStyle||l.gradient||l.adjust||l.effects?.length||l.curves||l.selective?.length||l.clipToBelow||l.group||l.locked||l.hidden||(l.blend&&l.blend!=='source-over'))return null;
 const sx=l.w/l.originalW,sy=l.h/l.originalH;
 if(!Number.isFinite(sx)||!(sx>0)||Math.abs(sx-sy)>1e-7*Math.max(sx,sy))return null;
 const lineDash=l.lineDash||'solid',cap=l.lineCap||'butt',explicit=l.startCap!==undefined||l.endCap!==undefined;
 return {stroke:l.stroke||'#000000',strokeWidth:l.strokeWidth*sx,lineCap:lineDash==='solid'||explicit?'butt':cap,lineJoin:l.lineJoin||'round',miterLimit:l.miterLimit||4,lineDash,...(lineDash==='solid'||explicit?{startCap:l.startCap??cap,endCap:l.endCap??cap}:{})};
}
function sameStyle(a,b){return a.stroke.toLowerCase()===b.stroke.toLowerCase()&&Math.abs(a.strokeWidth-b.strokeWidth)<1e-7&&['lineCap','lineJoin','miterLimit','lineDash','startCap','endCap'].every(k=>a[k]===b[k]);}
/** Preserve the exact cubic geometry and stroke appearance. Incompatible
 * vector artwork must be grouped, never silently rasterized or restyled.
 * Disjoint paths remain separate subpaths in the compound path.
 */
export function mergeVectorPaths(layers,preserveStyles=false){
 if(layers.length<2)return null;
 const parts=layers.flatMap(styledPathParts),styles=parts.map(pathStyle),style=styles[0];
 if(!style||styles.some(s=>!s||s.strokeWidth>100)||!preserveStyles&&styles.some(s=>!sameStyle(style,s)))return null;
 const mixed=styles.some(s=>!sameStyle(style,s)),pathStyles=[];
 const commands=[];
 for(const [i,l] of parts.entries()){
  for(const c of parseVectorPath(l.d)){
   if(c.type==='M')pathStyles.push({...styles[i]});
   const values=[];
   for(let i=0;i<c.values.length;i+=2)values.push(...world(l,c.values[i],c.values[i+1]));
   commands.push({type:c.type,values});
  }
 }
 // Bounds from control coordinates, not the previous layer rectangles.
 const pts=commands.flatMap(c=>Array.from({length:c.values.length/2},(_,i)=>c.values.slice(2*i,2*i+2)));
 if(!pts.length)return null;
 const pad=Math.max(...styles.map(s=>s.strokeWidth*Math.max(s.startCap?.includes('arrow')||s.endCap?.includes('arrow')?4:1,s.lineJoin==='miter'?s.miterLimit/2:1)));
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 for(const [x,y] of pts){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
 const x=minX-pad,y=minY-pad,w=Math.max(1,maxX-minX+2*pad),h=Math.max(1,maxY-minY+2*pad);
 if(Math.abs(x)>32768||Math.abs(y)>32768||w>32768||h>32768)return null;
 const d=serializeVectorPath(commands.map(c=>({type:c.type,values:c.values.map((v,i)=>v-(i%2?y:x))})));
 if(d.length>500000||pathStyles.length>600)return null;
 try{parseVectorPath(d);}catch{return null;}
 return {type:'path',name:'Merged vector paths',x,y,w,h,originalW:w,originalH:h,d,noFill:true,color:style.stroke,opacity:1,fillRule:'nonzero',...style,...(mixed?{pathStyles}: {})};
}
function reverseOpen(path){
 let p=path[0].values;
 const edges=path.slice(1).map(c=>{const from=p;p=end(c);return {c,from};});
 return [{type:'M',values:p},...edges.reverse().map(({c,from})=>c.type==='C'?{type:'C',values:[...c.values.slice(2,4),...c.values.slice(0,2),...from]}:{type:'L',values:from})];
}
/** Weld coincident endpoints without adding bridges or changing unrelated
 * subpaths. Do not connect closed shapes, ambiguous branch junctions or
 * dashed strokes (joining changes the dash phase).
 */
export function joinTouchingPaths(d,epsilon=.02){
 const paths=[];
 for(const c of parseVectorPath(d)){if(c.type==='M')paths.push([c]);else paths.at(-1).push(c);}
 const isOpen=p=>p.length>1&&p.every(c=>c.type!=='Z');
 const first=p=>p[0].values,last=p=>end(p.at(-1));
 let joins=0;
 for(;;){
  const links=[];
  for(let i=0;i<paths.length;i++)if(isOpen(paths[i]))for(let j=i+1;j<paths.length;j++)if(isOpen(paths[j])){
   for(const a of ['first','last'])for(const b of ['first','last']){
    if(near((a==='first'?first:last)(paths[i]),(b==='first'?first:last)(paths[j]),epsilon))links.push({i,j,a,b});
   }
  }
  const link=links.find(l=>links.filter(k=>(k.i===l.i&&k.a===l.a)||(k.j===l.i&&k.b===l.a)).length===1&&links.filter(k=>(k.i===l.j&&k.a===l.b)||(k.j===l.j&&k.b===l.b)).length===1);
  if(!link)break;
  const {i,j,a,b}=link,A=a==='first'?reverseOpen(paths[i]):paths[i],B=b==='last'?reverseOpen(paths[j]):paths[j];
  paths[i]=[...A,...B.slice(1)];paths.splice(j,1);joins++;
 }
 return {d:joins?serializeVectorPath(paths.flat()):d,joins};
}
