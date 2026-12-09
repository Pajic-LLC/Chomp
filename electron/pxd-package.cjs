'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const MAX_DB=64*1024*1024;
async function packageFile(root,name,max){const candidate=path.join(root,name),stat=await fs.lstat(candidate);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>max)throw Error('Invalid or oversized PXD package entry: '+name);const real=await fs.realpath(candidate);if(!real.startsWith(root+path.sep))throw Error('PXD package entry escapes document.');return real;}
function blobPayload(bytes,type){if(!(bytes instanceof Uint8Array)||bytes.length<12)return null;const b=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);if(b.toString('ascii',0,4)!=='4-tP'||b.toString('ascii',4,8)!==type.split('').reverse().join(''))return null;const n=b.readUInt32LE(8);if(n> b.length-12)return null;return b.subarray(12,12+n);}
function layerName(bytes){const p=blobPayload(bytes,'Strn');if(!p||p.length<4)return null;const n=p.readUInt32LE(0);if(n>4096)return null;const rest=p.subarray(4);try{const text=new TextDecoder('utf-8',{fatal:true}).decode(rest.subarray(0,n));if(text&&[...text].length===n&&!text.includes('\0'))return text.slice(0,300);}catch{}if(n*2<=rest.length){const t=rest.subarray(0,n*2).toString('utf16le');if(t&&!t.includes('\0'))return t.slice(0,300);}return null;}
function layerFlags(bytes){const p=blobPayload(bytes,'UI64');if(!p||p.length<8)return null;const flags=p.readBigUInt64LE(0);return {visible:!!(flags&1n),locked:!!(flags&2n),clipping:!!(flags&8n),mask:!!(flags&16n)};}
async function inspectPxd(root){root=await fs.realpath(root);const file=await packageFile(root,'metadata.info',MAX_DB);
 // SQLite is built into the pinned Electron/Node runtime. Open read-only;
 // never execute queries obtained from a document or load extensions.
 const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync(file,{readOnly:true,allowExtension:false});
 try{db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');const tables=new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(r=>r.name));for(const k of ['document_layers','layer_info'])if(!tables.has(k))throw Error('Unknown Pixelmator metadata schema.');
 const rows=db.prepare('SELECT id, identifier, parent_identifier, index_at_parent, type FROM document_layers LIMIT 1001').all();if(rows.length>1000)throw Error('PXD layer count exceeds inspection limit.');const ids=new Set(rows.map(r=>r.identifier));if(ids.size!==rows.length)throw Error('Duplicate PXD layer identifiers.');
 const layerInfo=db.prepare("SELECT key,value FROM layer_info WHERE layer_id=? AND key IN ('name','flags') AND length(value)<=32768");const types={1:'raster',2:'text',3:'vector',4:'group'};
 const layers=rows.map(r=>{if(r.parent_identifier&&!ids.has(r.parent_identifier))throw Error('Invalid PXD layer hierarchy.');const info=Object.fromEntries(layerInfo.all(r.id).map(x=>[x.key,x.value]));return {id:String(r.identifier).slice(0,128),parent:r.parent_identifier?String(r.parent_identifier).slice(0,128):null,index:r.index_at_parent,type:types[r.type]||'unknown',name:layerName(info.name)||'Unnamed layer',flags:layerFlags(info.flags)};});
 const byId=new Map(layers.map(l=>[l.id,l]));for(const l of layers){let cursor=l,seen=new Set();while(cursor?.parent){if(seen.has(cursor.id)||seen.size>=64)throw Error('Invalid PXD layer hierarchy.');seen.add(cursor.id);cursor=byId.get(cursor.parent);}}
 const counts={raster:0,text:0,vector:0,group:0,unknown:0};for(const l of layers)counts[l.type]++;return {layers,counts};
 }finally{db.close();}
}
module.exports={inspectPxd,blobPayload,layerName,layerFlags,packageFile};
