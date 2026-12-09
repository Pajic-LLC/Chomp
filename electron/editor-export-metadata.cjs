'use strict';
const {createSidecar}=require('./metadata-sidecar.cjs');
function crc32(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function embedExportMetadata(input,format,fields){const b=Buffer.from(input);const xmp=Buffer.from(createSidecar(fields),'utf8');if(format==='jpg'){const payload=Buffer.concat([Buffer.from('http://ns.adobe.com/xap/1.0/\0'),xmp]);if(payload.length>65533)throw Error('XMP too large.');const head=Buffer.alloc(4);head[0]=255;head[1]=225;head.writeUInt16BE(payload.length+2,2);return Buffer.concat([b.subarray(0,2),head,payload,b.subarray(2)]);}
if(format==='png'){const payload=Buffer.concat([Buffer.from('XML:com.adobe.xmp\0\0\0\0\0'),xmp]),type=Buffer.from('iTXt'),chunk=Buffer.alloc(12+payload.length);chunk.writeUInt32BE(payload.length,0);type.copy(chunk,4);payload.copy(chunk,8);chunk.writeUInt32BE(crc32(Buffer.concat([type,payload])),8+payload.length);if(b.length<33||b.toString('ascii',12,16)!=='IHDR')throw Error('Invalid PNG export.');return Buffer.concat([b.subarray(0,33),chunk,b.subarray(33)]);}
if(format==='svg'){const text=b.toString('utf8'),end=text.indexOf('>');if(!text.startsWith('<svg ')||end<0)throw Error('Invalid SVG export.');const xml=xmp.toString('utf8').replace(/^<\?xml[^?]*\?>\s*/,'');return Buffer.from(text.slice(0,end+1)+'<metadata>'+xml+'</metadata>'+text.slice(end+1));}
throw Error('Metadata is not supported in this export format.');}
module.exports={embedExportMetadata};
