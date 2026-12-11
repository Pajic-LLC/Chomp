// Selection coverage is stored in original layer-pixel coordinates as nonzero
// runs [start,endExclusive,alpha]. This is lossless for binary and soft masks,
// and is independent of the preview resolution or later layer transforms.
const MAX_RUN_VALUES=3_000_000,MAX_REGIONS=64;
const checked=new WeakSet();
export function validLiquifyRegion(r){
 if(!r||typeof r!=='object')return false;if(checked.has(r))return true;
 const {width:w,height:h,runs}=r;if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>32768||h>32768||w*h>128_000_000||!Array.isArray(runs)||runs.length%3||runs.length>MAX_RUN_VALUES)return false;
 let end=0;for(let i=0;i<runs.length;i+=3){const [a,b,v]=[runs[i],runs[i+1],runs[i+2]];if(!Number.isInteger(a)||!Number.isInteger(b)||!Number.isInteger(v)||a<end||b<=a||b>w*h||v<1||v>255)return false;end=b;}
 if(Object.isFrozen(r)&&Object.isFrozen(runs))checked.add(r);return true;
}
export function validLiquifyRegions(regions){return regions===undefined||Array.isArray(regions)&&regions.length<=MAX_REGIONS&&regions.every(validLiquifyRegion)&&regions.reduce((n,r)=>n+r.runs.length,0)<=MAX_RUN_VALUES;}
export function encodeLiquifyRegion(mask,alpha,width,height){
 if(mask.length!==width*height||alpha&&alpha.length!==mask.length)throw Error('Invalid Liquify selection.');
 const runs=[];let start=0,previous=0;for(let i=0;i<=mask.length;i++){const value=i===mask.length?0:alpha?alpha[i]:mask[i]?255:0;if(value===previous)continue;if(previous){runs.push(start,i,previous);if(runs.length>MAX_RUN_VALUES)throw Error('This selection is too complex for editable Liquify. Simplify the selection first.');}start=i;previous=value;}
 const region=Object.freeze({width,height,runs:Object.freeze(runs)});if(!validLiquifyRegion(region))throw Error('Selection exceeds editable Liquify limits.');return region;
}
export function liquifyRegionCoverage(region,u,v){
 if(!region)return 1;if(u<0||u>=1||v<0||v>=1)return 0;
 const p=Math.floor(v*region.height)*region.width+Math.floor(u*region.width),r=region.runs;let lo=0,hi=r.length/3-1;
 while(lo<=hi){const i=(lo+hi)>>1,k=i*3;if(p<r[k])hi=i-1;else if(p>=r[k+1])lo=i+1;else return r[k+2]/255;}return 0;
}
export function registerLiquifyRegion(field,options){
 if(!options.region)return {field,options};
 const list=field.regions||[];let index=list.indexOf(options.region);
 if(index<0){index=list.length;const regions=[...list,options.region];if(!validLiquifyRegions(regions))throw Error('Liquify selection storage limit reached. Rasterize a copy to continue.');field={...field,dabs:field.dabs||[],regions};}
 return {field,options:{...options,regionIndex:index}};
}
