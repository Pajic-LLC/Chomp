import {refineMatte} from './studio-matte.js';
self.onmessage=({data:m})=>{try{const mask=refineMatte(new Uint8ClampedArray(m.rgba),new Uint8Array(m.mask),m.w,m.h,m.options);self.postMessage({mask:mask.buffer},[mask.buffer]);}catch(e){self.postMessage({error:e.message});}};
