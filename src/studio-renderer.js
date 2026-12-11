import {layerFrame} from './studio-transform.js';
import {normalizedAdjustments} from './studio-adjustments.js';
import {treeFromLayers,compositeNodes,hasIsolatedGroups,groupHidden,nodeLeaves,groupMaskAlpha,safeLargeGroupEffects} from './studio-groups.js';
import {tileRegions,createSurfaceCache,createImageTileSampler} from './studio-tile-render.js';
import {effectSurfaceSize} from './studio-effect-bounds.js';
import {layerGradient} from './studio-gradient.js';
import {shapeGeometry,isOpenShape} from './studio-shapes.js';
import {styledPathParts} from './studio-path-parts.js';
import {endpointCapPath,hasEndpointCaps} from './studio-line-caps.js';
import {strokeDash} from './studio-curve.js';
import {textFont,textPosition,textLines,lineHeight,paintRich} from './studio-text.js';
import {paintTrack} from './studio-text-track.js';
import {strokePath} from './studio-brush.js';
import {dilateAlpha,colorMask} from './studio-layer-style.js';
import {hasAdvanced,adjustPixels} from './studio-adjustments.js';
import {applyColorTools,applyEffects} from './studio-color-tools.js';
import {applyWarp,createWarpSampler,identityWarp,warpSize,warpRows} from './studio-warp.js';
import {applyLiquify} from './studio-liquify.js';
export function createStudioRenderer({canvas,getImage,getPreview=()=>null,isHidden=()=>false,tileThreshold=16_000_000,tileEdge=1024,getDocumentSize=()=>({width:canvas.width,height:canvas.height})}){
 const groupSurfaceCache=new Map();const ctx=canvas.getContext('2d'),layerCanvas=document.createElement('canvas'),maskCanvas=document.createElement('canvas'),clipBase=document.createElement('canvas'),clipLayer=document.createElement('canvas');
  function transform(l,c=ctx){c.translate(l.x+l.w/2,l.y+l.h/2);if(l.affine)c.transform(...l.affine,0,0);c.rotate((l.rotation||0)*Math.PI/180);c.scale(l.flipX?-1:1,l.flipY?-1:1);c.translate(-l.w/2,-l.h/2);}
  let fullWarpCache=null;const adjustmentCache=createSurfaceCache(),tileCanvas=document.createElement('canvas');
  function adjustedImage(l,im){const state=getPreview(l),preview=state?.canvas,source=preview||im;if(!source)return null;const effects=l.effects?.some(e=>e.enabled&&e.amount),advanced=hasAdvanced(l.adjust)||l.curves||l.selective?.length||l.warp||l.liquify;if(!effects&&!advanced&&!preview)return {canvas:im,pad:0,w:im.width,h:im.height};if(!state&&l.warp&&!effects&&!hasAdvanced(l.adjust)&&!l.curves&&!l.selective?.length&&!l.liquify&&im.width*im.height>20_000_000){
 const key=JSON.stringify(l.warp),cached=fullWarpCache;if(cached?.layer===l&&cached.im===im&&cached.key===key)return cached.surface;
 const identity=identityWarp(l.warp.mode,warpSize(l.warp),warpRows(l.warp));if(!l.warp.tangents&&l.warp.points.every((p,i)=>p[0]===identity.points[i][0]&&p[1]===identity.points[i][1]))return {canvas:im,pad:0,w:im.width,h:im.height};
 fullWarpCache=null;const w=im.width,h=im.height,c=document.createElement('canvas');c.width=w;c.height=h;const cx=c.getContext('2d',{willReadFrequently:true});const reader=createImageTileSampler(im),sample=createWarpSampler(l.warp,w,h);try{for(const t of tileRegions(w,h,512,0)){const out=cx.createImageData(t.w,t.h);sample(reader.sample,out.data,t);cx.putImageData(out,t.x,t.y);}}finally{reader.close();}const surface={canvas:c,pad:0,w,h};fullWarpCache={layer:l,im,key,surface};return surface;}
 const requestedScale=preview?preview.width/im.width:state?Math.min(1,(state.edge||1024)/Math.max(im.width,im.height)):1,size=effectSurfaceSize(im.width,im.height,l.effects,requestedScale),{w,h,pad,width,height,scale}=size,key=JSON.stringify([l.adjust,l.curves,l.selective,l.effects,l.warp,l.liquify,scale]);const cached=adjustmentCache.get(l);if(!preview&&cached?.im===im&&cached.key===key)return cached.surface;
    const c=document.createElement('canvas');c.width=w;c.height=h;const cx=c.getContext('2d',{willReadFrequently:true});cx.drawImage(source,0,0,w,h);
    if(!preview&&advanced){const data=cx.getImageData(0,0,w,h);adjustPixels(data.data,l.adjust||{});applyColorTools(data.data,l.curves,l.selective);if(l.warp)applyWarp(data.data,w,h,l.warp);if(l.liquify)applyLiquify(data.data,w,h,l.liquify);cx.putImageData(data,0,0);}
    let result=c;if(effects){if(pad){result=document.createElement('canvas');result.width=width;result.height=height;result.getContext('2d',{willReadFrequently:true}).drawImage(c,pad,pad);}const ec=result.getContext('2d',{willReadFrequently:true}),data=ec.getImageData(0,0,width,height);applyEffects(data.data,width,height,l.effects,scale,{x:pad,y:pad,w,h});ec.putImageData(data,0,0);}
    const surface={canvas:result,pad,w,h};if(!preview)adjustmentCache.set(l,{im,key,surface});return surface;}
  function paintContent(l,ctx){
    ctx.save();transform(l,ctx);ctx.fillStyle=l.gradient?layerGradient(ctx,l):l.color||'#000';ctx.strokeStyle=l.stroke||'#000';ctx.lineWidth=l.strokeWidth||0;
    if(l.type==='image'){const im=getImage(l),a=l.adjust||{};ctx.filter='brightness('+(a.brightness??100)+'%) contrast('+(a.contrast??100)+'%) saturate('+(a.saturation??100)+'%) blur('+(a.blur??0)+'px) sepia('+(a.sepia??0)+'%)';if(im){const surface=adjustedImage(l,im),sx=l.w/surface.w,sy=l.h/surface.h;ctx.drawImage(surface.canvas,-surface.pad*sx,-surface.pad*sy,surface.canvas.width*sx,surface.canvas.height*sy);}}
    if(l.type==='rect'||l.type==='ellipse'){ctx.beginPath();if(l.type==='rect')ctx.roundRect(0,0,l.w,l.h,Math.min(l.radius||0,l.w/2,l.h/2));else ctx.ellipse(l.w/2,l.h/2,l.w/2,l.h/2,0,0,Math.PI*2);if(!l.noFill)ctx.fill();if(l.strokeWidth)ctx.stroke();}
    if(l.type==='shape'){const shape=new Path2D(shapeGeometry(l.shapeKind,l.w,l.h,{...l,points:l.pointsCount}));ctx.lineJoin='round';ctx.lineCap='round';if(!l.noFill&&!isOpenShape(l))ctx.fill(shape);if(l.strokeWidth||isOpenShape(l)){ctx.strokeStyle=isOpenShape(l)?(l.strokeWidth?l.stroke:l.color):l.stroke;ctx.lineWidth=l.strokeWidth||3;ctx.stroke(shape);}}
    if(l.type==='path'){ctx.scale(l.w/l.originalW,l.h/l.originalH);if(l.gradient)ctx.fillStyle=layerGradient(ctx,l);for(const p of styledPathParts(l)){ctx.strokeStyle=p.stroke||'#000000';ctx.lineWidth=p.strokeWidth||1;ctx.lineCap=hasEndpointCaps(p)?'butt':p.lineCap||'butt';ctx.lineJoin=p.lineJoin||'round';ctx.miterLimit=p.miterLimit||4;ctx.setLineDash((strokeDash[p.lineDash]||[]).map(n=>n*(p.strokeWidth||1)));const path=new Path2D(p.d);if(!p.noFill)ctx.fill(path,p.fillRule||'nonzero');if(p.strokeWidth){ctx.stroke(path);if(hasEndpointCaps(p)){const cap=endpointCapPath(p.d,p.strokeWidth,p.startCap??p.lineCap??'butt',p.endCap??p.lineCap??'butt');if(cap){ctx.fillStyle=p.stroke||'#000000';ctx.fill(new Path2D(cap));}}}}}
    if(l.type==='text'&&l.warp&&l.textWarpSource){
      const {w,h}=l.textWarpSource,state=getPreview(l),scale=Math.min(state?1024/Math.max(w,h):2,Math.sqrt(20_000_000/(w*h)),8192/Math.max(w,h)),rw=Math.max(1,Math.ceil(w*scale)),rh=Math.max(1,Math.ceil(h*scale)),key=JSON.stringify([l.text,l.runs,l.font,l.size,l.bold,l.italic,l.underline,l.strike,l.textAlign,l.textTrack,l.textBox,l.wrappedLines,l.lineSpacing,l.color,l.stroke,l.strokeWidth,l.gradient,l.warp,w,h,rw,rh]);let surface=adjustmentCache.get(l);
      if(!surface||surface.key!==key){const source=document.createElement('canvas');source.width=rw;source.height=rh;const sc=source.getContext('2d',{willReadFrequently:true});sc.scale(rw/w,rh/h);const plain={...l,x:0,y:0,w,h,rotation:0,flipX:false,flipY:false};delete plain.affine;delete plain.warp;delete plain.textWarpSource;paintContent(plain,sc);const data=sc.getImageData(0,0,rw,rh);applyWarp(data.data,rw,rh,l.warp);sc.putImageData(data,0,0);surface={key,surface:{canvas:source}};adjustmentCache.set(l,surface);}
      ctx.drawImage(surface.surface.canvas,0,0,l.w,l.h);
    }else if(l.type==='text'){ctx.font=textFont(l);if(l.textTrack)paintTrack(ctx,l);else if(l.runs||l.underline||l.strike)paintRich(ctx,l);else{ctx.textBaseline='top';const pos=textPosition(l);ctx.textAlign=pos.align;ctx.lineJoin='round';textLines(l).forEach((line,i)=>{if(l.strokeWidth){ctx.lineWidth=l.strokeWidth*2;ctx.strokeText(line,pos.x,i*lineHeight(l));}ctx.fillText(line,pos.x,i*lineHeight(l));});}}
    if(l.type==='brush'){ctx.scale(l.w/(l.originalW||l.w),l.h/(l.originalH||l.h));ctx.strokeStyle=l.color;ctx.lineWidth=l.size;strokePath(ctx,l.points,l.size,l.color,l.hardness??100,l.tip||'round',l.stylus);}
    ctx.restore();
  }
  const styleSource=document.createElement('canvas'),styleMask=document.createElement('canvas');
  const styleComposite=document.createElement('canvas');
  function paint(l,target=ctx,overrideBlend=null,view={x:0,y:0,w:getDocumentSize().width,h:getDocumentSize().height}){const st=l.layerStyle;if(l.hidden||isHidden(l))return;if(!st||!st.outline&&!st.shadow){paintRaw(l,target,undefined,overrideBlend,view);return;}
    // A shadow can enter the document from an object just outside the canvas.
    // Include the complete support of the shadow/outline before final clipping.
    const pad=Math.ceil(Math.max(st.outline||0,st.shadow?3*st.shadowBlur+Math.max(Math.abs(st.shadowX),Math.abs(st.shadowY)):0))+2,region={x:view.x-pad,y:view.y-pad,w:view.w+2*pad,h:view.h+2*pad},w=region.w,h=region.h;
    for(const c of [styleSource,styleMask,styleComposite])if(c.width!==w||c.height!==h){c.width=w;c.height=h;}const sc=styleSource.getContext('2d',{willReadFrequently:true}),mc=styleMask.getContext('2d'),cc=styleComposite.getContext('2d');sc.clearRect(0,0,w,h);cc.clearRect(0,0,w,h);paintRaw(l,sc,1,'source-over',region);
    if(st.shadow){mc.clearRect(0,0,w,h);mc.drawImage(styleSource,0,0);mc.globalCompositeOperation='source-in';mc.fillStyle=st.shadowColor;mc.fillRect(0,0,w,h);mc.globalCompositeOperation='source-over';cc.save();cc.globalAlpha=st.shadow/100;cc.filter='blur('+st.shadowBlur+'px)';cc.drawImage(styleMask,st.shadowX,st.shadowY);cc.restore();}
    if(st.outline){const a=dilateAlpha(sc.getImageData(0,0,w,h).data,w,h,st.outline);mc.putImageData(new ImageData(colorMask(a,st.outlineColor),w,h),0,0);cc.drawImage(styleMask,0,0);}cc.drawImage(styleSource,0,0);target.save();target.globalAlpha=l.opacity;target.globalCompositeOperation=overrideBlend||l.blend||'source-over';target.drawImage(styleComposite,-pad,-pad);target.restore();}
  function paintRaw(l,target=ctx,opacityOverride,blendOverride,region={x:0,y:0,w:getDocumentSize().width,h:getDocumentSize().height}){
    if(l.hidden||isHidden(l))return;const ctx=target;ctx.save();ctx.globalAlpha=opacityOverride??l.opacity;ctx.globalCompositeOperation=blendOverride||l.blend||'source-over';
    if(!l.mask?.length){ctx.translate(-region.x,-region.y);paintContent(l,ctx);}
    else{
      const {w,h}=region;for(const c of [layerCanvas,maskCanvas]){if(c.width!==w||c.height!==h){c.width=w;c.height=h;}}
      const lc=layerCanvas.getContext('2d'),mc=maskCanvas.getContext('2d');
      lc.clearRect(0,0,w,h);lc.save();lc.translate(-region.x,-region.y);paintContent(l,lc);lc.restore();mc.clearRect(0,0,w,h);mc.fillStyle='#fff';mc.fillRect(0,0,w,h);mc.save();mc.translate(-region.x,-region.y);transform(l,mc);
      for(const s of l.mask){mc.save();mc.globalCompositeOperation=s.restore?'source-over':'destination-out';mc.globalAlpha=s.opacity??1;if(s.circular){strokePath(mc,s.points.map(([x,y])=>[x*l.w,y*l.h]),s.size*Math.max(l.w,l.h),'#fff',s.hardness??100,'round',s.stylus);}else{mc.scale(l.w,l.h);strokePath(mc,s.points,s.size,'#fff',100,'round');}mc.restore();}
      mc.restore();lc.save();lc.globalCompositeOperation='destination-in';lc.drawImage(maskCanvas,0,0);lc.restore();ctx.drawImage(layerCanvas,0,0);
    }ctx.restore();
  }

  function applyGroupAppearance(surface,g,members,view){const cx=surface.getContext('2d'),{w,h}=view,a=normalizedAdjustments(g.adjust||{});if(g.adjust||g.curves||g.selective?.length||g.effects?.length||g.mask){if(a.brightness!==100||a.contrast!==100||a.saturation!==100||a.sepia||a.blur){const temp=document.createElement('canvas');temp.width=w;temp.height=h;const tc=temp.getContext('2d');tc.filter='brightness('+a.brightness+'%) contrast('+a.contrast+'%) saturate('+a.saturation+'%) sepia('+a.sepia+'%) blur('+a.blur+'px)';tc.drawImage(surface,0,0);cx.clearRect(0,0,w,h);cx.drawImage(temp,0,0);temp.width=temp.height=1;}const data=cx.getImageData(0,0,w,h);adjustPixels(data.data,a);applyColorTools(data.data,g.curves,g.selective);const size=getDocumentSize(),effects=(g.effects||[]).filter(e=>safeLargeGroupEffects.has(e.kind)||size.width*size.height<=16e6);applyEffects(data.data,w,h,effects,1,{x:-view.x,y:-view.y,w:size.width,h:size.height});if(g.mask){const frame=layerFrame(members);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4+3;data.data[i]=Math.round(data.data[i]*groupMaskAlpha(g.mask,frame,x+view.x+.5,y+view.y+.5));}}cx.putImageData(data,0,0);}}
  function renderGrouped(nodes,target,view){const {w,h}=view;target.clearRect(0,0,w,h);const entries=compositeNodes(nodes);let base=null,part=null;const scratch=()=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};const draw=(node,c,override=null)=>{if(node.layer){paint(node.layer,c,override,view);return;}const g=node.group,size=getDocumentSize(),spatial=g.effects?.some(e=>e.enabled&&!safeLargeGroupEffects.has(e.kind)),whole=spatial&&size.width*size.height<=16e6&&(view.x!==0||view.y!==0||w!==size.width||h!==size.height);let surface,temporary=true;if(whole){surface=groupSurfaceCache.get(g.id);if(!surface){surface=document.createElement('canvas');surface.width=size.width;surface.height=size.height;const full={x:0,y:0,w:size.width,h:size.height};renderGrouped(node.children,surface.getContext('2d'),full);applyGroupAppearance(surface,g,nodeLeaves(node),full);groupSurfaceCache.set(g.id,surface);}temporary=false;}else{surface=scratch();renderGrouped(node.children,surface.getContext('2d'),view);applyGroupAppearance(surface,g,nodeLeaves(node),view);}c.save();c.globalAlpha=node.group.opacity??1;c.globalCompositeOperation=override||(node.group.blend==='pass-through'?'source-over':node.group.blend||'source-over');if(whole)c.drawImage(surface,view.x,view.y,w,h,0,0,w,h);else c.drawImage(surface,0,0);c.restore();if(temporary)surface.width=surface.height=1;};try{for(const node of entries){const l=node.layer;if(l?.hidden)continue;if(l?.clipToBelow){if(!base)continue;part??=scratch();const pc=part.getContext('2d');pc.clearRect(0,0,w,h);draw(node,pc,'source-over');pc.globalCompositeOperation='destination-in';pc.drawImage(base,0,0);pc.globalCompositeOperation='source-over';target.save();target.globalCompositeOperation=l.blend||'source-over';target.drawImage(part,0,0);target.restore();}else{draw(node,target);if(entries.some(n=>n.layer?.clipToBelow)){base??=scratch();const bc=base.getContext('2d');if(!l?.clipJoinPrevious)bc.clearRect(0,0,w,h);draw(node,bc,'source-over');}}}}finally{for(const c of [base,part])if(c)c.width=c.height=1;}}
  function renderRegion(layers,target,view){
    if(hasIsolatedGroups(layers)){renderGrouped(treeFromLayers(layers),target,view);return;}
    const {w,h}=view;target.clearRect(0,0,w,h);
    if(!layers.some(l=>l.clipToBelow)){layers.forEach(layer=>paint(layer,target,null,view));return;}
    for(const c of [clipBase,clipLayer])if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
    const bc=clipBase.getContext('2d'),lc=clipLayer.getContext('2d');bc.clearRect(0,0,w,h);
    for(const l of layers){if(!l.clipToBelow){if(!l.clipJoinPrevious)bc.clearRect(0,0,w,h);if(!l.hidden){paint(l,bc,'source-over',view);paint(l,target,null,view);}continue;}if(l.hidden)continue;
      lc.clearRect(0,0,w,h);paint(l,lc,'source-over',view);lc.globalCompositeOperation='destination-in';lc.drawImage(clipBase,0,0);lc.globalCompositeOperation='source-over';target.save();target.globalCompositeOperation=l.blend||'source-over';target.drawImage(clipLayer,0,0);target.restore();}
  }
  function guardBand(layers){let halo=96;for(const l of layers){if(l.hidden)continue;const m=l.affine||[1,0,0,1],stretch=Math.max(1,Math.hypot(m[0],m[1])+Math.hypot(m[2],m[3]));for(const mask of l.mask||[]){if(mask.circular)halo=Math.max(halo,Math.ceil(mask.size*Math.max(l.w,l.h)*(1-(mask.hardness??100)/100)/2*stretch)+4);}if(l.type==='brush')halo=Math.max(halo,Math.ceil(l.size*(1-(l.hardness??100)/100)/2*Math.max(l.w/(l.originalW||l.w),l.h/(l.originalH||l.h))*stretch)+4);if(l.adjust?.blur)halo=Math.max(halo,Math.ceil(l.adjust.blur*4*stretch)+4);}return halo;}
  function beginComposition(layers){for(const c of groupSurfaceCache.values())c.width=c.height=1;groupSurfaceCache.clear();if(fullWarpCache&&!layers.includes(fullWarpCache.layer))fullWarpCache=null;}
  function renderOverview(layers,target,width,height){if(hasIsolatedGroups(layers)||layers.some(l=>!l.hidden&&(l.clipToBelow||l.mask?.length||l.layerStyle?.outline||l.layerStyle?.shadow||l.adjust?.blur||l.type==='brush'&&(l.hardness??100)<100)))return false;const size=getDocumentSize();target.clearRect(0,0,width,height);target.save();try{target.scale(width/size.width,height/size.height);for(const l of layers)paint(l,target,null,{x:0,y:0,w:size.width,h:size.height});}finally{target.restore();}return true;}
  function renderTile(layers,target,box,halo=guardBand(layers)){
    const {width:w,height:h}=getDocumentSize(),{x,y,w:tw,h:th}=box;
    const left=Math.max(0,x-halo),top=Math.max(0,y-halo),right=Math.min(w,x+tw+halo),bottom=Math.min(h,y+th+halo),region={x:left,y:top,w:right-left,h:bottom-top};
    if(tileCanvas.width!==region.w||tileCanvas.height!==region.h){tileCanvas.width=region.w;tileCanvas.height=region.h;}
    renderRegion(layers,tileCanvas.getContext('2d'),region);
    target.clearRect(0,0,tw,th);target.drawImage(tileCanvas,x-left,y-top,tw,th,0,0,tw,th);
  }
  function renderCompositionCore(layers){beginComposition(layers);const {width:w,height:h}=getDocumentSize(),complex=hasIsolatedGroups(layers)||layers.some(l=>!l.hidden&&(l.clipToBelow||l.mask?.length||l.layerStyle&&(l.layerStyle.outline||l.layerStyle.shadow)));
    if(w*h<=tileThreshold||!complex){renderRegion(layers,ctx,{x:0,y:0,w,h});return;}
    const halo=guardBand(layers);if(halo>512){renderRegion(layers,ctx,{x:0,y:0,w,h});return;}
    ctx.clearRect(0,0,w,h);
    for(const tile of tileRegions(w,h,tileEdge,halo)){const {region}=tile;if(tileCanvas.width!==region.w||tileCanvas.height!==region.h){tileCanvas.width=region.w;tileCanvas.height=region.h;}
      renderRegion(layers,tileCanvas.getContext('2d'),region);ctx.drawImage(tileCanvas,tile.sx,tile.sy,tile.w,tile.h,tile.x,tile.y,tile.w,tile.h);}
  }
 return {transform,adjustedImage,paint,paintRaw,renderSubset(layers,target,view){beginComposition(layers);renderRegion(layers,target,view);},renderComposition:renderCompositionCore,renderTile,renderOverview,beginComposition,guardBand,invalidate:l=>{adjustmentCache.delete(l);if(fullWarpCache?.layer===l)fullWarpCache=null;}};
}
