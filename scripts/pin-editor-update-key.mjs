import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {validateTrust}=require('../electron/editor-update-signature.cjs');
export function addPublicKey(trust,pem,macTeamId){
 if(typeof pem!=='string'||!/^-----BEGIN PUBLIC KEY-----\r?\n[\s\S]+\r?\n-----END PUBLIC KEY-----\s*$/.test(pem))throw Error('Provide only an SPKI public key PEM, never a private key.');
 const key=crypto.createPublicKey(pem);if(key.asymmetricKeyType!=='ed25519')throw Error('Ed25519 public key required.');
 const publicKey=key.export({type:'spki',format:'pem'}),id=crypto.createHash('sha256').update(key.export({type:'spki',format:'der'})).digest('hex').slice(0,32);
 if(!Array.isArray(trust.keys))throw Error('Invalid existing release trust.');
 const existing=trust.keys.find(k=>k.id===id);
 if(existing&&existing.publicKey!==publicKey)throw Error('Conflicting existing key.');
 const next={...trust,keys:existing?trust.keys:[...trust.keys,{id,publicKey}]};
 if(macTeamId!==undefined){if(!/^[A-Z0-9]{10}$/.test(macTeamId))throw Error('Actual Apple Team ID required.');if(trust.macTeamId&&trust.macTeamId!==macTeamId)throw Error('Publisher rotation requires separate review.');next.macTeamId=macTeamId;validateTrust(next,'darwin');}
 return {id,trust:next};
}
if(process.argv[1]&&new URL('file://'+process.argv[1]).href===import.meta.url){
 const [publicFile,team,...extra]=process.argv.slice(2);if(!publicFile||extra.length)throw Error('Usage: node scripts/pin-editor-update-key.mjs PUBLIC_KEY_PEM [MAC_TEAM_ID]');
 const file=new URL('../electron/editor-update-trust.json',import.meta.url),old=JSON.parse(await fs.readFile(file,'utf8')),pem=await fs.readFile(publicFile,'utf8');
 const {id,trust}=addPublicKey(old,pem,team);
 await fs.writeFile(file,JSON.stringify(trust,null,2)+'\n');
 console.log('Public release key ID: '+id+'; '+(trust.macTeamId?'macOS publisher pin present':'Apple publisher pin pending'));
 console.log('Review and commit only electron/editor-update-trust.json. Private keys must never enter Git.');
}
