const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function blur(src,w,h,r){if(!r)return Float32Array.from(src);const a=new Float32Array(src.length),b=new Float32Array(src.length),n=2*r+1;for(let y=0;y<h;y++){let sum=0;for(let i=-r;i<=r;i++)sum+=src[y*w+clamp(i,0,w-1)];for(let x=0;x<w;x++){a[y*w+x]=sum/n;sum+=src[y*w+clamp(x+r+1,0,w-1)]-src[y*w+clamp(x-r,0,w-1)];}}for(let x=0;x<w;x++){let sum=0;for(let i=-r;i<=r;i++)sum+=a[clamp(i,0,h-1)*w+x];for(let y=0;y<h;y++){b[y*w+x]=sum/n;sum+=a[clamp(y+r+1,0,h-1)*w+x]-a[clamp(y-r,0,h-1)*w+x];}}return b;}
// Estimate foreground/background colors from confident neighbors only, and
// project uncertain pixels onto their local color line. Keep confident interiors
// and exteriors unchanged. This is edge-aware color matting, not an ML model.
export function refineMatte(rgba,mask,w,h,{radius=8,smooth=0,feather=0,shift=0,contrast=0,smart=true,region=null}={}){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>2048*2048||rgba.length!==w*h*4||mask.length!==w*h)throw Error('Invalid matte dimensions.');
 const n=w*h,r=clamp(Math.round(radius),1,48),base=Float32Array.from(mask,v=>v/255),neighborhood=blur(base,w,h,r),out=new Float32Array(n);
 const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,p=i*4,a=base[i],local=neighborhood[i];let v=a;
  if((smart||region?.[i])&&local>0.003&&local<.997){let fr=0,fg=0,fb=0,br=0,bg=0,bb=0,fw=0,bw=0;
   for(const [dx,dy] of dirs)for(const step of [Math.max(1,Math.round(r/3)),r,Math.min(2*r,64)]){const j=clamp(y+dy*step,0,h-1)*w+clamp(x+dx*step,0,w-1),k=j*4,confidence=base[j],weight=1/(1+step);if(confidence>.94&&rgba[k+3]>20){fr+=rgba[k]*weight;fg+=rgba[k+1]*weight;fb+=rgba[k+2]*weight;fw+=weight;}else if(confidence<.06){br+=rgba[k]*weight;bg+=rgba[k+1]*weight;bb+=rgba[k+2]*weight;bw+=weight;}}
   if(fw&&bw){fr/=fw;fg/=fw;fb/=fw;br/=bw;bg/=bw;bb/=bw;const dr=fr-br,dg=fg-bg,db=fb-bb,den=dr*dr+dg*dg+db*db;if(den>225){const estimate=clamp(((rgba[p]-br)*dr+(rgba[p+1]-bg)*dg+(rgba[p+2]-bb)*db)/den,0,1);const trust=clamp(den/2500,.2,1);const mix=smart?trust:trust*region[i]/255;v=a*(1-mix)+estimate*mix;}}
  }out[i]=v;
 }
 let next=out;const smoothing=clamp(Math.round(smooth),0,16);if(smoothing){const averaged=blur(next,w,h,smoothing);next=Float32Array.from(averaged,v=>clamp((v-.25)*2,0,1));}const softness=clamp(Math.round(feather),0,32);if(softness)next=blur(next,w,h,softness);
 const offset=clamp(shift,-100,100)/100,curve=1+clamp(contrast,0,100)/20;
 return Uint8Array.from(next,(v,i)=>rgba[i*4+3]===0?0:Math.round(clamp((clamp(v+offset*4*v*(1-v),0,1)-.5)*curve+.5,0,1)*255));
}
export function paintMatte(mask,w,h,x,y,r,add){const rr=r*r;for(let py=Math.max(0,Math.floor(y-r));py<Math.min(h,Math.ceil(y+r));py++)for(let px=Math.max(0,Math.floor(x-r));px<Math.min(w,Math.ceil(x+r));px++){const d=(px-x)**2+(py-y)**2;if(d>rr)continue;const i=py*w+px,a=clamp((1-Math.sqrt(d)/r)*4,0,1);mask[i]=Math.round(mask[i]*(1-a)+(add?255:0)*a);}}

