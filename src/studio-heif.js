// Decode outside the renderer event loop. A worker owns the decoder and its
// WASM heap for exactly one import; no network request or OS codec is needed.
import {MAX_IMAGE_BYTES, validImageSize} from '../electron/image-limits.mjs';
export async function decodeHeifBitmap(file) {
  if (!file.size || file.size > MAX_IMAGE_BYTES) throw Error('HEIC file exceeds the encoded-image limit or is empty.');
  const bytes=await file.arrayBuffer();
  const worker=new Worker(new URL('./studio-heif.worker.js',import.meta.url),{type:'module'});
  return new Promise((resolve,reject)=>{
    const fail=message=>{clearTimeout(timer);worker.terminate();reject(Error(message));};
    const timer=setTimeout(()=>fail('HEIC decoding timed out. Original artwork has not been changed.'),60000);
    worker.onerror=()=>fail('The HEIC image could not be decoded.');
    worker.onmessage=({data})=>{
      clearTimeout(timer);worker.terminate();
      if(data.error || !validImageSize(data.width,data.height) || !(data.rgba instanceof ArrayBuffer) || data.rgba.byteLength!==data.width*data.height*4) {
        reject(Error(data.error || 'Invalid HEIC image.'));return;
      }
      try{resolve(createImageBitmap(new ImageData(new Uint8ClampedArray(data.rgba),data.width,data.height)));}catch(err){reject(err);}
    };
    worker.postMessage(bytes,[bytes]);
  });
}
