'use strict';
const crypto=require('node:crypto');
const trust=require('./editor-update-trust.json');
const {versionParts,compare}=require('./editor-releases.cjs');
const FIELDS=['schema','product','version','filename','sha256','size','platform','arch','healthProtocol'];
function commercial(version){return ['public-beta','rc','stable'].includes(versionParts(version)?.stage);}
const hardenedFloor=versionParts('3.0.0-beta.11');
function hardened(version){const v=versionParts(version);return !!v&&compare(v,hardenedFloor)>=0;}
function requiresSignature(current,target){return commercial(current)||commercial(target)||hardened(current)||hardened(target);}
function canonical(m){return Buffer.from(JSON.stringify(Object.fromEntries(FIELDS.map(k=>[k,m[k]]))),'utf8');}
function validateTrust(t=trust,platform=process.platform){
 if(!['darwin','win32'].includes(platform))throw Error('Unsupported commercial update platform.');
 if(!Array.isArray(t.keys)||!t.keys.length)throw Error('Commercial update trust has not been provisioned.');
 if(platform==='darwin'&&!/^[A-Z0-9]{10}$/.test(t.macTeamId||''))throw Error('macOS publisher trust has not been provisioned.');
 if(platform==='win32'&&(!Array.isArray(t.windowsSignerThumbprints)||!t.windowsSignerThumbprints.length||!t.windowsSignerThumbprints.every(v=>/^[A-F0-9]{40}$/.test(v))))throw Error('Windows publisher trust has not been provisioned.');
 const ids=new Set();for(const k of t.keys){if(!/^[a-f0-9]{32}$/.test(k.id||'')||ids.has(k.id)||typeof k.publicKey!=='string')throw Error('Invalid release signing key');const key=crypto.createPublicKey(k.publicKey);if(key.asymmetricKeyType!=='ed25519'||crypto.createHash('sha256').update(key.export({type:'spki',format:'der'})).digest('hex').slice(0,32)!==k.id)throw Error('Invalid release signing key');ids.add(k.id);}
 return t;
}
function verifyManifest(m,candidate,platform,t=trust){
 validateTrust(t,platform);
 if(!m||Object.keys(m).sort().join(',')!==[...FIELDS,'keyId','signature'].sort().join(',')||m.schema!==1||m.product!=='us.pajic.chomp'||m.version!==candidate.version||m.filename!==candidate.filename||m.sha256!==candidate.sha256||m.size!==candidate.size||m.platform!==platform||m.arch!==candidate.arch||m.healthProtocol!==1||! /^[A-Za-z0-9_-]{86}$/.test(m.signature||''))throw Error('Update manifest does not match release asset.');
 const key=t.keys.find(x=>x.id===m.keyId);if(!key||!crypto.verify(null,canonical(m),key.publicKey,Buffer.from(m.signature,'base64url')))throw Error('Update signature is invalid.');
 return {healthProtocol:m.healthProtocol,macTeamId:t.macTeamId,windowsSignerThumbprints:t.windowsSignerThumbprints};
}
async function readManifest(candidate,open,platform,t=trust){
 if(!candidate.manifestUrl)throw Error('Commercial update is missing its signed manifest.');
 const stream=await open(candidate.manifestUrl);let size=0;const chunks=[];
 try{for await(const chunk of stream){size+=chunk.length;if(size>8192)throw Error('Update manifest too large.');chunks.push(Buffer.from(chunk));}}finally{stream.destroy();}
 return verifyManifest(JSON.parse(Buffer.concat(chunks).toString('utf8')),candidate,platform,t);
}
module.exports={commercial,requiresSignature,canonical,validateTrust,verifyManifest,readManifest};
