// Run only on an authorized release workstation with an independently held Ed25519 key.
import fs from 'node:fs/promises';import path from 'node:path';import crypto from 'node:crypto';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);const {canonical,validateTrust}=require('../electron/editor-update-signature.cjs');
const [file,keyPath,version,platform,arch]=process.argv.slice(2);
if(!file||!keyPath||!version||!['darwin','win32'].includes(platform)||!['arm64','x64'].includes(arch))throw Error('Usage: node scripts/sign-editor-update.mjs ARTIFACT KEY_FILE VERSION PLATFORM ARCH');
const t=validateTrust();const key=crypto.createPrivateKey(await fs.readFile(keyPath));const pub=crypto.createPublicKey(key);const keyId=crypto.createHash('sha256').update(pub.export({type:'spki',format:'der'})).digest('hex').slice(0,32);if(key.asymmetricKeyType!=='ed25519'||!t.keys.some(k=>k.id===keyId))throw Error('Signing key not in reviewed release trust.');
const filename=path.basename(file);const {assetName}=require('../electron/editor-releases.cjs');if(filename!==assetName(version,{platform,arch,mode:platform==='darwin'?'mac':'windows'}))throw Error('Unexpected asset name');
const info=await fs.stat(file);if(!info.isFile()||info.size<1024*1024||info.size>512*1024*1024)throw Error('Invalid artifact size');const digest=crypto.createHash('sha256');for await(const chunk of (await import('node:fs')).createReadStream(file))digest.update(chunk);
const m={schema:1,product:'us.pajic.chomp',version,filename,sha256:digest.digest('hex'),size:info.size,platform,arch,healthProtocol:1};
await fs.writeFile(file+'.manifest.json',JSON.stringify({...m,keyId,signature:crypto.sign(null,canonical(m),key).toString('base64url')},null,2)+'\n',{flag:'wx'});
