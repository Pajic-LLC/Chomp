// Shared capacity contract for the editor, clipboard, project and export.
export const MAX_IMAGE_EDGE=16384;
export const MAX_IMAGE_PIXELS=100_000_000;
export const MAX_DOCUMENT_PIXELS=300_000_000;
export const MAX_RASTER_ASSETS=64;
export const MAX_IMAGE_BYTES=256*1024*1024;
// CXD v2 is still a JSON/base64 container. Stay below V8's string ceiling.
export const MAX_PROJECT_BYTES=384*1024*1024;
export const MAX_EXPORT_BYTES=512*1024*1024;
export const validImageSize=(w,h)=>Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w<=MAX_IMAGE_EDGE&&h<=MAX_IMAGE_EDGE&&w*h<=MAX_IMAGE_PIXELS;
export const imageSizeError=(w,h)=>'Image '+w+' × '+h+' exceeds Chomp’s current 100 MP / 16,384 px per side limit. Original artwork has not been changed.';
export const pngSize=bytes=>{if(bytes.length<24||![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return null;const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);return {width:view.getUint32(16),height:view.getUint32(20)};};
