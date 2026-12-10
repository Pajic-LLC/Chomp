const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const pathSelectionKinds=new Set(['lasso','polygon','magnetic']);
export const bandSelectionKinds=new Set(['row','column']);
export const liquifyModes={push:'Distort',expand:'Bump',contract:'Pinch',twirl:'Twirl',restore:'Restore',freeze:'Freeze area',thaw:'Thaw area'};
export function snapMagneticPoint(data,w,h,point,radius=8){
 const x0=clamp(Math.round(point[0]),0,w-1),y0=clamp(Math.round(point[1]),0,h-1);radius=clamp(Math.round(radius),1,24);
 const pixel=(x,y)=>(clamp(y,0,h-1)*w+clamp(x,0,w-1))*4;const contrast=(a,b)=>Math.max(Math.abs(data[a+3]-data[b+3]),...([0,1,2].map(c=>Math.abs(data[a+c]*data[a+3]/255-data[b+c]*data[b+3]/255))));
 let best=[x0+.5,y0+.5],score=0;
 for(let y=Math.max(0,y0-radius);y<=Math.min(h-1,y0+radius);y++)for(let x=Math.max(0,x0-radius);x<=Math.min(w-1,x0+radius);x++){
  const d=Math.hypot(x-x0,y-y0);if(d>radius)continue;const edge=Math.hypot(contrast(pixel(x+1,y),pixel(x-1,y)),contrast(pixel(x,y+1),pixel(x,y-1)));const value=edge*(1-.65*d/radius);
  if(edge>=12&&value>score){score=value;best=[x+.5,y+.5];}
 }return best;
}
export function quickSelectionDab(data,w,h,mask,point,radius=24,tolerance=40){
 radius=clamp(Math.round(radius),1,128);tolerance=clamp(tolerance,0,255);
 const sx=clamp(Math.floor(point[0]),0,w-1),sy=clamp(Math.floor(point[1]),0,h-1),x0=Math.max(0,sx-radius),y0=Math.max(0,sy-radius),x1=Math.min(w-1,sx+radius),y1=Math.min(h-1,sy+radius),rw=x1-x0+1,rh=y1-y0+1,seen=new Uint8Array(rw*rh),queue=new Int32Array(rw*rh);
 const seed=(sy*w+sx)*4;let head=0,tail=0,changed=0;
 function visit(x,y){if(x<x0||x>x1||y<y0||y>y1||(x-sx)**2+(y-sy)**2>radius**2)return;const local=(y-y0)*rw+x-x0;if(seen[local])return;seen[local]=1;const i=y*w+x,p=i*4;if(Math.abs(data[p+3]-data[seed+3])>tolerance||data[seed+3]!==0&&Math.max(Math.abs(data[p]-data[seed]),Math.abs(data[p+1]-data[seed+1]),Math.abs(data[p+2]-data[seed+2]))>tolerance)return;queue[tail++]=local;if(!mask[i]){mask[i]=1;changed++;}}
 visit(sx,sy);while(head<tail){const i=queue[head++],x=x0+i%rw,y=y0+Math.floor(i/rw);visit(x-1,y);visit(x+1,y);visit(x,y-1);visit(x,y+1);}return changed;
}
export function quickSelectionSegment(data,w,h,mask,a,b,radius,tolerance){const length=Math.hypot(b[0]-a[0],b[1]-a[1]),steps=Math.min(4096,Math.max(1,Math.ceil(length/Math.max(1,radius*.45))));let changed=0;for(let i=1;i<=steps;i++){const t=i/steps;changed+=quickSelectionDab(data,w,h,mask,[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],radius,tolerance);}return changed;}
export function freeformNodes(points,tolerance=1.5,max=280){
 if(points.length<2)return points.map(p=>({p:[...p]}));const keep=new Uint8Array(points.length);keep[0]=keep[points.length-1]=1;const pending=[[0,points.length-1]];
 while(pending.length){const [a,b]=pending.pop(),p=points[a],q=points[b],dx=q[0]-p[0],dy=q[1]-p[1],den=dx*dx+dy*dy;let far=tolerance*tolerance,idx=-1;for(let i=a+1;i<b;i++){const x=points[i][0]-p[0],y=points[i][1]-p[1],t=den?clamp((x*dx+y*dy)/den,0,1):0,d=(x-t*dx)**2+(y-t*dy)**2;if(d>far){far=d;idx=i;}}if(idx>=0){keep[idx]=1;pending.push([a,idx],[idx,b]);}}
 let out=points.filter((_,i)=>keep[i]);if(out.length>max)out=Array.from({length:max},(_,i)=>out[Math.round(i*(out.length-1)/(max-1))]);return out.map((p,i)=>{const prev=out[i-1],next=out[i+1];if(!prev||!next)return {p:[...p]};const a=[p[0]-prev[0],p[1]-prev[1]],b=[next[0]-p[0],next[1]-p[1]],al=Math.hypot(...a),bl=Math.hypot(...b);if(!al||!bl||(a[0]*b[0]+a[1]*b[1])/(al*bl)<.55)return {p:[...p]};const tangent=[a[0]/al+b[0]/bl,a[1]/al+b[1]/bl],length=Math.hypot(...tangent),handle=Math.min(al,bl)/3;return {p:[...p],h:[p[0]+tangent[0]/length*handle,p[1]+tangent[1]/length*handle]};});
}
export function gradientDragGeometry(a,b){const dx=b[0]-a[0],dy=b[1]-a[1];return {start:a,end:Math.hypot(dx,dy)<.5?[a[0]+1,a[1]]:b,radius:Math.max(1,Math.hypot(dx,dy))};}
