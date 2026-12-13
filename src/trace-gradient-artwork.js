import {smoothCoverageContours} from './smooth-contours.js';
import {vectorPathBounds} from './vector-path.js';
import {gradientGeometry} from './studio-gradient.js';
import {contourSettings} from './trace-options.js';
const hex=rgb=>'#'+rgb.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
// Conservative two-stop linear fit for disconnected opaque artwork on transparency.
// Reject photos, textures, multicolor touching components and nonlinear fills.
export function fitLinearColor(samples,bounds){
 if(samples.length<12)return null;
 let mx=0,my=0,mean=[0,0,0];for(const [x,y,r,g,b] of samples){mx+=x;my+=y;mean[0]+=r;mean[1]+=g;mean[2]+=b;}const n=samples.length;mx/=n;my/=n;mean=mean.map(v=>v/n);
 let xx=0,xy=0,yy=0,xc=[0,0,0],yc=[0,0,0];for(const [x,y,...rgb] of samples){const dx=x-mx,dy=y-my;xx+=dx*dx;xy+=dx*dy;yy+=dy*dy;for(let k=0;k<3;k++){xc[k]+=dx*(rgb[k]-mean[k]);yc[k]+=dy*(rgb[k]-mean[k]);}}
 const det=xx*yy-xy*xy;if(det<1e-6)return null;
 const slopes=xc.map((v,k)=>[(v*yy-yc[k]*xy)/det,(yc[k]*xx-v*xy)/det]);const strongest=slopes.reduce((a,b)=>Math.hypot(...a)>=Math.hypot(...b)?a:b);
 const angle=Math.atan2(strongest[1],strongest[0])*180/Math.PI,rad=angle*Math.PI/180,dx=Math.cos(rad),dy=Math.sin(rad),slope=slopes.map(([a,b])=>a*dx+b*dy);
 const predict=(x,y)=>mean.map((v,k)=>v+slope[k]*((x-mx)*dx+(y-my)*dy));
 let err=0;for(const [x,y,...rgb] of samples){const p=predict(x,y);for(let k=0;k<3;k++)err+=(p[k]-rgb[k])**2;}if(Math.sqrt(err/(n*3))>5)return null;
 const [x1,y1,x2,y2]=gradientGeometry(bounds.width,bounds.height,angle),start=predict(bounds.x+x1,bounds.y+y1),end=predict(bounds.x+x2,bounds.y+y2);
 if(Math.max(...start.map((v,i)=>Math.abs(v-end[i])))<10)return {color:hex(mean),gradient:null};
 if([...start,...end].some(v=>v< -12||v>267))return null;
 return {color:hex(mean),gradient:{kind:'linear',angle,stops:[{offset:0,color:hex(start)},{offset:1,color:hex(end)}]}};
}
export function traceGradientArtwork(image,{outputWidth,outputHeight,detail,opts}={}){
 const {width:w,height:h,data}=image,n=w*h;if(n>2_400_000||n<16)return null;
 let transparent=0;for(let i=0;i<n;i++)if(data[i*4+3]<16)transparent++;if(transparent/n<.04)return null;
 const visited=new Uint8Array(n),queue=new Int32Array(n),regions=[];const settings=contourSettings(detail,opts);
 for(let seed=0;seed<n;seed++){if(visited[seed]||data[seed*4+3]<8)continue;let head=0,tail=1;queue[0]=seed;visited[seed]=1;const samples=[];while(head<tail){const i=queue[head++],x=i%w,y=(i/w)|0;if(data[i*4+3]>=245&&(head%Math.max(3,Math.ceil(n/50000))===0))samples.push([x+.5,y+.5,data[i*4],data[i*4+1],data[i*4+2]]);for(const j of [x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1])if(j>=0&&!visited[j]&&data[j*4+3]>=8){visited[j]=1;queue[tail++]=j;}}
 if(tail<4)continue;if(regions.length>=32||samples.length<12)return null;
 const coverage=new Uint8Array(n);for(let k=0;k<tail;k++){const i=queue[k];coverage[i]=data[i*4+3];}
 const d=smoothCoverageContours(coverage,w,h,Math.min(.55,settings.coverageTolerance),settings.coverageMinArea,Infinity,settings.corners,false);if(!d)continue;const b=vectorPathBounds(d),fit=fitLinearColor(samples,b);if(!fit)return null;regions.push({d,...fit});}
 if(!regions.length||!regions.some(r=>r.gradient))return null;
 const gradients={},body=regions.map((r,i)=>{const id='trace-gradient-'+i;if(r.gradient)gradients[id]=r.gradient;return '<path id="'+id+'" fill="'+r.color+'" fill-rule="evenodd" d="'+r.d+'"/>';}).join('');
 if(body.length>1_900_000)return null;return {svg:'<svg xmlns="http://www.w3.org/2000/svg" width="'+Math.max(1,Math.round(outputWidth||w))+'" height="'+Math.max(1,Math.round(outputHeight||h))+'" viewBox="0 0 '+w+' '+h+'">'+body+'</svg>',gradients};
}
