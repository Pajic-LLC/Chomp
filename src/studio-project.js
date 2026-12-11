import {validGroup} from './studio-groups.js';
import {validAffine} from './studio-transform.js';
import {validImageSize,MAX_DOCUMENT_PIXELS,MAX_RASTER_ASSETS} from '../electron/image-limits.mjs';
import {validDocumentInfo} from './studio-new-document.js';
import {validGuides} from './studio-rulers.js';
import {pathSubpaths} from './studio-path-parts.js';
import {endpointCaps} from './studio-line-caps.js';
import {parseVectorPath} from './vector-path.js';
import {shapeKinds} from './studio-shapes.js';
import {blendModes} from './studio-raster.js';
import {validRelightDepth} from './studio-relight.js';
import {ranges} from './studio-adjustments.js';
import {validGradient} from './studio-gradient.js';
import {validFontName,validRuns,MAX_TEXT} from './studio-text.js';
import {validStyle} from './studio-layer-style.js';
import {validTrack} from './studio-text-track.js';
import {validLiquify} from './studio-liquify.js';
import {validWarp} from './studio-warp.js';
import {validCurves,validSelective,validEffects} from './studio-color-tools.js';
import {validateDocumentMetadata,validSourceMetadata} from './project-metadata.js';
import {validPenSamples} from './studio-stylus.js';
import {validateCxdStructure} from '../electron/cxd-structure.mjs';
import {packCxd,unpackCxd,isCxd,CXD_MAX} from '../electron/cxd-envelope.mjs';
const MAX_BYTES=CXD_MAX;
const bounded=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const integer=(v,min,max)=>Number.isInteger(v)&&bounded(v,min,max);
const hex=v=>typeof v==='string'&&/^#[\da-f]{6}$/i.test(v);
const str=(v,max)=>typeof v==='string'&&v.length<=max;
const bool=v=>v===undefined||typeof v==='boolean';
const optional=(v,test)=>v===undefined||test(v);
const point=p=>Array.isArray(p)&&p.length===2&&p.every(v=>bounded(v,-32768,32768));
function fail(){throw Error('Invalid or unsupported Chomp project.');}
export function validateProject(p){
  if(p?.format==='chomp-cxd')validateCxdStructure(p);
  if(!p||!((p.format==='chomp-studio'&&p.version===1)||(p.format==='chomp-cxd'&&p.version===2))||!validImageSize(p.width,p.height)||!Array.isArray(p.layers)||p.layers.length>200||!Array.isArray(p.assets)||p.assets.length>MAX_RASTER_ASSETS)fail();
  if(!optional(p.referenceGuides,validGuides)||!optional(p.documentInfo,validDocumentInfo))fail();
  const assetIds=new Set();let pixels=0,encoded=0;
  for(const a of p.assets){
    if(!a||!integer(a.id,1,1e9)||assetIds.has(a.id)||!validImageSize(a.width,a.height)||typeof a.png!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(a.png))fail();
    assetIds.add(a.id);pixels+=a.width*a.height;encoded+=a.png.length;if(pixels>MAX_DOCUMENT_PIXELS||encoded>MAX_BYTES)fail();
  }
  let totalPoints=0;
  for(const l of p.layers){
    if(!l||!['image','rect','ellipse','text','brush','path','shape','group-anchor'].includes(l.type)||!str(l.name,300)||!bounded(l.x,-32768,32768)||!bounded(l.y,-32768,32768)||!bounded(l.w,.001,32768)||!bounded(l.h,.001,32768)||!bounded(l.opacity,0,1)||!optional(l.affine,validAffine)||!optional(l.rotation,v=>bounded(v,-36000,36000))||!bool(l.hidden)||!bool(l.locked)||!bool(l.flipX)||!bool(l.flipY)||!bool(l.noFill)||!optional(l.blend,v=>Object.hasOwn(blendModes,v)))fail();
    if(!optional(l.layerStyle,validStyle)||l.relightDepth!==undefined&&(l.type!=='image'||!validRelightDepth(l.relightDepth)))fail();
    if(!bool(l.clipJoinPrevious)||!bool(l.clipToBelow)||!optional(l.group,g=>validGroup(g,v=>Object.hasOwn(blendModes,v))))fail();
    if(l.type==='group-anchor'){if(!l.group||l.hidden!==true||l.opacity!==0||l.clipToBelow||l.clipJoinPrevious)fail();continue;}
    if(l.gradient!==undefined&&(!['rect','ellipse','shape','path','text'].includes(l.type)||!validGradient(l.gradient)))fail();
    if(l.type==='image'){
      if(!optional(l.sourceMetadata,validSourceMetadata)||!assetIds.has(l.image)||!optional(l.curves,validCurves)||!optional(l.selective,validSelective)||!optional(l.effects,validEffects)||!optional(l.warp,validWarp)||!optional(l.liquify,validLiquify))fail();
      if(l.adjust!==undefined){if(!l.adjust||typeof l.adjust!=='object'||Array.isArray(l.adjust))fail();for(const [k,v] of Object.entries(l.adjust))if(!Object.hasOwn(ranges,k)||!bounded(v,...ranges[k]))fail();}
    }else{
      if(!hex(l.color)||!optional(l.stroke,hex)||!optional(l.strokeWidth,v=>bounded(v,0,100))||!optional(l.radius,v=>bounded(v,0,2000)))fail();
      if(l.type==='shape'&&(!shapeKinds.includes(l.shapeKind)||!optional(l.sides,v=>integer(v,3,12))||!optional(l.pointsCount,v=>integer(v,3,12))||!optional(l.inner,v=>bounded(v,.15,.9))||!optional(l.arrow,v=>['filled','open','double'].includes(v))))fail();
      if(l.type==='text'&&(!optional(l.warp,validWarp)||!!l.warp!==!!l.textWarpSource||!optional(l.textWarpSource,v=>v&&bounded(v.w,.001,32768)&&bounded(v.h,.001,32768))||!str(l.text,MAX_TEXT)||!bounded(l.size,1,200)||!validFontName(l.font)||!optional(l.runs,r=>validRuns(r,l.text.length))||!bool(l.underline)||!bool(l.strike)||!optional(l.textTrack,validTrack)||!bool(l.textBox)||!optional(l.wrappedLines,a=>Array.isArray(a)&&a.length<=MAX_TEXT+1&&a.every(v=>str(v,MAX_TEXT))&&a.join('').length<=MAX_TEXT)||l.textBox&&!Array.isArray(l.wrappedLines)||!bool(l.bold)||!bool(l.italic)||!optional(l.textAlign,v=>['left','center','right'].includes(v))||!optional(l.lineSpacing,v=>bounded(v,.8,3))))fail();
      if(l.type==='brush'){if(!optional(l.hardness,v=>bounded(v,0,100))||!optional(l.smoothing,v=>bounded(v,0,90))||!optional(l.tip,v=>['round','square'].includes(v))||!Array.isArray(l.points)||!l.points.length||l.points.length>10000||!l.points.every(point)||!optional(l.stylus,v=>validPenSamples(v,l.points))||!bounded(l.size,1,200)||!bounded(l.originalW,.001,32768)||!bounded(l.originalH,.001,32768))fail();totalPoints+=l.points.length;}
      if(l.type==='path'){if(!optional(l.startCap,v=>endpointCaps.includes(v))||!optional(l.endCap,v=>endpointCaps.includes(v))||!optional(l.lineCap,v=>['round','butt','square'].includes(v))||!optional(l.lineJoin,v=>['round','miter','bevel'].includes(v))||!optional(l.miterLimit,v=>bounded(v,1,1000))||!optional(l.lineDash,v=>['solid','dash','dot','dashdot'].includes(v))||!str(l.d,500000)||!bounded(l.originalW,.001,32768)||!bounded(l.originalH,.001,32768)||!['evenodd','nonzero'].includes(l.fillRule||'nonzero'))fail();parseVectorPath(l.d);if(l.pathStyles!==undefined){if(l.noFill!==true||!Array.isArray(l.pathStyles)||l.pathStyles.length>600||l.pathStyles.length!==pathSubpaths(l.d).length)fail();for(const p of l.pathStyles){if(!p||!hex(p.stroke)||!bounded(p.strokeWidth,0,100)||!['butt','round','square'].includes(p.lineCap)||!['round','bevel','miter'].includes(p.lineJoin)||!bounded(p.miterLimit,1,1000)||!['solid','dash','dot','dashdot'].includes(p.lineDash)||!optional(p.startCap,v=>endpointCaps.includes(v))||!optional(p.endCap,v=>endpointCaps.includes(v))||Object.keys(p).some(k=>!['stroke','strokeWidth','lineCap','lineJoin','miterLimit','lineDash','startCap','endCap'].includes(k)))fail();}}totalPoints+=l.d.length/8;}
    }
    if(l.mask!==undefined){if(!Array.isArray(l.mask)||l.mask.length>200)fail();for(const s of l.mask){if(!s||!bool(s.restore)||!bool(s.circular)||!optional(s.opacity,v=>bounded(v,0,1))||!optional(s.hardness,v=>bounded(v,0,100))||!optional(s.smoothing,v=>bounded(v,0,90))||!bounded(s.size,.001,2)||!Array.isArray(s.points)||!s.points.length||s.points.length>5000||!s.points.every(p=>point(p)&&p.every(v=>v>=-2&&v<=3))||!optional(s.stylus,v=>s.circular===true&&validPenSamples(v,s.points)))fail();totalPoints+=s.points.length;}}
    if(totalPoints>150000)fail();
  }
  if(p.format==='chomp-cxd'){validateDocumentMetadata(p.metadata||{});if(!optional(p.selected,v=>integer(v,-1,Math.max(-1,p.layers.length-1))))fail();if(p.name!==undefined&&!str(p.name,300))fail();for(const key of ['history','future']){const history=p[key]||[];if(!Array.isArray(history)||history.length>35)fail();for(const s of history){if(!s||!optional(s.docName,v=>str(v,300))||!Array.isArray(s.layers)||!integer(s.selected,-1,Math.max(-1,s.layers.length-1)))fail();validateDocumentMetadata(s.metadata||{});validateProject({format:'chomp-studio',version:1,width:s.width,height:s.height,layers:s.layers,assets:p.assets,referenceGuides:s.referenceGuides,...(s.documentInfo?{documentInfo:s.documentInfo}:{})});}}}
  return p;
}
export function encodeProject(p){const text=JSON.stringify(validateProject(p));const bytes=new TextEncoder().encode(text);if(bytes.length>MAX_BYTES)throw Error('Project exceeds the current 384 MiB CXD limit.');return p.format==='chomp-cxd'?packCxd(bytes):bytes;}
export function decodeProject(bytes){if(!(bytes instanceof Uint8Array)||bytes.length>MAX_BYTES)fail();const raw=isCxd(bytes)?unpackCxd(bytes):bytes;const p=validateProject(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)));if(isCxd(bytes)&&p.format!=='chomp-cxd')fail();return p;}
