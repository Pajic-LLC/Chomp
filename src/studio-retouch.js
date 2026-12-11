// Local raster edits use the original stroke snapshot and maximum coverage;
// moving slowly or receiving duplicate pointer events must not amplify a dab.
export const retouchTools=['sharpen','soften','smudge','lighten','darken','saturate','desaturate','pixel-paint'];
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function retouchSegment(data,original,coverage,w,h,a,b,{mode,radius=16,strength=.5,hardness=.55,selection=null,selectionAlpha=null,color=[0,0,0,255]}={}){
 if(!retouchTools.includes(mode)||!Number.isFinite(radius)||!a.every(Number.isFinite)||!b.every(Number.isFinite))return {changed:0,x:0,y:0,width:0,height:0};
 radius=clamp(radius,.5,256);strength=clamp(strength,0,1);hardness=clamp(hardness,0,1);
 const pixel=mode==='pixel-paint',smudge=mode==='smudge',local=mode==='soften'||mode==='sharpen';if(pixel){const offset=Math.round(radius*2)%2===0?.5:0;a=[a[0]+offset,a[1]+offset];b=[b[0]+offset,b[1]+offset];}const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy),len2=len*len;
 if(smudge&&len<.01)return {changed:0,x:0,y:0,width:0,height:0};
 const extent=pixel?radius*1.42:radius,x0=clamp(Math.floor(Math.min(a[0],b[0])-extent),0,w),y0=clamp(Math.floor(Math.min(a[1],b[1])-extent),0,h),x1=clamp(Math.ceil(Math.max(a[0],b[0])+extent),0,w),y1=clamp(Math.ceil(Math.max(a[1],b[1])+extent),0,h);
 let changed=0;
 const shift=smudge?Math.min(radius*.65,len):0,sx=smudge?dx/len*shift:0,sy=smudge?dy/len*shift:0;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const i=y*w+x,p=i*4;if(selection&&!selection[i])continue;
  const t=len2?clamp(((x+.5-a[0])*dx+(y+.5-a[1])*dy)/len2,0,1):0;
  const ex=x+.5-a[0]-t*dx,ey=y+.5-a[1]-t*dy,dist=pixel?Math.max(Math.abs(ex),Math.abs(ey)):Math.hypot(ex,ey);
  if(pixel?dist>=radius&&!(radius===.5&&dist===0):dist>radius)continue;
  // Hard square blocks for pixel art; smooth falloff for photographic tools.
  const falloff=pixel||dist<=radius*hardness?1:clamp((radius-dist)/Math.max(.001,radius*(1-hardness)),0,1);
  const amount=Math.round((selectionAlpha?selectionAlpha[i]:255)*strength*falloff);if(!amount||amount<=coverage[i])continue;
  coverage[i]=amount;const mix=amount/255,alpha=original[p+3]/255;
  if(!pixel&&!alpha)continue;
  let r=original[p],g=original[p+1],b0=original[p+2],outA=original[p+3];
  let rr=r,gg=g,bb=b0;
  if(pixel){const sa=(color[3]??255)/255*mix,oa=sa+alpha*(1-sa);if(!oa)continue;rr=(color[0]*sa+r*alpha*(1-sa))/oa;gg=(color[1]*sa+g*alpha*(1-sa))/oa;bb=(color[2]*sa+b0*alpha*(1-sa))/oa;outA=Math.round(oa*255);}
  else if(local){let sr=0,sg=0,sb=0,weight=0;for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){const q=(clamp(y+oy,0,h-1)*w+clamp(x+ox,0,w-1))*4,wt=original[q+3]*(ox===0?2:1)*(oy===0?2:1);sr+=original[q]*wt;sg+=original[q+1]*wt;sb+=original[q+2]*wt;weight+=wt;}if(!weight)continue;const k=mode==='sharpen'?-1.6:1;rr=r+(sr/weight-r)*k*mix;gg=g+(sg/weight-g)*k*mix;bb=b0+(sb/weight-b0)*k*mix;}
  else if(smudge){const q=(clamp(Math.round(y-sy),0,h-1)*w+clamp(Math.round(x-sx),0,w-1))*4,wt=mix*original[q+3]/255;rr=r+(original[q]-r)*wt;gg=g+(original[q+1]-g)*wt;bb=b0+(original[q+2]-b0)*wt;}
  else if(mode==='lighten'){rr=r+(255-r)*mix*.65;gg=g+(255-g)*mix*.65;bb=b0+(255-b0)*mix*.65;}
  else if(mode==='darken'){rr=r*(1-mix*.65);gg=g*(1-mix*.65);bb=b0*(1-mix*.65);}
  else {const lum=.2126*r+.7152*g+.0722*b0,k=mode==='saturate'?1+mix:1-mix;rr=lum+(r-lum)*k;gg=lum+(g-lum)*k;bb=lum+(b0-lum)*k;}
  const nr=clamp(Math.round(rr),0,255),ng=clamp(Math.round(gg),0,255),nb=clamp(Math.round(bb),0,255);
  if(data[p]!==nr||data[p+1]!==ng||data[p+2]!==nb||data[p+3]!==outA){data[p]=nr;data[p+1]=ng;data[p+2]=nb;data[p+3]=outA;changed++;}
 }
 return {changed,x:x0,y:y0,width:x1-x0,height:y1-y0};
}
export function eraseColorMask(data,mask){let changed=0;for(let i=0;i<mask.length;i++)if(mask[i]&&data[i*4+3]){data[i*4+3]=0;changed++;}return changed;}
