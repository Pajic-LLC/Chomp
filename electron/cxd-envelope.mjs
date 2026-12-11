// CXD container v1: magic, version, header size, payload length, CRC32.
// Payload schema is independently versioned. All fields use little endian.
import {MAX_PROJECT_BYTES} from './image-limits.mjs';
export const CXD_MAX=MAX_PROJECT_BYTES;
const magic=Uint8Array.of(67,88,68,13,10,26,10,0);
const table=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
export function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
export function isCxd(bytes){return bytes instanceof Uint8Array&&bytes.length>=8&&magic.every((v,i)=>bytes[i]===v);}
export function packCxd(payload){if(!(payload instanceof Uint8Array)||payload.length<2||payload.length>CXD_MAX-20)throw Error('CXD exceeds the document size limit.');const out=new Uint8Array(payload.length+20);out.set(magic);const v=new DataView(out.buffer);v.setUint16(8,1,true);v.setUint16(10,20,true);v.setUint32(12,payload.length,true);v.setUint32(16,crc32(payload),true);out.set(payload,20);return out;}
export function unpackCxd(bytes){if(!isCxd(bytes)||bytes.length<20||bytes.length>CXD_MAX)throw Error('Invalid or truncated CXD container.');const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);if(v.getUint16(8,true)!==1||v.getUint16(10,true)!==20)throw Error('Unsupported CXD container version. Update Chomp before opening.');const n=v.getUint32(12,true);if(n<2||n!==bytes.length-20)throw Error('CXD document is incomplete or has unexpected trailing data.');const payload=bytes.subarray(20);if(crc32(payload)!==v.getUint32(16,true))throw Error('CXD integrity check failed. The file may be damaged; restore the previous saved copy.');return payload;}
