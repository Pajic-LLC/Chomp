// Fine-detail Liquify: sparse, pixel-resolution inverse displacement field.
// A stroke is retained in normalized layer coordinates, so preview resolution
// never becomes the resolution of the saved deformation.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const MAX_FINE_DABS=20000;
export const fineKinds=['push','drag','expand','contract','twirl','restore','freeze','thaw'];
export function validFineDabs(d,regionCount=0){return Array.isArray(d)&&d.length<=MAX_FINE_DABS&&d.every(v=>Array.isArray(v)&&(v.length===9||v.length===10&&Number.isInteger(v[9])&&v[9]>=0&&v[9]<regionCount)&&fineKinds.includes(v[0])&&v.slice(1).every(Number.isFinite)&&v[1]>=0&&v[1]<=1&&v[2]>=0&&v[2]<=1&&Math.abs(v[3])<=2&&Math.abs(v[4])<=2&&v[5]>0&&v[5]<=1&&v[6]>0&&v[6]<=1&&v[7]>0&&v[7]<=1&&Math.abs(v[8])===1);}
export function appendFineDab(field,{kind,x,y,dx=0,dy=0,radius=.15,strength=.4,aspect=1,direction=1,regionIndex},batch=false){
 const rx=radius/Math.max(1,aspect),ry=radius*Math.min(1,aspect);
 const d=[kind,x,y,clamp(dx,-rx*.5,rx*.5),clamp(dy,-ry*.5,ry*.5),rx,ry,clamp(strength,0,1),direction<0?-1:1];
 if(regionIndex!==undefined)d.push(regionIndex);
 if(!validFineDabs([d],field.regions?.length||0)||(kind==='push'||kind==='drag')&&!dx&&!dy)return field;
 if(field.dabs.length>=MAX_FINE_DABS)throw Error('Liquify stroke capacity reached. Rasterize a copy to continue reshaping.');
 if(batch){field.dabs.push(d);return field;}return {...field,dabs:[...field.dabs,d]};
}
// Store only changed 32x32 tiles. Each entry contains source coordinates and
// protection coverage. Read previous state until the whole dab is evaluated.
export function compileFineField(w,h,dabs,base,baseProtection=()=>0,regionCoverage=()=>1){
 const tiles=new Map(),edge=32,cols=Math.ceil(w/edge);
 function tile(x,y,create=false){const tx=Math.floor(x/edge),ty=Math.floor(y/edge),key=ty*cols+tx;let t=tiles.get(key);if(!t&&create){t={x:tx*edge,y:ty*edge,data:new Float32Array(edge*edge*3),set:new Uint8Array(edge*edge)};tiles.set(key,t);}return t;}
 function read(x,y,out){x=clamp(x,0,w-1);y=clamp(y,0,h-1);const t=tile(x,y),i=t?(y-t.y)*edge+x-t.x:0;if(t?.set[i]){out[0]=t.data[i*3];out[1]=t.data[i*3+1];out[2]=t.data[i*3+2];}else{const u=(x+.5)/w,v=(y+.5)/h;const p=base(u,v);out[0]=p[0];out[1]=p[1];out[2]=baseProtection(u,v);}return out;}
 function write(x,y,a,b,f){const t=tile(x,y,true),i=(y-t.y)*edge+x-t.x;t.set[i]=1;t.data[i*3]=a;t.data[i*3+1]=b;t.data[i*3+2]=f;}
 const a=new Float64Array(3),b=new Float64Array(3),c=new Float64Array(3),d=new Float64Array(3),old=new Float64Array(3),mapped=new Float64Array(2);
 function sample(u,v,out){const x=clamp(u*w-.5,0,w-1),y=clamp(v*h-.5,0,h-1),i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j;read(i,j,a);read(i+1,j,b);read(i,j+1,c);read(i+1,j+1,d);for(let k=0;k<2;k++)out[k]=(a[k]*(1-fx)+b[k]*fx)*(1-fy)+(c[k]*(1-fx)+d[k]*fx)*fy;}
 for(const [kind,cx,cy,dx,dy,radiusX,radiusY,strength,direction,regionIndex] of dabs){
  // Account for the pixel footprint when a brush is at subpixel coordinates.
  const rx=Math.max(radiusX,.75/w),ry=Math.max(radiusY,.75/h);
  const left=Math.max(0,Math.floor((cx-rx)*w)),right=Math.min(w,Math.ceil((cx+rx)*w)),top=Math.max(0,Math.floor((cy-ry)*h)),bottom=Math.min(h,Math.ceil((cy+ry)*h));
  // A compact temporary patch avoids reading partially updated coordinates.
  const pw=right-left,ph=bottom-top;if(pw<=0||ph<=0)continue;
  const staged=new Float32Array(pw*ph*3),changed=new Uint8Array(pw*ph);
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
   const u=(x+.5)/w,v=(y+.5)/h,nx=(u-cx)/rx,ny=(v-cy)/ry,r2=nx*nx+ny*ny;
   if(r2>=1)continue;const coverage=regionIndex===undefined?1:regionCoverage(regionIndex,u,v);if(coverage<=0)continue;const r=Math.sqrt(r2),core=.12+.38*strength,edgeWeight=kind==='drag'?1-Math.min(1,Math.max(0,(r-core)/(1-core))):0,weight=(kind==='drag'?edgeWeight*edgeWeight*(3-2*edgeWeight)*Math.pow(edgeWeight,1-strength):(1-r2)**2*strength)*coverage,i=(y-top)*pw+x-left;
   read(x,y,old);let ox=old[0],oy=old[1],f=old[2];
   if(kind==='freeze'||kind==='thaw')f=clamp(f+(kind==='freeze'?weight:-weight),0,1);
   else {const t=weight*(1-f);if(t<=0)continue;
    if(kind==='restore'){ox+=(u-ox)*t;oy+=(v-oy)*t;}
    else {let sx=u,sy=v;if(kind==='push'||kind==='drag'){sx-=dx*t;sy-=dy*t;}else if(kind==='expand'||kind==='contract'){const z=1+(kind==='expand'?-1:1)*t*.15;sx=cx+(u-cx)*z;sy=cy+(v-cy)*z;}else if(kind==='twirl'){const angle=-t*.22*direction;sx=cx+(nx*Math.cos(angle)-ny*Math.sin(angle))*rx;sy=cy+(nx*Math.sin(angle)+ny*Math.cos(angle))*ry;}
     if(regionIndex!==undefined){const allowed=regionCoverage(regionIndex,clamp(sx,0,1-1e-12),clamp(sy,0,1-1e-12));sx=u+(sx-u)*allowed;sy=v+(sy-v)*allowed;}sample(sx,sy,mapped);ox=mapped[0];oy=mapped[1];
    }
   }
   if(ox===old[0]&&oy===old[1]&&f===old[2])continue;changed[i]=1;staged[i*3]=clamp(ox,0,1);staged[i*3+1]=clamp(oy,0,1);staged[i*3+2]=f;
  }
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){const i=(y-top)*pw+x-left;if(changed[i])write(x,y,staged[i*3],staged[i*3+1],staged[i*3+2]);}
 }
 return {tiles,edge,read};
}
