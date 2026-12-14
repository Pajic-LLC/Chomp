// Local, dependency-free foreground segmentation. Border appearance, spatial
// priors, contrast and edge-weighted graph cuts are complementary cues, not
// semantic recognition. Keep multiple foreground instances and soft alpha.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function colors(rgba,w,h){
 const n=w*h,c=new Float32Array(n*3);
 for(let i=0;i<n;i++){const p=i*4,r=rgba[p],g=rgba[p+1],b=rgba[p+2];c[i*3]=.299*r+.587*g+.114*b;c[i*3+1]=(r-g)*.65;c[i*3+2]=(b-g)*.65;}return c;
}
function distance(c,i,j){const a=i*3,b=j*3;return (c[a]-c[b])**2+(c[a+1]-c[b+1])**2+(c[a+2]-c[b+2])**2;}
function palette(c,indices,k=10){
 if(!indices.length)return [];
 const bins=new Map();for(const i of indices){const a=i*3,key=[Math.floor(c[a]/24),Math.floor(c[a+1]/20),Math.floor(c[a+2]/20)].join(',');let b=bins.get(key);if(!b)bins.set(key,b=[0,0,0,0]);for(let j=0;j<3;j++)b[j]+=c[a+j];b[3]++;}
 return [...bins.values()].sort((a,b)=>b[3]-a[3]).slice(0,k).map(b=>b.slice(0,3).map(v=>v/b[3]));
}
function nearest(c,i,model){const a=i*3;let d=1e9;for(const p of model)d=Math.min(d,(c[a]-p[0])**2+(c[a+1]-p[1])**2+(c[a+2]-p[2])**2);return Math.sqrt(d);}
// Dinic graph cut on a bounded analysis grid. Neighbor links penalize cuts
// through uniform areas and permit cuts at color/luminance boundaries.
function cut(w,h,c,unary,hard){
 const n=w*h,s=n,t=n+1,N=n+2,head=new Int32Array(N).fill(-1),to=new Int32Array(n*12+16),next=new Int32Array(to.length),cap=new Float64Array(to.length);let e=0;
 const edge=(a,b,u,v=0)=>{to[e]=b;cap[e]=u;next[e]=head[a];head[a]=e++;to[e]=a;cap[e]=v;next[e]=head[b];head[b]=e++;};
 let avg=0,count=0;for(let i=0;i<n;i++){if(i%w){avg+=distance(c,i,i-1);count++;}if(i>=w){avg+=distance(c,i,i-w);count++;}}const beta=1/Math.max(100,2*avg/Math.max(1,count));
 for(let i=0;i<n;i++){let v=unary[i];if(hard[i]===1)v=150;else if(hard[i]===2)v=-150;edge(s,i,Math.max(0,v));edge(i,t,Math.max(0,-v));if(i%w){const q=.18+3.5*Math.exp(-distance(c,i,i-1)*beta);edge(i,i-1,q,q);}if(i>=w){const q=.18+3.5*Math.exp(-distance(c,i,i-w)*beta);edge(i,i-w,q,q);}}
 const level=new Int32Array(N),q=new Int32Array(N),it=new Int32Array(N);
 function bfs(){level.fill(-1);let a=0,b=1;q[0]=s;level[s]=0;while(a<b){const v=q[a++];for(let j=head[v];j>=0;j=next[j])if(cap[j]>1e-6&&level[to[j]]<0){level[to[j]]=level[v]+1;q[b++]=to[j];}}return level[t]>=0;}
 function dfs(v,f){if(v===t)return f;for(let j=it[v];j>=0;it[v]=j=next[j]){const u=to[j];if(cap[j]<=1e-6||level[u]!==level[v]+1)continue;const d=dfs(u,Math.min(f,cap[j]));if(d>1e-6){cap[j]-=d;cap[j^1]+=d;return d;}}return 0;}
 while(bfs()){it.set(head);while(dfs(s,1e9)>1e-6){}}
 return Uint8Array.from(level.subarray(0,n),v=>v>=0?255:0);
}
function components(mask,w,h){
 const n=w*h,q=new Int32Array(n),seen=new Uint8Array(n),out=[];for(let i=0;i<n;i++){if(!mask[i]||seen[i])continue;let a=0,b=1,weight=0;q[0]=i;seen[i]=1;while(a<b){const j=q[a++],x=j%w,y=(j/w)|0;weight+=1-.45*Math.min(1,Math.hypot((x+.5-w/2)/(w/2),(y+.5-h/2)/(h/2)));for(const k of [x?j-1:-1,x<w-1?j+1:-1,y?j-w:-1,y<h-1?j+w:-1])if(k>=0&&mask[k]&&!seen[k]){seen[k]=1;q[b++]=k;}}out.push({pixels:q.slice(0,b),weight});}return out.sort((a,b)=>b.weight-a.weight);
}
export function proposeSubject(rgba,w,h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<3||h<3||w*h>512*512||rgba.length!==w*h*4)throw Error('Invalid foreground analysis image.');
 const n=w*h;let transparent=0,visible=0;for(let i=0;i<n;i++)if(rgba[i*4+3]<16)transparent++;else visible++;
 if(!visible)throw Error('No visible foreground subject detected.');
 if(transparent>n*.025&&visible<n*.975)return Uint8Array.from({length:n},(_,i)=>rgba[i*4+3]);
 const c=colors(rgba,w,h),border=[],central=[],hard=new Uint8Array(n),unary=new Float32Array(n),bgDistance=new Float32Array(n);
 const strip=Math.max(1,Math.round(Math.min(w,h)*.035));
 // Learn peripheral appearance from corners and outer side strips. The
 // center of top/bottom is not a mandatory background seed (cropped portraits).
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,u=(x+.5)/w,v=(y+.5)/h;if(rgba[i*4+3]<16){hard[i]=2;continue;}if((x<strip||x>=w-strip)&&(v<.18||v>.82)|| (y<strip||y>=h-strip)&&(u<.09||u>.91)||((x===0||x===w-1)&&v>.18&&v<.82))border.push(i);if(u>.16&&u<.84&&v>.1&&v<.94)central.push(i);}
 const bg=palette(c,border,16);if(!bg.length)throw Error('Foreground is ambiguous.');
 const noise=border.map(i=>nearest(c,i,bg)).sort((a,b)=>a-b),threshold=clamp(noise[Math.floor(noise.length*.85)]+7,8,48);
 for(let i=0;i<n;i++)bgDistance[i]=nearest(c,i,bg);
 let fgSeeds=central.filter(i=>bgDistance[i]>threshold*1.15);
 // Recover peripheral and low-contrast subjects instead of making a central crop mandatory.
 const minSeeds=Math.max(4,n*.002);
 if(fgSeeds.length<minSeeds){const interior=[];for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;if(!hard[i]&&bgDistance[i]>Math.max(5,threshold*.75))interior.push(i);}fgSeeds=interior;}
 if(fgSeeds.length<minSeeds)throw Error('Foreground is ambiguous; use Quick Selection or Select and Mask.');
 const fg=palette(c,fgSeeds,14);
 for(let i=0;i<n;i++){const x=i%w,y=(i/w)|0,u=(x+.5)/w,v=(y+.5)/h,d=bgDistance[i],f=nearest(c,i,fg),prior=1-Math.min(1,Math.hypot((u-.5)*2,(v-.53)*1.45));
  unary[i]=clamp((d-threshold)/Math.max(5,threshold*.65),-3,4)+clamp((d-f)/35,-1.7,1.7)+prior*.7-.35;
  if(d>threshold*1.65&&prior>.08)hard[i]=1;
  else if((u<.09||u>.91)&&(v<.09||v>.91)&&d<threshold*.7)hard[i]=2;
 }
 let mask=cut(w,h,c,unary,hard);
 // Refit foreground appearance using the proposal, then optimize again.
 // Background colors common to both classes are resolved by the edge graph.
 const positive=[],negative=[];for(let i=0;i<n;i++){if(mask[i])positive.push(i);else negative.push(i);}
 if(positive.length&&negative.length){const F=palette(c,positive,18),B=palette(c,negative,18);for(let i=0;i<n;i++){const fd=nearest(c,i,F),bd=nearest(c,i,B);unary[i]=unary[i]*.65+clamp((bd-fd)/22,-2,2);}mask=cut(w,h,c,unary,hard);}
 const groups=components(mask,w,h),best=groups[0];if(!best||best.pixels.length>n*.94||best.pixels.length<Math.max(4,n*.002))throw Error('Foreground is ambiguous; use Quick Selection or Select and Mask.');
 mask.fill(0);for(const group of groups){if(group.pixels.length<Math.max(4,n*.0015)||group.weight<best.weight*.10)continue;for(const i of group.pixels)mask[i]=rgba[i*4+3]>16?255:0;}return mask;
}
export function combineCoverage(old,next,mode){if(mode==='replace')return next.slice();const out=new Uint8Array(next.length);for(let i=0;i<out.length;i++){const a=old?.[i]??0,b=next[i];out[i]=mode==='add'?Math.max(a,b):Math.round(a*(255-b)/255);}return out;}
export function resampleCoverage(mask,w,h,W,H){if(mask.length!==w*h||W<1||H<1)throw Error('Invalid coverage dimensions');if(w===W&&h===H)return mask.slice();const out=new Uint8Array(W*H);for(let y=0;y<H;y++){const fy=clamp((y+.5)*h/H-.5,0,h-1),y0=Math.floor(fy),y1=Math.min(y0+1,h-1),dy=fy-y0;for(let x=0;x<W;x++){const fx=clamp((x+.5)*w/W-.5,0,w-1),x0=Math.floor(fx),x1=Math.min(x0+1,w-1),dx=fx-x0;out[y*W+x]=Math.round((mask[y0*w+x0]*(1-dx)+mask[y0*w+x1]*dx)*(1-dy)+(mask[y1*w+x0]*(1-dx)+mask[y1*w+x1]*dx)*dy);}}return out;}
export function blendCoverage(target,original,coverage){for(let i=0;i<coverage.length;i++){const a=coverage[i]/255;if(a===1)continue;const j=i*4,oa=original[j+3]/255,ta=target[j+3]/255,alpha=oa*(1-a)+ta*a;for(let k=0;k<3;k++)target[j+k]=alpha?Math.round((original[j+k]*oa*(1-a)+target[j+k]*ta*a)/alpha):0;target[j+3]=Math.round(alpha*255);}}

