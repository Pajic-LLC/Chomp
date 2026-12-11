'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{fileURLToPath}=require('node:url');
const {MAX_IMAGE_BYTES:MAX_IMAGE,validImageSize,imageSizeError,pngSize}=require('./image-limits.mjs');
const os=require('node:os'),{execFile}=require('node:child_process'),{promisify}=require('node:util');const run=promisify(execFile);
const MAX_TEXT=2e6;const {CXD_MAX}=require('./cxd-envelope.mjs'),{readCxdStructure}=require('./cxd-structure.mjs');const groupType='web application/x-chomp-group';const groupMarker=/^Chomp group [0-9a-f-]{36}$/i;
// Match the representation, not the application that supplied it. Raw OS names
// are not necessarily MIME types and may differ between macOS and Windows.
const svgText=s=>typeof s==='string'&&s.length<=MAX_TEXT&&/<(?:[\w.-]+:)?svg[\s>][\s\S]*?(?:<\/(?:[\w.-]+:)?svg\s*>|\/\s*>)/i.test(s)&&!/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(s);
const rawName=type=>type.toLowerCase().trim().match(/^electron application\/osclipboard;\s*format\s*=\s*(?:"([^"]+)"|([^;]+))$/)?.slice(1).find(Boolean)?.trim()||type.toLowerCase().trim().replace(/^web /,'').split(';')[0].trim();
const clipboardKind=type=>{const raw=rawName(type);if(['image/svg+xml','image/svg','application/svg+xml','public.svg-image','public.svg','svg','svg image','scalable vector graphics','com.adobe.svg','corepasteboardflavortype 0x53564720'].includes(raw))return 'svg';if(['application/pdf','public.pdf','pdf','adobe pdf','com.adobe.pdf','apple pdf pasteboard type','corepasteboardflavortype 0x50444620'].includes(raw))return 'pdf';if(['application/postscript','application/eps','image/eps','image/x-eps','application/x-eps','com.adobe.encapsulated-postscript','com.adobe.postscript','eps','postscript','adobe ai3','aicb','com.adobe.illustrator.aicb'].includes(raw))return 'eps';if(['text/uri-list','public.file-url','public.url','public.file-url-list','nsfilenamespboardtype'].includes(raw))return 'file';if(['public.utf8-plain-text','public.utf16-plain-text','public/utf8-plain-text','cf_unicodetext','cf_text','utf8_string','string','text'].includes(raw))return 'text/plain';if(['public.html','html format'].includes(raw))return 'text/html';if(['public.png','public.jpeg','public.tiff','tiff','nstiffpboardtype','next tiff v4.0 pasteboard type','com.compuserve.gif','org.webmproject.webp','public.heic','public.avif','com.microsoft.bmp'].includes(raw))return 'raster-native';if(['text/plain','text/html','image/png','image/jpeg','image/webp','image/bmp','image/tiff','image/gif','image/avif'].includes(raw))return raw;if(/^electron application\/osclipboard/i.test(type)||/^web /i.test(type)||/svg|pdf|eps|postscript|illustrator|vector|aicb|metafile/i.test(raw))return 'probe';return null;};
function vectorSignature(bytes){const b=Buffer.from(bytes);if(b.subarray(0,5).toString()==='%PDF-')return 'pdf';if(b.subarray(0,11).toString()==='%!PS-Adobe-'||b.subarray(0,4).equals(Buffer.from([0xc5,0xd0,0xd3,0xc6])))return 'eps';return null;}
function decodeSvg(bytes){const b=Buffer.from(bytes);let s;const n=Math.min(b.length,128);let even=0,odd=0;for(let i=0;i<n;i++)if(b[i]===0){if(i%2)odd++;else even++;}const le=b[0]===255&&b[1]===254,be=b[0]===254&&b[1]===255;if(le||(!be&&odd>n/5&&even<odd/4))s=b.subarray(le?2:0).toString('utf16le');else if(be||(even>n/5&&odd<even/4)){const copy=Buffer.from(b.subarray(be?2:0));s=copy.subarray(0,copy.length-copy.length%2).swap16().toString('utf16le');}else s=b.toString('utf8');return s.replace(/^\uFEFF/,'').replace(/\0+$/,'');}
// File-manager copies may expose a local file URI rather than SVG bytes.
const rasterFileTypes={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.bmp':'image/bmp','.avif':'image/avif','.ico':'image/x-icon','.tif':'image/tiff','.tiff':'image/tiff','.heic':'image/heic','.heif':'image/heif'};
async function readArtworkFile(value){
 for(const line of value.replace(/\0+$/,'').split(/\r?\n/)){
  if(!line||line.startsWith('#'))continue;let url;try{url=new URL(line.trim());}catch{continue;}
  if(url.protocol!=='file:'||url.hostname||url.search||url.hash)continue;
  const file=fileURLToPath(url),ext=path.extname(file).toLowerCase(),type=rasterFileTypes[ext];
  if(!type&&!['.svg','.pdf','.eps','.ai'].includes(ext))throw Error('The copied file is not a supported artwork format.');
  const info=await fs.lstat(file);if(!info.isFile()||info.isSymbolicLink()||info.size<=0||info.size>(ext==='.svg'?MAX_TEXT:MAX_IMAGE))throw Error('Copied artwork is unavailable or exceeds Chomp’s current capacity.');
  const handle=await fs.open(file,'r');try{
   const stat=await handle.stat();if(stat.ino!==info.ino||stat.dev!==info.dev||stat.size!==info.size)throw Error('Copied file changed.');
   const buffer=Buffer.alloc(info.size+1);let offset=0;while(offset<buffer.length){const {bytesRead}=await handle.read(buffer,offset,buffer.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}if(offset!==info.size)throw Error('Copied file changed.');const data=buffer.subarray(0,offset);
   if(type){const header=pngSize(data);if(header&&!validImageSize(header.width,header.height))throw Error(imageSizeError(header.width,header.height));return {raster:data,type,name:path.basename(file)};}
   return ext==='.svg'?{svg:decodeSvg(data)}:{document:data,kind:vectorSignature(data)};
  }finally{await handle.close();}
 }
 return null;
}
const explicitFileFormat=t=>['public.file-url','public.file-url-list','nsfilenamespboardtype'].includes(rawName(t));
const localFileText=s=>typeof s==='string'&&/(?:^|\r?\n)\s*file:\/\//i.test(s);
async function readFileFlavor(bytes,format){
 if(!bytes?.length||bytes.length>MAX_TEXT)return '';
 const value=decodeSvg(bytes);if(localFileText(value))return value;
 if(!explicitFileFormat(format)||process.platform!=='darwin')return '';
 // Finder may publish a property-list array of paths instead of URI strings.
 if(!value.startsWith('bplist00')&&!/^\s*<\?xml/i.test(value))return '';
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-file-clipboard-'));
 try{const input=path.join(dir,'files.plist');await fs.writeFile(input,bytes,{mode:0o600});const {stdout}=await run('/usr/bin/plutil',['-convert','json','-o','-',input],{timeout:5000,maxBuffer:MAX_TEXT});const entries=JSON.parse(stdout);if(!Array.isArray(entries))return '';return entries.slice(0,32).filter(x=>typeof x==='string'&&(path.isAbsolute(x)||x.startsWith('file://'))).map(x=>x.startsWith('file://')?x:require('node:url').pathToFileURL(x).href).join('\n');}catch{return '';}finally{await fs.rm(dir,{recursive:true,force:true});}
}

const isTiff=b=>b.length>=8&&((b[0]===73&&b[1]===73&&[42,43].includes(b[2])&&b[3]===0)||(b[0]===77&&b[1]===77&&b[2]===0&&[42,43].includes(b[3])));
async function macRaster(bytes){if(process.platform!=='darwin'||!isTiff(bytes))return null;const dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-paste-'));try{const input=path.join(dir,'image.tiff'),output=path.join(dir,'image.png');await fs.writeFile(input,bytes,{mode:0o600});const {stdout}=await run('/usr/bin/sips',['-g','pixelWidth','-g','pixelHeight',input],{timeout:15000,maxBuffer:65536});const w=Number(stdout.match(/pixelWidth:\s*(\d+)/)?.[1]),h=Number(stdout.match(/pixelHeight:\s*(\d+)/)?.[1]);if(!validImageSize(w,h))throw Error(imageSizeError(w,h));await run('/usr/bin/sips',['-s','format','png',input,'--out',output],{timeout:30000,maxBuffer:65536});const stat=await fs.stat(output);if(stat.size>MAX_IMAGE)throw Error('Clipboard image exceeds the encoded-image limit.');return await fs.readFile(output);}finally{await fs.rm(dir,{recursive:true,force:true});}}
function registerClipboard(handle,{clipboard,ClipboardItem,nativeImage,convertPdf,convertDocument,decodeNativeRaster=macRaster}){
 async function rasterBytes(bytes){if(!bytes?.length||bytes.length>MAX_IMAGE)return null;const header=pngSize(bytes);if(header){if(!validImageSize(header.width,header.height))throw Error(imageSizeError(header.width,header.height));return new Uint8Array(bytes);}if(isTiff(bytes)){const converted=await decodeNativeRaster(bytes);if(converted){const size=pngSize(converted);if(!size||!validImageSize(size.width,size.height)||converted.length>MAX_IMAGE)throw Error('Invalid converted clipboard image.');return new Uint8Array(converted);}}const image=nativeImage.createFromBuffer(bytes);if(!image||image.isEmpty())return null;const {width,height}=image.getSize();if(!validImageSize(width,height))throw Error(imageSizeError(width,height));const b=image.toPNG();if(b.length>MAX_IMAGE)throw Error('Clipboard image exceeds the encoded-image limit.');return new Uint8Array(b);}
 async function rawFileUris(formats){if(typeof clipboard.readBuffer!=='function')return '';for(const format of formats){if(clipboardKind(format)!=='file')continue;try{const value=await readFileFlavor(await clipboard.readBuffer(format),format);if(localFileText(value))return value;}catch{}}return '';}
 async function resolveFile(uris,formats){
  const claimed=localFileText(uris)||formats.some(explicitFileFormat);
  if(!claimed)return null;
  try{const file=await readArtworkFile(uris);if(!file)throw Error('The copied file could not be read. Copy the image itself or open the file in Chomp.');if(file.raster){if(['image/tiff','image/heic','image/heif'].includes(file.type)){const png=await rasterBytes(file.raster);if(!png)throw Error('The copied image format could not be decoded.');return {fileImage:{bytes:png,type:'image/png',name:file.name.replace(/\.[^.]+$/,'.png')}};}return {fileImage:{bytes:new Uint8Array(file.raster),type:file.type,name:file.name}};}if(file.svg&&svgText(file.svg))return {svg:file.svg};if(file.kind){const convert=convertDocument||(file.kind==='pdf'?convertPdf:null);if(!convert)throw Error('Copied vector document conversion is unavailable.');const converted=await convert(file.document,file.kind);if(converted.svg&&svgText(converted.svg))return {svg:converted.svg};if(converted.png)return {png:converted.png};}throw Error('Copied artwork could not be decoded.');}catch(error){return {fileError:error.code?'The copied artwork file is unavailable. Copy it again or open it directly.':error.message};}
 }
 async function rawRaster(formats){if(typeof clipboard.readBuffer!=='function')return null;for(const format of formats){const kind=clipboardKind(format);if(kind!=='raster-native'&&!kind?.startsWith('image/'))continue;try{const bytes=await clipboard.readBuffer(format);const result=await rasterBytes(bytes);if(result)return result;}catch{}}return null;}
 let pending=Promise.resolve();
 handle('studio-write-clipboard',payload=>{
  const text=payload?.text,png=payload?.png,group=payload?.group;if(group!==undefined){if(!(group instanceof Uint8Array)||group.length>CXD_MAX||!groupMarker.test(text))throw Error('Invalid editable group clipboard payload.');readCxdStructure(group);}if(typeof text!=='string'||text.length>MAX_TEXT||typeof png!=='string'||png.length>Math.ceil(MAX_IMAGE/3)*4+22||!png.startsWith('data:image/png;base64,'))throw Error('Invalid Chomp clipboard payload.');
  const bytes=Buffer.from(png.slice(22),'base64');if(bytes.length<24||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||bytes.length>MAX_IMAGE||!validImageSize(bytes.readUInt32BE(16),bytes.readUInt32BE(20)))throw Error('Clipboard image exceeds Chomp’s current capacity.');
  const image=nativeImage.createFromBuffer(bytes);if(image.isEmpty())throw Error('Invalid Chomp clipboard image.');
  const write=async()=>{const data={'text/plain':text,'image/png':new Blob([new Uint8Array(bytes)],{type:'image/png'})};if(svgText(text)){const svg=new Blob([text],{type:'image/svg+xml'});data['image/svg+xml']=svg;data['web image/svg+xml']=svg;if(process.platform==='darwin')data['electron application/osclipboard;format="public.svg-image"']=svg;}if(typeof ClipboardItem==='function'){if(group)data[groupType]=new Blob([group],{type:'application/x-chomp-group'});await clipboard.write([new ClipboardItem(data)]);}else await clipboard.write({text,image});return true;};
  pending=pending.catch(()=>{}).then(write);return pending;
 });
 handle('studio-read-clipboard',async()=>{
  await pending.catch(()=>{});
  if(typeof ClipboardItem==='function'){
   let items=[];try{items=await clipboard.read()||[];}catch{}let text='',svg='',html='',png=null,pdf=null,eps=null,group=null,fileUris='',vectorError='',rasterError='',probeCount=0,probeBytes=0;
   let rawFormats=[];try{rawFormats=await clipboard.availableFormats?.()||[];}catch{}const formats=[...new Set([...items.flatMap(item=>Array.from(item.types||[])),...rawFormats])].filter(t=>typeof t==='string').slice(0,40).map(t=>t.replace(/[\x00-\x1f\x7f]/g,'').slice(0,160));
   // Read known representations first; only then inspect a bounded set of
   // custom binary formats for actual SVG/PDF/EPS signatures.
   for(const item of items){const type=Array.from(item.types||[]).find(t=>t===groupType||t==='application/x-chomp-group');if(!type)continue;try{const blob=await item.getType(type);if(blob.size>CXD_MAX)continue;const bytes=new Uint8Array(await blob.arrayBuffer());readCxdStructure(bytes);group=bytes;break;}catch{}}const entries=items.flatMap(item=>Array.from(item.types||[]).map(type=>({item,type,kind:clipboardKind(type)}))).filter(e=>e.kind).sort((a,b)=>(a.kind==='probe'?1:0)-(b.kind==='probe'?1:0));
   for(const {item,type,kind} of entries){
     if(kind==='probe'&&(svg||pdf||eps||probeCount>=12||probeBytes>=16*1024*1024))continue;
     try{const blob=await item.getType(type);if(!blob||typeof blob.arrayBuffer!=='function'){if(['svg','pdf','eps'].includes(kind))vectorError='Native vector clipboard returned no binary payload.';continue;}
      if(kind==='file'){if(blob.size<=MAX_TEXT&&!localFileText(fileUris)){const value=await readFileFlavor(Buffer.from(await blob.arrayBuffer()),type);if(localFileText(value))fileUris=value;}continue;}
      if(['svg','pdf','eps','probe'].includes(kind)){
       if(blob.size>(kind==='svg'?MAX_TEXT:kind==='probe'?Math.min(8*1024*1024,16*1024*1024-probeBytes):MAX_IMAGE)){if(kind!=='probe')vectorError='Vector clipboard exceeds Chomp’s current capacity.';continue;}
       if(kind==='probe'){probeCount++;probeBytes+=blob.size;}
       const bytes=Buffer.from(await blob.arrayBuffer()),signature=vectorSignature(bytes);
       if(signature==='pdf'){pdf??=bytes;continue;}if(signature==='eps'){eps??=bytes;continue;}
       if(bytes.length<=MAX_TEXT){const value=decodeSvg(bytes);if(svgText(value)){if(!svg)svg=value;continue;}}
       if(kind!=='probe')vectorError='Unsupported or malformed '+kind.toUpperCase()+' clipboard representation.';continue;
      }
      if(kind==='text/plain'||kind==='text/html'){if(blob.size>MAX_TEXT)continue;const value=decodeSvg(await blob.arrayBuffer());if(kind==='text/plain'&&!text)text=value;else if(kind==='text/html'&&!html)html=value;}
      else if(!png){if(blob.size>MAX_IMAGE){rasterError='Clipboard image exceeds the 256 MiB encoded-image limit.';continue;}const bytes=Buffer.from(await blob.arrayBuffer());png=await rasterBytes(bytes);}
     }catch(error){if(['svg','pdf','eps'].includes(kind))vectorError=error.message;else if(kind==='raster-native'||kind?.startsWith('image/'))rasterError=error.message;}
   }
   if(!svg&&svgText(text))svg=text;
   if(!localFileText(fileUris))fileUris=await rawFileUris(rawFormats);
   if(!text&&typeof clipboard.readText==='function'){try{const value=await clipboard.readText();if(typeof value==='string'&&value.length<=MAX_TEXT)text=value;}catch{}}
   const file=await resolveFile(localFileText(fileUris)?fileUris:text,formats);
   if(file)return {...file,text:'',html:'',formats};
   if(!svg&&!svgText(html)&&(pdf||eps)){try{const kind=pdf?'pdf':'eps',convert=convertDocument||(kind==='pdf'?convertPdf:null);if(!convert)throw Error(kind.toUpperCase()+' clipboard conversion is unavailable.');const converted=await convert(pdf||eps,kind);if(converted.svg&&svgText(converted.svg))svg=converted.svg;else if(converted.png){png=converted.png;vectorError='The vector clipboard artwork requires raster import.';}else throw Error('Vector clipboard contains no supported artwork.');}catch(error){vectorError=error.message;}}
   if(!png)png=await rawRaster(rawFormats);if(!png&&typeof clipboard.readImage==='function'){try{const image=await clipboard.readImage();if(image&&!image.isEmpty()){const {width,height}=image.getSize();if(validImageSize(width,height)){const b=image.toPNG();if(b.length<=MAX_IMAGE)png=new Uint8Array(b);else rasterError='Clipboard image exceeds the 256 MiB encoded-image limit.';}else rasterError=imageSizeError(width,height);}}catch{}}
   if(!text&&typeof clipboard.readText==='function'){try{const value=await clipboard.readText();if(typeof value==='string'&&value.length<=MAX_TEXT)text=value;}catch{}}
   if(!html&&typeof clipboard.readHTML==='function'){try{const value=await clipboard.readHTML();if(typeof value==='string'&&value.length<=MAX_TEXT)html=value;}catch{}}
   // Format names only: never expose arbitrary clipboard contents in diagnostics.
   return svg||png||text||html||vectorError||rasterError||formats.length||group?{...(group&&groupMarker.test(text)?{group}:{}),...(svg?{svg}:{}),...(png?{png}:{}),text,html,formats,...(vectorError&&!svg?{vectorError}:{}),...(rasterError&&!png?{rasterError}:{})}:null;
  }
  const formats=typeof clipboard.availableFormats==='function'?await clipboard.availableFormats():[];let svg='';
  for(const format of Array.isArray(formats)?formats:[]){if(!/^(image\/svg\+xml|public\.svg-image|public\.svg|SVG)$/i.test(format))continue;try{const b=await clipboard.readBuffer(format);if(b.length<=MAX_TEXT&&svgText(b.toString('utf8')))svg=b.toString('utf8');}catch{}}
  const plain=await clipboard.readText(),text=typeof plain==='string'&&plain.length<=MAX_TEXT?plain:'';if(!svg&&svgText(text))svg=text;
  const fileUris=await rawFileUris(formats),file=await resolveFile(localFileText(fileUris)?fileUris:text,formats);if(file)return {...file,text:'',html:'',formats};
  let png=await rawRaster(formats);const image=await clipboard.readImage();if(!png&&!image.isEmpty()){const {width,height}=image.getSize();if(!validImageSize(width,height))throw Error(imageSizeError(width,height));const b=image.toPNG();if(b.length<=MAX_IMAGE)png=new Uint8Array(b);}
  return svg||png||text?{...(svg?{svg}:{}),...(png?{png}:{}),text}:null;
 });
}
module.exports={registerClipboard};
