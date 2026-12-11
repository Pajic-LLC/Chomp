// Dependency-free foreground proposal for platforms without native ML.
 // It deliberately abstains on low-contrast or ambiguous photographs.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export function proposeSubject(rgba,w,h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<3||h<3||w*h>512*512||rgba.length!==w*h*4)throw Error('Invalid foreground analysis image.');
 const n=w*h,mask=new Uint8Array(n),border=[],step=Math.max(1,Math.floor(Math.max(w,h)/128));let visible=0,transparent=0;
 for(let i=0;i<n;i++){if(rgba[i*4+3]>16)visible++;else transparent++;}
 if(transparent>n*.025&&visible>n*.005&&visible<n*.975){for(let i=0;i<n;i++)mask[i]=rgba[i*4+3]?255:0;return mask;}
 const add=(x,y)=>{const i=(y*w+x)*4;if(rgba[i+3]>16)border.push([rgba[i],rgba[i+1],rgba[i+2]]);};
 for(let x=0;x<w;x+=step){add(x,0);add(x,h-1);}for(let y=step;y<h-1;y+=step){add(0,y);add(w-1,y);}
 if(!border.length)throw Error('No foreground subject detected.');
 // Quantize border colors and retain common background clusters.
 const bins=new Map();for(const c of border){const k=c.map(v=>v>>5).join(',');let b=bins.get(k);if(!b)bins.set(k,b=[0,0,0,0]);for(let i=0;i<3;i++)b[i]+=c[i];b[3]++;}
 const colors=[...bins.values()].sort((a,b)=>b[3]-a[3]).slice(0,12).filter(b=>b[3]>=Math.max(2,border.length*.018)).map(b=>b.slice(0,3).map(v=>v/b[3]));if(!colors.length)throw Error('Foreground is ambiguous; start with Quick Selection.');
 const dist=(r,g,b)=>Math.sqrt(Math.min(...colors.map(c=>(r-c[0])**2+(g-c[1])**2+(b-c[2])**2)));
 const noise=border.map(c=>dist(...c)).sort((a,b)=>a-b),threshold=clamp(noise[Math.floor(noise.length*.80)]+27,30,100),score=new Float32Array(n),bg=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0;
 for(let i=0;i<n;i++){const j=i*4;score[i]=dist(rgba[j],rgba[j+1],rgba[j+2]);}
 const seed=i=>{if(!bg[i]){bg[i]=1;queue[tail++]=i;}};
 for(let x=0;x<w;x++){seed(x);seed((h-1)*w+x);}for(let y=1;y<h-1;y++){seed(y*w);seed(y*w+w-1);}
 while(head<tail){const i=queue[head++],x=i%w,y=(i/w)|0;for(const j of [x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1])if(j>=0&&!bg[j]&&(score[j]<threshold||rgba[j*4+3]<16))seed(j);}
 const seen=new Uint8Array(n),components=[];for(let i=0;i<n;i++){if(bg[i]||seen[i]||rgba[i*4+3]<16)continue;head=0;tail=1;queue[0]=i;seen[i]=1;let weight=0,contrast=0;while(head<tail){const j=queue[head++],x=j%w,y=(j/w)|0;weight+=1-.55*Math.min(1,Math.hypot((x-w/2)/(w/2),(y-h/2)/(h/2)));contrast+=score[j];for(const k of [x?j-1:-1,x<w-1?j+1:-1,y?j-w:-1,y<h-1?j+w:-1])if(k>=0&&!bg[k]&&!seen[k]&&rgba[k*4+3]>=16){seen[k]=1;queue[tail++]=k;}}if(tail>=Math.max(6,n*.003))components.push({pixels:queue.slice(0,tail),weight,contrast:contrast/tail});}
 components.sort((a,b)=>b.weight-a.weight);const best=components[0];if(!best||best.pixels.length>n*.88||best.contrast<threshold*.8)throw Error('Foreground is ambiguous; start with Quick Selection or use Select and Mask.');
 for(const c of components){if(c.weight<best.weight*.22||c.contrast<threshold*.8)continue;for(const i of c.pixels)mask[i]=255;}
 return mask;
}
export function combineCoverage(old,next,mode){if(mode==='replace')return next.slice();const out=new Uint8Array(next.length);for(let i=0;i<out.length;i++){const a=old?.[i]??0,b=next[i];out[i]=mode==='add'?Math.max(a,b):Math.round(a*(255-b)/255);}return out;}
export function resampleCoverage(mask,w,h,W,H){if(mask.length!==w*h||W<1||H<1)throw Error('Invalid coverage dimensions');if(w===W&&h===H)return mask.slice();const out=new Uint8Array(W*H);for(let y=0;y<H;y++){const fy=clamp((y+.5)*h/H-.5,0,h-1),y0=Math.floor(fy),y1=Math.min(y0+1,h-1),dy=fy-y0;for(let x=0;x<W;x++){const fx=clamp((x+.5)*w/W-.5,0,w-1),x0=Math.floor(fx),x1=Math.min(x0+1,w-1),dx=fx-x0;out[y*W+x]=Math.round((mask[y0*w+x0]*(1-dx)+mask[y0*w+x1]*dx)*(1-dy)+(mask[y1*w+x0]*(1-dx)+mask[y1*w+x1]*dx)*dy);}}return out;}
export function blendCoverage(target,original,coverage){for(let i=0;i<coverage.length;i++){const a=coverage[i]/255;if(a===1)continue;const j=i*4,oa=original[j+3]/255,ta=target[j+3]/255,alpha=oa*(1-a)+ta*a;for(let k=0;k<3;k++)target[j+k]=alpha?Math.round((original[j+k]*oa*(1-a)+target[j+k]*ta*a)/alpha):0;target[j+3]=Math.round(alpha*255);}}