// Match the training letterbox exactly. Keep portrait and landscape geometry
// instead of stretching a person into a square tensor.
export function subjectLetterbox(w,h,W,H){if(![w,h,W,H].every(v=>Number.isInteger(v)&&v>0))throw Error('Invalid subject dimensions');const scale=Math.min(W/w,H/h),width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));return {x:Math.floor((W-width)/2),y:Math.floor((H-height)/2),width,height};}
export function unletterboxCoverage(mask,W,H,box,w,h){if(mask.length!==W*H||box.x<0||box.y<0||box.x+box.width>W||box.y+box.height>H)throw Error('Invalid model crop');const crop=new Uint8Array(box.width*box.height);for(let y=0;y<box.height;y++)crop.set(mask.subarray((box.y+y)*W+box.x,(box.y+y)*W+box.x+box.width),y*box.width);return resampleCoverage(crop,box.width,box.height,w,h);}
// Semantic confidence is authoritative outside the uncertain boundary.
// Color matting may refine details but must not delete recognized body parts.
export function preserveSemanticCoverage(initial,refined,rgba){if(initial.length!==refined.length||rgba.length!==initial.length*4)throw Error('Invalid semantic coverage');return Uint8Array.from(initial,(a,i)=>{if(!rgba[i*4+3])return 0;const limit=a>=240||a<=15?24:96;return clamp(refined[i],Math.max(0,a-limit),Math.min(255,a+limit));});}

// An inferred probability is not yet a selection mask. Remove the faint
// nonzero neural haze around confident background while retaining soft edges.
export function semanticSelectionCoverage(mask,rgba,w,h){if(mask.length!==w*h||rgba.length!==w*h*4)throw Error('Invalid semantic mask');const out=new Uint8Array(mask.length),dist=new Uint8Array(mask.length).fill(255),q=new Int32Array(mask.length);let head=0,tail=0;const radius=Math.max(3,Math.min(20,Math.ceil(Math.max(w,h)/128)));for(let i=0;i<mask.length;i++){if(mask[i]>=128&&rgba[i*4+3]){dist[i]=0;q[tail++]=i;}}while(head<tail){const i=q[head++],d=dist[i];if(d>=radius)continue;const x=i%w,y=(i/w)|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X<0||X>=w||Y<0||Y>=h)continue;const k=Y*w+X;if(dist[k]!==255||mask[k]<18||!rgba[k*4+3])continue;dist[k]=d+1;q[tail++]=k;}}for(let i=0;i<mask.length;i++){if(dist[i]===255)continue;const v=mask[i];out[i]=Math.round(clamp((v-16)*255/(245-16),0,255));}return out;}
