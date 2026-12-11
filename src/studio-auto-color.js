// Local image statistics for automatic correction and compositing. No model or network.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lum=(r,g,b)=>.2126*r+.7152*g+.0722*b;
export function imageStatistics(data,w,h){const bins=new Float64Array(256),rgb=[0,0,0],sq=[0,0,0];let weight=0,l=0,s=0,mx=0,my=0,xx=0,yy=0,xy=0,xl=0,yl=0;const step=Math.max(1,Math.floor(Math.sqrt(w*h/65536)));for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){const i=(y*w+x)*4,a=data[i+3]/255;if(a<.25)continue;const r=data[i],g=data[i+1],b=data[i+2],v=lum(r,g,b),u=(x+.5)/w-.5,z=(y+.5)/h-.5;weight+=a;l+=v*a;s+=(Math.max(r,g,b)-Math.min(r,g,b))*a;bins[Math.round(v)]+=a;for(let k=0;k<3;k++){rgb[k]+=data[i+k]*a;sq[k]+=data[i+k]**2*a;}mx+=u*a;my+=z*a;xx+=u*u*a;yy+=z*z*a;xy+=u*z*a;xl+=u*v*a;yl+=z*v*a;}if(weight<16)return null;const mean=l/weight,avg=rgb.map(v=>v/weight),std=sq.map((v,i)=>Math.sqrt(Math.max(0,v/weight-avg[i]**2)));function quantile(q){let sum=0;for(let i=0;i<256;i++){sum+=bins[i];if(sum>=weight*q)return i;}return 255;}const a=xx/weight-(mx/weight)**2,b=xy/weight-mx*my/weight**2,c=yy/weight-(my/weight)**2,d=xl/weight-mx*mean/weight,e=yl/weight-my*mean/weight,det=a*c-b*b;const gradient=det>1e-6?[(c*d-b*e)/det,(a*e-b*d)/det]:[0,0];return {mean,rgb:avg,std,saturation:s/weight,lo:quantile(.05),hi:quantile(.95),quantiles:[.05,.25,.5,.75,.95].map(quantile),gradient,weight};}
export function autoCorrections(s,scope='all'){if(!s)return {};const mean=(s.rgb[0]+s.rgb[1]+s.rgb[2])/3,neutral=s.saturation<90;const white={temperature:neutral?clamp((s.rgb[2]-s.rgb[0])*.55,-35,35):0,tint:neutral?clamp((s.rgb[1]-(s.rgb[0]+s.rgb[2])/2)*.8,-30,30):0};const tone={exposure:clamp(Math.log2(112/Math.max(20,s.mean))*.45,-.75,.75),shadows:clamp((30-s.lo)*.8,-15,35),highlights:clamp((220-s.hi)*.45,-30,15),contrast:clamp(100+(160-(s.hi-s.lo))*.12,92,115)};if(scope==='white')return white;if(scope==='tone')return tone;if(scope==='color')return {vibrance:clamp((65-s.saturation)*.35,-15,25)};return {...white,...tone,vibrance:clamp((65-s.saturation)*.35,-15,25)};}
export function matchCorrections(source,target,strength=1){if(!source||!target)return null;const gain=source.rgb.map((v,k)=>clamp(target.std[k]/Math.max(12,source.std[k]),.65,1.5));const offset=source.rgb.map((v,k)=>clamp(target.rgb[k]-v*gain[k],-100,100));return {matchRedGain:100+(gain[0]-1)*100*strength,matchGreenGain:100+(gain[1]-1)*100*strength,matchBlueGain:100+(gain[2]-1)*100*strength,matchRedOffset:offset[0]*strength,matchGreenOffset:offset[1]*strength,matchBlueOffset:offset[2]*strength};}
export function matchLighting(source,target){if(!source||!target)return null;const dx=target.gradient[0]-source.gradient[0],dy=target.gradient[1]-source.gradient[1],m=Math.hypot(dx,dy);return {lightAngle:(Math.atan2(dy,dx)*180/Math.PI+360)%360,lightStrength:clamp(m/1.4,0,80),lightSoftness:70};}
export function rgbHistogram(data){const bins=Array.from({length:3},()=>new Float64Array(256));for(let i=0;i<data.length;i+=4){const a=data[i+3]/255;if(a)for(let k=0;k<3;k++)bins[k][data[i+k]]+=a;}return bins;}

// Robust residual tone matching after the existing RGB correction. Solve
// a regularized three-band fit using quantiles; cap extreme transfer.
export function toneMatchCorrections(source,target,strength=1){
 if(!source||!target)return null;
 const gains=matchCorrections(source,target,strength);
 const meanGain=(gains.matchRedGain+gains.matchGreenGain+gains.matchBlueGain)/300;
 const offset=lum(gains.matchRedOffset,gains.matchGreenOffset,gains.matchBlueOffset);
 const A=Array.from({length:3},(_,i)=>Array.from({length:4},(_,j)=>i===j?.2:0));
 for(let i=0;i<5;i++){const x=clamp(source.quantiles[i]*meanGain+offset,0,255),t=x/255,v=[(1-t)**2,4*t*(1-t),t*t],d=clamp(target.quantiles[i]-x,-65,65)*strength;for(let j=0;j<3;j++){for(let k=0;k<3;k++)A[j][k]+=v[j]*v[k];A[j][3]+=v[j]*d;}}
 for(let i=0;i<3;i++){let pivot=i;for(let j=i+1;j<3;j++)if(Math.abs(A[j][i])>Math.abs(A[pivot][i]))pivot=j;[A[i],A[pivot]]=[A[pivot],A[i]];const divisor=A[i][i];for(let k=i;k<4;k++)A[i][k]/=divisor;for(let j=0;j<3;j++)if(j!==i){const m=A[j][i];for(let k=i;k<4;k++)A[j][k]-=m*A[i][k];}}
 const chroma=clamp((target.saturation-source.saturation)/Math.max(25,source.saturation)*35,-35,35)*strength;
 return Object.fromEntries(Object.entries({...gains,matchShadow:clamp(A[0][3],-65,65),matchMidtone:clamp(A[1][3],-65,65),matchHighlight:clamp(A[2][3],-65,65),matchSaturation:chroma}).map(([key,value])=>[key,value===0?0:value]));
}
// Optional source-like reference weighting keeps unrelated background colors
// from dominating a composite. This is a color similarity filter, not a
// semantic detector or a face-recognition system.
export function referenceWeights(data,source){const out=data.slice(),mean=source.rgb,base=lum(...mean),chroma=mean.map(v=>v-base);for(let i=0;i<out.length;i+=4){if(!out[i+3])continue;const y=lum(out[i],out[i+1],out[i+2]),distance=Math.hypot(...chroma.map((v,k)=>out[i+k]-y-v));const weight=Math.exp(-distance*distance/(2*42**2));out[i+3]*=.08+.92*weight;}return out;}
