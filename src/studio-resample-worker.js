import {resamplePixels} from './studio-resample.js';
self.onmessage=({data:{pixels,w,h,W,H,method}})=>{try{const result=resamplePixels(new Uint8ClampedArray(pixels),w,h,W,H,method);self.postMessage({pixels:result.buffer},[result.buffer]);}catch(e){self.postMessage({error:e.message});}};
