// Fine-detail Liquify: sparse, pixel-resolution inverse displacement field.
// A stroke is retained in normalized layer coordinates, so preview resolution
// never becomes the resolution of the saved deformation.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const MAX_FINE_DABS=20000;
export const fineKinds=['push','drag','expand','contract','twirl','restore','freeze','thaw'];
export function validFineDabs(d,regionCount=0){return Array.isArray(d)&&d.length<=MAX_FINE_DABS&&d.every(v=>Array.isArray(v)&&(v.length===9||v.length===10&&Number.isInteger(v[9])&&v[9]>=0&&v[9]<regionCount)&&fineKinds.includes(v[0])&&v.slice(1).every(Number.isFinite)&&v[1]>=0&&v[1]<=1&&v[2]>=0&&v[2]<=1&&Math.abs(v[3])<=2&&Math.abs(v[4])<=2&&v[5]>0&&v[5]<=1&&v[6]>0&&v[6]<=1&&v[7]>0&&v[7]<=1&&Math.abs(v[8])===1);}
export function appendFineDab(field,{kind,x,y,dx=0,dy=0,radius=.15,strength=.4,aspect=1,direction=1,regionIndex},batch=false){
 const rx=radius/Math.max(1,aspect),ry=radius*Math.min(1,aspect);
 const d=[kind,x,y,kind==='drag'?dx:clamp(dx,-rx*.5,rx*.5),kind==='drag'?dy:clamp(dy,-ry*.5,ry*.5),rx,ry,clamp(strength,0,1),direction<0?-1:1];
 if(regionIndex!==undefined)d.push(regionIndex);
 if(!validFineDabs([d],field.regions?.length||0)||(kind==='push'||kind==='drag')&&!dx&&!dy)return field;
 // Join collinear adjacent segments with the same brush, without mutating
 // the previous field (undo snapshots retain the old segment).
 const last=field.dabs.at(-1);
 if(kind==='drag'&&last?.[0]==='drag'&&last.length===d.length&&last.slice(5).every((v,i)=>v===d[i+5])&&Math.hypot(last[1]-x+dx,last[2]-y+dy)<1e-9){
  const length=Math.hypot(last[3],last[4])*Math.hypot(dx,dy);
  if(length>0&&last[3]*dx+last[4]*dy>0&&Math.abs(last[3]*dy-last[4]*dx)<length*1e-5){
   const joined=[...d];joined[3]+=last[3];joined[4]+=last[4];if(validFineDabs([joined],field.regions?.length||0)){
    if(batch){field.dabs[field.dabs.length-1]=joined;return field;}return {...field,dabs:[...field.dabs.slice(0,-1),joined]};
   }
  }
 }
 if(field.dabs.length>=MAX_FINE_DABS)throw Error('Liquify stroke capacity reached. Rasterize a copy to continue reshaping.');
 if(batch){field.dabs.push(d);return field;}return {...field,dabs:[...field.dabs,d]};
}
// Store only changed 32x32 tiles. Each entry contains source coordinates and
// protection coverage. Read previous state until the whole dab is evaluated.
export function compileFineField(w,h,dabs,base,baseProtection=()=>0,regionCoverage=()=>1,hasBaseProtection=false){
 const tiles=new Map(),edge=32,cols=Math.ceil(w/edge);
 function tile(x,y,create=false){const tx=Math.floor(x/edge),ty=Math.floor(y/edge),key=ty*cols+tx;let t=tiles.get(key);if(!t&&create){t={x:tx*edge,y:ty*edge,data:new Float32Array(edge*edge*3),set:new Uint8Array(edge*edge)};tiles.set(key,t);}return t;}
 function read(x,y,out){x=clamp(x,0,w-1);y=clamp(y,0,h-1);const t=tile(x,y),i=t?(y-t.y)*edge+x-t.x:0;if(t?.set[i]){out[0]=t.data[i*3];out[1]=t.data[i*3+1];out[2]=t.data[i*3+2];}else{const u=(x+.5)/w,v=(y+.5)/h;const p=base(u,v);out[0]=p[0];out[1]=p[1];out[2]=baseProtection(u,v);}return out;}
 function write(x,y,a,b,f){const t=tile(x,y,true),i=(y-t.y)*edge+x-t.x;t.set[i]=1;t.data[i*3]=a;t.data[i*3+1]=b;t.data[i*3+2]=f;}
 const a=new Float64Array(3),b=new Float64Array(3),c=new Float64Array(3),d=new Float64Array(3),old=new Float64Array(3),mapped=new Float64Array(2);
 function sample(u,v,out){const x=clamp(u*w-.5,0,w-1),y=clamp(v*h-.5,0,h-1),i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j;read(i,j,a);read(i+1,j,b);read(i,j+1,c);read(i+1,j+1,d);for(let k=0;k<2;k++)out[k]=(a[k]*(1-fx)+b[k]*fx)*(1-fy)+(c[k]*(1-fx)+d[k]*fx)*fy;}
 // Compose a contiguous drag run in continuous coordinates before sampling the
 // previous field. Repeatedly interpolating a pixel grid erases small features
 // over long strokes, even when the brush center moves exactly with the pointer.
 let protectionActive=hasBaseProtection;
 // Unrestricted strokes can be composed in the moving brush's longitudinal
 // coordinate. Skip empty space and whole runs inside the translating core
 // instead of replaying every virtual dab for every output pixel.
 function applyFreeDragRun(first,end){
  const index=new Map(),segments=[];
  for(let k=first;k<end;k++){
   const [,cx,cy,dx,dy,radiusX,radiusY,strength]=dabs[k],rx=Math.max(radiusX,.75/w),ry=Math.max(radiusY,.75/h),length=Math.hypot(dx/rx,dy/ry);
   if(!length)continue;
   const n=Math.max(1,Math.ceil(length/.24)),step=length/n,vx=dx/rx/length,vy=dy/ry/length,core=.12+.38*strength,id=segments.length;
   segments.push({cx,cy,dx,dy,rx,ry,n,step,vx,vy,core,strength});
   const count=Math.max(1,Math.ceil(Math.max(Math.abs(dx)*w,Math.abs(dy)*h)/(edge*.5))),padX=Math.abs(dx)/count,padY=Math.abs(dy)/count;
   for(let j=0;j<=count;j++){
    const x=cx-dx*(1-j/count),y=cy-dy*(1-j/count);
    const left=Math.max(0,Math.floor((x-rx-padX)*w/edge)),right=Math.min(cols-1,Math.floor((x+rx+padX)*w/edge)),top=Math.max(0,Math.floor((y-ry-padY)*h/edge)),bottom=Math.min(Math.ceil(h/edge)-1,Math.floor((y+ry+padY)*h/edge));
    for(let ty=top;ty<=bottom;ty++)for(let tx=left;tx<=right;tx++){const key=ty*cols+tx;let list=index.get(key);if(!list)index.set(key,list=[]);if(list.at(-1)!==id)list.push(id);}
   }
  }
  const pending=[];
  for(const [key] of index){
   const tx=key%cols*edge,ty=Math.floor(key/cols)*edge,tw=Math.min(edge,w-tx),th=Math.min(edge,h-ty),data=new Float32Array(tw*th*3),changed=new Uint8Array(tw*th);
   for(let j=0;j<th;j++)for(let i=0;i<tw;i++){
    const x=tx+i,y=ty+j,u=(x+.5)/w,v=(y+.5)/h;let sx=u,sy=v,limit=segments.length-1;
    while(limit>=0){
     const ix=Math.floor(clamp(sx*w,0,w-1)/edge),iy=Math.floor(clamp(sy*h,0,h-1)/edge),list=index.get(iy*cols+ix);if(!list)break;
     let lo=0,hi=list.length;while(lo<hi){const mid=(lo+hi)>>1;if(list[mid]<=limit)lo=mid+1;else hi=mid;}if(!lo)break;
     const id=list[lo-1],g=segments[id];limit=id-1;
     const nx=(sx-g.cx)/g.rx,ny=(sy-g.cy)/g.ry,perp=nx*g.vy-ny*g.vx,b2=perp*perp;
     if(b2>=1)continue;const reach=Math.sqrt(1-b2);let z=nx*g.vx+ny*g.vy;if(z>=reach)continue;
     const skip=Math.max(0,Math.ceil((-reach-z)/g.step));if(skip>=g.n)continue;z+=skip*g.step;
     let remaining=g.n-skip,travel=0;
     while(remaining>0&&z<reach){
      const r2=z*z+b2;
      if(r2<=g.core*g.core){travel+=remaining;break;}
      const e=1-clamp((Math.sqrt(r2)-g.core)/(1-g.core),0,1),t=e*e*(3-2*e)*Math.pow(e,1-g.strength);
      travel+=t;z+=g.step*(1-t);remaining--;
     }
     sx=clamp(sx-g.dx*travel/g.n,0,1);sy=clamp(sy-g.dy*travel/g.n,0,1);
    }
    if(sx===u&&sy===v)continue;read(x,y,old);sample(sx,sy,mapped);const p=j*tw+i;changed[p]=1;data[p*3]=mapped[0];data[p*3+1]=mapped[1];data[p*3+2]=old[2];
   }
   pending.push({tx,ty,tw,th,data,changed});
  }
  for(const {tx,ty,tw,th,data,changed} of pending)for(let j=0;j<th;j++)for(let i=0;i<tw;i++){const p=j*tw+i;if(changed[p])write(tx+i,ty+j,data[p*3],data[p*3+1],data[p*3+2]);}
 }
 function applyDragRun(first,end){
  if(!protectionActive&&dabs.slice(first,end).every(d=>d.length===9)){applyFreeDragRun(first,end);return;}
  const index=new Map(),geometry=[];
  for(let k=first;k<end;k++){
   const [,cx,cy,dx,dy,radiusX,radiusY,strength,,region]=dabs[k],rx=Math.max(radiusX,.75/w),ry=Math.max(radiusY,.75/h),core=.12+.38*strength;
   const n=Math.max(1,Math.ceil(Math.hypot(dx/rx,dy/ry)/.24));
   for(let j=1;j<=n;j++){
   const x=cx-dx*(1-j/n),y=cy-dy*(1-j/n),id=geometry.length;
   geometry.push({cx:x,cy:y,dx:dx/n,dy:dy/n,rx,ry,strength,core,region});
   const left=Math.max(0,Math.floor((x-rx)*w/edge)),right=Math.min(cols-1,Math.floor((x+rx)*w/edge)),top=Math.max(0,Math.floor((y-ry)*h/edge)),bottom=Math.min(Math.ceil(h/edge)-1,Math.floor((y+ry)*h/edge));
   for(let ty=top;ty<=bottom;ty++)for(let tx=left;tx<=right;tx++){const key=ty*cols+tx;let list=index.get(key);if(!list)index.set(key,list=[]);list.push(id);}
   }
  }
  const pending=[],protection=new Float64Array(3);
  for(const [key] of index){
   const tx=key%cols*edge,ty=Math.floor(key/cols)*edge,tw=Math.min(edge,w-tx),th=Math.min(edge,h-ty),data=new Float32Array(tw*th*3),changed=new Uint8Array(tw*th);
   for(let j=0;j<th;j++)for(let i=0;i<tw;i++){
    const x=tx+i,y=ty+j,u=(x+.5)/w,v=(y+.5)/h;let sx=u,sy=v,limit=geometry.length-1;
    while(limit>=0){
     const ix=Math.floor(clamp(sx*w,0,w-1)/edge),iy=Math.floor(clamp(sy*h,0,h-1)/edge),list=index.get(iy*cols+ix);if(!list)break;
     let lo=0,hi=list.length;while(lo<hi){const mid=(lo+hi)>>1;if(list[mid]<=limit)lo=mid+1;else hi=mid;}if(!lo)break;
     const k=list[lo-1],g=geometry[k];limit=k-1;
     const nx=(sx-g.cx)/g.rx,ny=(sy-g.cy)/g.ry,r2=nx*nx+ny*ny;if(r2>=1)continue;
     const coverage=g.region===undefined?1:regionCoverage(g.region,sx,sy);if(!coverage)continue;
     const f=protectionActive?read(Math.floor(sx*w),Math.floor(sy*h),protection)[2]:0;
     const e=1-clamp((Math.sqrt(r2)-g.core)/(1-g.core),0,1),t=e*e*(3-2*e)*Math.pow(e,1-g.strength)*coverage*(1-f);if(!t)continue;
     let dx=-g.dx*t,dy=-g.dy*t;if(g.region!==undefined){const allow=regionCoverage(g.region,clamp(sx+dx,0,1-1e-12),clamp(sy+dy,0,1-1e-12));dx*=allow;dy*=allow;}
     sx=clamp(sx+dx,0,1);sy=clamp(sy+dy,0,1);
    }
    if(sx===u&&sy===v)continue;read(x,y,old);sample(sx,sy,mapped);const p=j*tw+i;changed[p]=1;data[p*3]=mapped[0];data[p*3+1]=mapped[1];data[p*3+2]=old[2];
   }
   pending.push({tx,ty,tw,th,data,changed});
  }
  for(const {tx,ty,tw,th,data,changed} of pending)for(let j=0;j<th;j++)for(let i=0;i<tw;i++){const p=j*tw+i;if(changed[p])write(tx+i,ty+j,data[p*3],data[p*3+1],data[p*3+2]);}
 }
 for(let di=0;di<dabs.length;di++){
  if(dabs[di][0]==='drag'){let end=di+1;while(end<dabs.length&&dabs[end][0]==='drag')end++;applyDragRun(di,end);di=end-1;continue;}
  const [kind,cx,cy,dx,dy,radiusX,radiusY,strength,direction,regionIndex]=dabs[di];if(kind==='freeze')protectionActive=true;
  // Account for the pixel footprint when a brush is at subpixel coordinates.
  const rx=Math.max(radiusX,.75/w),ry=Math.max(radiusY,.75/h);
  const left=Math.max(0,Math.floor((cx-rx)*w)),right=Math.min(w,Math.ceil((cx+rx)*w)),top=Math.max(0,Math.floor((cy-ry)*h)),bottom=Math.min(h,Math.ceil((cy+ry)*h));
  // A compact temporary patch avoids reading partially updated coordinates.
  const pw=right-left,ph=bottom-top;if(pw<=0||ph<=0)continue;
  const staged=new Float32Array(pw*ph*3),changed=new Uint8Array(pw*ph);
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
   const u=(x+.5)/w,v=(y+.5)/h,nx=(u-cx)/rx,ny=(v-cy)/ry,r2=nx*nx+ny*ny;
   if(r2>=1)continue;const coverage=regionIndex===undefined?1:regionCoverage(regionIndex,u,v);if(coverage<=0)continue;const weight=(1-r2)**2*strength*coverage,i=(y-top)*pw+x-left;
   read(x,y,old);let ox=old[0],oy=old[1],f=old[2];
   if(kind==='freeze'||kind==='thaw')f=clamp(f+(kind==='freeze'?weight:-weight),0,1);
   else {const t=weight*(1-f);if(t<=0)continue;
    if(kind==='restore'){ox+=(u-ox)*t;oy+=(v-oy)*t;}
    else {let sx=u,sy=v;if(kind==='push'){sx-=dx*t;sy-=dy*t;}else if(kind==='expand'||kind==='contract'){const z=1+(kind==='expand'?-1:1)*t*.15;sx=cx+(u-cx)*z;sy=cy+(v-cy)*z;}else if(kind==='twirl'){const angle=-t*.22*direction;sx=cx+(nx*Math.cos(angle)-ny*Math.sin(angle))*rx;sy=cy+(nx*Math.sin(angle)+ny*Math.cos(angle))*ry;}
     if(regionIndex!==undefined){const allowed=regionCoverage(regionIndex,clamp(sx,0,1-1e-12),clamp(sy,0,1-1e-12));sx=u+(sx-u)*allowed;sy=v+(sy-v)*allowed;}sample(sx,sy,mapped);ox=mapped[0];oy=mapped[1];
    }
   }
   if(ox===old[0]&&oy===old[1]&&f===old[2])continue;changed[i]=1;staged[i*3]=clamp(ox,0,1);staged[i*3+1]=clamp(oy,0,1);staged[i*3+2]=f;
  }
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){const i=(y-top)*pw+x-left;if(changed[i])write(x,y,staged[i*3],staged[i*3+1],staged[i*3+2]);}
 }
 return {tiles,edge,read};
}