// Color-connected strokes restrict quick selection to pixels similar to the sampled brush center.
export function paintQuickMatte(mask,rgba,w,h,x,y,r,add){const sx=clamp(Math.floor(x),0,w-1),sy=clamp(Math.floor(y),0,h-1),left=Math.max(0,Math.floor(x-r)),top=Math.max(0,Math.floor(y-r)),right=Math.min(w,Math.ceil(x+r+1)),bottom=Math.min(h,Math.ceil(y+r+1)),rw=right-left,rh=bottom-top;if(!rw||!rh||sx<left||sx>=right||sy<top||sy>=bottom)return;const visited=new Uint8Array(rw*rh),queue=new Int32Array(rw*rh),seed=(sy-top)*rw+sx-left,ref=(sy*w+sx)*4;let head=0,tail=1;queue[0]=seed;visited[seed]=1;while(head<tail){const k=queue[head++],px=k%rw+left,py=Math.floor(k/rw)+top,i=py*w+px,p=i*4;if((px-x)**2+(py-y)**2>r*r||Math.hypot(rgba[p]-rgba[ref],rgba[p+1]-rgba[ref+1],rgba[p+2]-rgba[ref+2])>85)continue;mask[i]=add?255:0;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=px+dx-left,ny=py+dy-top;if(nx<0||ny<0||nx>=rw||ny>=rh)continue;const q=ny*rw+nx;if(!visited[q]){visited[q]=1;queue[tail++]=q;}}}}

// Recover edge colors by estimating nearby background color; preserve opaque interiors.
export function decontaminateMatte(rgba,mask,w,h,strength=1){const out=new Uint8ClampedArray(rgba),dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,a=mask[i]/255,j=i*4;if(a<=.02||a>=.98)continue;let sums=[0,0,0],total=0;for(const [dx,dy] of dirs)for(const d of [2,5,10,20]){const xx=x+dx*d,yy=y+dy*d;if(xx<0||yy<0||xx>=w||yy>=h)continue;const k=yy*w+xx;if(mask[k]>12||rgba[k*4+3]<16)continue;const weight=1/d;for(let c=0;c<3;c++)sums[c]+=rgba[k*4+c]*weight;total+=weight;}if(!total)continue;const t=clamp(strength,0,1)*Math.min(1,a*5);for(let c=0;c<3;c++){const estimate=clamp((rgba[j+c]-(1-a)*sums[c]/total)/Math.max(.1,a),0,255);out[j+c]=Math.round(rgba[j+c]*(1-t)+estimate*t);}}return out;}

// Preview a painted strip at analysis resolution without recalculating the
// entire image on every pointer event. Include the same color-sampling halo
// as the full worker and write only the affected brush region.
export function refineMatteRegion(rgba,base,region,out,w,h,bounds,radius){const x=Math.max(0,bounds.x),y=Math.max(0,bounds.y),right=Math.min(w,bounds.right),bottom=Math.min(h,bounds.bottom);if(right<=x||bottom<=y)return;const halo=Math.max(2,Math.ceil(radius)*2+2),left=Math.max(0,x-halo),top=Math.max(0,y-halo),W=Math.min(w,right+halo)-left,H=Math.min(h,bottom+halo)-top;const pixels=new Uint8ClampedArray(W*H*4),mask=new Uint8Array(W*H),local=new Uint8Array(W*H);for(let j=0;j<H;j++){const i=(top+j)*w+left;pixels.set(rgba.subarray(i*4,(i+W)*4),j*W*4);mask.set(base.subarray(i,i+W),j*W);local.set(region.subarray(i,i+W),j*W);}const next=refineMatte(pixels,mask,W,H,{smart:false,region:local,radius});for(let j=y;j<bottom;j++)for(let i=x;i<right;i++)if(region[j*w+i])out[j*w+i]=next[(j-top)*W+i-left];}
