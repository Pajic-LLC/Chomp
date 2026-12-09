// Editor-only perceptual color metric and measured subpixel edge reconstruction.
// Oklab transformation follows the published D65 linear-sRGB matrices.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const linear=v=>{v=clamp(v/255,0,1);return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};
export function labColor(c){const r=linear(c[0]),g=linear(c[1]),b=linear(c[2]);const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s,c[3]/255];}
const dist=(a,b)=>((a[0]-b[0])**2+1.2*((a[1]-b[1])**2+(a[2]-b[2])**2)+.20*(a[3]-b[3])**2)*65025;
export function perceptualMetric(){const cache=new Map();return (a,b)=>{const get=c=>{const key=c.map(v=>Math.round(v)).join(',');let p=cache.get(key);if(!p){p=labColor(c);if(cache.size<131072)cache.set(key,p);}return p;};return dist(get(a),get(b));};}
// Reconstruct coverage only at boundaries with the actual adjacent palette
// entries. Keep the label topology intact, including counters and thin strokes.
export function colorCoverage(image,indices,palette,color){
 const {width:w,height:h,data:d}=image,n=w*h,out=new Uint8Array(n),ink=palette[color];if(!ink)return out;
 const metric=perceptualMetric();let maximum=0;for(let p=3;p<d.length;p+=4)maximum=Math.max(maximum,d[p]);const alpha=Math.max(1,ink[3]);
 for(let i=0;i<n;i++){const c=indices[i],x=i%w,y=(i-x)/w,p=i*4;const neighbors=[x?indices[i-1]:-1,x+1<w?indices[i+1]:-1,y?indices[i-w]:-1,y+1<h?indices[i+w]:-1];if(c!==color&&!neighbors.includes(color))continue;
 const actual=[d[p],d[p+1],d[p+2],d[p+3]];if(c===color&&!neighbors.some(k=>k!==color)){out[i]=255;continue;}
 if(c===-1||c===color&&neighbors.includes(-1)){const coverage=clamp(d[p+3]/alpha,0,1);if(c===color){out[i]=Math.max(128,Math.round(255*coverage));}else out[i]=Math.min(127,Math.round(255*coverage));continue;}
 const candidates=c===color?neighbors.filter(k=>k>=0&&k!==color):[c];let best=-1,score=Infinity;for(const k of candidates){const v=metric(actual,palette[k]);if(v<score){best=k;score=v;}}if(best<0){out[i]=c===color?255:0;continue;}
 const a=palette[best],delta=ink.map((v,k)=>v-a[k]),den=delta.reduce((sum,v,k)=>sum+v*v*(k===3?.6:1),0);if(!den){out[i]=c===color?255:0;continue;}const t=clamp(delta.reduce((sum,v,k)=>sum+v*(actual[k]-a[k])*(k===3?.6:1),0)/den,0,1);out[i]=c===color?Math.max(128,Math.round(t*255)):Math.min(127,Math.round(t*255));
 }
 return out;
}
// Integral-image background estimation for scanned paper, including shadows.
export function normalizePaper(image,radius=24){const {width:w,height:h,data:d}=image,stride=w+1,sum=new Float64Array((w+1)*(h+1));for(let y=1;y<=h;y++){let row=0;for(let x=1;x<=w;x++){const p=((y-1)*w+x-1)*4;row+=.2126*d[p]+.7152*d[p+1]+.0722*d[p+2];sum[y*stride+x]=sum[(y-1)*stride+x]+row;}}const out=new Uint8ClampedArray(d);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const x0=Math.max(0,x-radius),y0=Math.max(0,y-radius),x1=Math.min(w,x+radius+1),y1=Math.min(h,y+radius+1),mean=(sum[y1*stride+x1]-sum[y0*stride+x1]-sum[y1*stride+x0]+sum[y0*stride+x0])/((x1-x0)*(y1-y0)),p=(y*w+x)*4;for(let c=0;c<3;c++)out[p+c]=clamp(d[p+c]+(220-mean)*.85,0,255);}return {width:w,height:h,data:out};}
export function fidelityScore(source,rendered){if(source.length!==rendered.length||source.length%4)throw Error('Invalid comparison.');let error=0,alpha=0;for(let i=0;i<source.length;i+=4){const a=source[i+3]/255,b=rendered[i+3]/255;alpha+=Math.abs(a-b);for(let k=0;k<3;k++)error+=Math.abs(source[i+k]*a-rendered[i+k]*b)/255;}const pixels=source.length/4;return {colorError:error/(pixels*3),alphaError:alpha/pixels};}
