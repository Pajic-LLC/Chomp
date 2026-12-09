import avifEncoder from '@jsquash/avif/codec/enc/avif_enc.js';
import {initEmscriptenModule} from '@jsquash/avif/utils.js';
import {defaultOptions} from '@jsquash/avif/meta.js';
import wasm from '@jsquash/avif/codec/enc/avif_enc.wasm?url';
let pending;export async function encodeAvif(im,quality){pending??=initEmscriptenModule(avifEncoder,undefined,{locateFile:()=>wasm});const encoder=await pending,result=encoder.encode(new Uint8Array(im.data.buffer,im.data.byteOffset,im.data.byteLength),im.width,im.height,{...defaultOptions,quality:Math.max(10,Math.min(100,Number(quality)||90)),speed:8});if(!result)throw Error('AVIF encoding failed.');return new Uint8Array(result);}
