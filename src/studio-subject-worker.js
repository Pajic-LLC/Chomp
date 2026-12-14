import {proposeSubject,resampleCoverage,preserveSemanticCoverage,semanticSelectionCoverage} from './studio-subject.js';
import {refineMatte} from './studio-matte.js';
self.onmessage=({data})=>{try{
 const rgba=new Uint8ClampedArray(data.rgba),{w,h}=data;if(rgba.length!==w*h*4||w*h>2048*2048)throw Error('Invalid subject image.');
 const scale=Math.min(1,320/Math.max(w,h)),W=Math.max(3,Math.round(w*scale)),H=Math.max(3,Math.round(h*scale));
 const mask=data.initial?new Uint8Array(data.initial):(()=>{
  const small=new Uint8ClampedArray(W*H*4);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const x0=Math.floor(x*w/W),x1=Math.max(x0+1,Math.floor((x+1)*w/W)),y0=Math.floor(y*h/H),y1=Math.max(y0+1,Math.floor((y+1)*h/H)),sum=[0,0,0,0];let n=0;for(let yy=y0;yy<Math.min(h,y1);yy++)for(let xx=x0;xx<Math.min(w,x1);xx++){const j=(yy*w+xx)*4;for(let k=0;k<4;k++)sum[k]+=rgba[j+k];n++;}for(let k=0;k<4;k++)small[(y*W+x)*4+k]=sum[k]/Math.max(1,n);}
  return resampleCoverage(proposeSubject(small,W,H),W,H,w,h);
 })();
 const refined=refineMatte(rgba,mask,w,h,{smart:true,radius:Math.max(2,Math.min(12,Math.ceil(Math.max(w,h)/256)*2))});
 const result=data.initial?semanticSelectionCoverage(preserveSemanticCoverage(mask,refined,rgba),rgba,w,h):refined;
 self.postMessage({mask:result.buffer},[result.buffer]);
}catch(e){self.postMessage({error:e.message});}};
