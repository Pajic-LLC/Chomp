// Device-independent pencil input. The platform adapter supplies real samples;
// never synthesize pressure or iPad-only hardware gestures from mouse input.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const number=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
export const stylusDefaults=Object.freeze({pressure:true,tilt:true,response:'balanced',touchNavigation:true});
export function stylusSettings(raw){return {pressure:raw?.pressure!==false,tilt:raw?.tilt!==false,response:['soft','balanced','firm'].includes(raw?.response)?raw.response:'balanced',touchNavigation:raw?.touchNavigation!==false};}
export function penSample(event,settings=stylusDefaults,previous=null){
 if(event.pointerType!=='pen')return null;
 const p=clamp(number(event.pressure,.5),0,1),tx=clamp(number(event.tiltX),-90,90),ty=clamp(number(event.tiltY),-90,90),tw=clamp(number(event.twist),0,359);
 // Pointer-up reports zero by specification. Preserve the last contact sample.
 if((event.type==='pointerup'||event.type==='lostpointercapture')&&previous)return [...previous];
 const exponent={soft:.45,balanced:.7,firm:1.35}[settings.response]||.7;
 const force=settings.pressure?.12+.88*Math.pow(p,exponent):1;
 const tilt=settings.tilt?Math.min(1,Math.hypot(tx,ty)/90):0;
 return [p,tx,ty,tw,clamp(force+(1-force)*tilt*.65,.12,1)];
}
export function validPenSamples(samples,points){return Array.isArray(samples)&&samples.length===points.length&&samples.every(s=>Array.isArray(s)&&s.length===5&&s.every(Number.isFinite)&&s[0]>=0&&s[0]<=1&&s[1]>=-90&&s[1]<=90&&s[2]>=-90&&s[2]<=90&&s[3]>=0&&s[3]<=359&&s[4]>=.12&&s[4]<=1);}
export function penEvents(e){if(e.pointerType!=='pen')return [e];try{const samples=e.getCoalescedEvents?.()||[];return samples.length?samples.slice(-128):[e];}catch{return [e];}}
// Shared filled outline for Canvas and SVG. All subpaths have the same winding
// so overlapping samples do not multiply layer opacity.
export function penOutline(points,samples,size,tip='round'){
 if(!validPenSamples(samples,points)||!points.length||!Number.isFinite(size)||size<=0)return '';
 const num=v=>String(Math.round(v*1000)/1000),xy=(x,y)=>num(x)+' '+num(y),parts=[];
 const radii=samples.map(s=>size*s[4]/2);
 for(let i=0;i<points.length;i++){
  const [x,y]=points[i],r=radii[i];
  if(tip==='square')parts.push('M'+xy(x-r,y-r)+'L'+xy(x+r,y-r)+'L'+xy(x+r,y+r)+'L'+xy(x-r,y+r)+'Z');
  else parts.push('M'+xy(x+r,y)+'A'+num(r)+' '+num(r)+' 0 1 1 '+xy(x-r,y)+'A'+num(r)+' '+num(r)+' 0 1 1 '+xy(x+r,y)+'Z');
  if(i===0)continue;
  const [a,b]=points[i-1],r0=radii[i-1],dx=x-a,dy=y-b,len=Math.hypot(dx,dy);if(len<.001)continue;
  const nx=-dy/len,ny=dx/len;
  parts.push('M'+xy(a-nx*r0,b-ny*r0)+'L'+xy(x-nx*r,y-ny*r)+'L'+xy(x+nx*r,y+ny*r)+'L'+xy(a+nx*r0,b+ny*r0)+'Z');
 }
 return parts.join(' ');
}
export function touchPair(points){const [a,b]=points;return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:a?{x:a.x,y:a.y,distance:0}:null;}
