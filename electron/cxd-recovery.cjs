'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const validId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
async function saveRecovery(root,{id,bytes}){
 if(!validId(id)||!(bytes instanceof Uint8Array))throw Error('Invalid recovery snapshot.');
 const {unpackCxd}=await import('./cxd-envelope.mjs');unpackCxd(bytes);
 await fs.mkdir(root,{recursive:true,mode:0o700});const target=path.join(root,'autosave-'+id+'.cxd'),temp=path.join(root,'.recovery-'+crypto.randomUUID()+'.tmp');
 try{const file=await fs.open(temp,'wx',0o600);try{await file.writeFile(bytes);await file.sync();}finally{await file.close();}const saved=await fs.readFile(temp);unpackCxd(saved);if(!Buffer.from(bytes).equals(saved))throw Error('Recovery verification failed.');await fs.rename(temp,target);
 // Bound only automatic snapshots; previous-save backups remain untouched.
 const entries=[];for(const name of await fs.readdir(root)){if(!/^autosave-[a-f0-9-]{36}\.cxd$/i.test(name))continue;const full=path.join(root,name),stat=await fs.lstat(full).catch(()=>null);if(stat?.isFile()&&!stat.isSymbolicLink())entries.push({full,mtime:stat.mtimeMs,size:stat.size});}
 entries.sort((a,b)=>b.mtime-a.mtime);let total=0;for(const [i,e] of entries.entries()){total+=e.size;if(e.full!==target&&(i>=20||total>512*1024*1024))await fs.unlink(e.full).catch(()=>{});}return true;
 }finally{await fs.unlink(temp).catch(()=>{});}
}
async function removeRecovery(root,id){if(!validId(id))throw Error('Invalid recovery ID.');await fs.unlink(path.join(root,'autosave-'+id+'.cxd')).catch(e=>{if(e.code!=='ENOENT')throw e;});}
module.exports={saveRecovery,removeRecovery};
