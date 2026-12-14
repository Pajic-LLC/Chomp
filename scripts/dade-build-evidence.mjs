import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
const pin=JSON.parse(await fs.readFile(new URL('../config/dade-provider.json',import.meta.url),'utf8'));
const hash=async file=>crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex');
const filename=process.platform==='win32'?'dade-beta.exe':'dade-beta';
export async function writeDadeEvidence(root){
 const source=path.resolve('dade-source'),head=execFileSync('git',['-C',source,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
 if(head!==pin.sourceCommit)throw Error('DADE source does not match reviewed revision.');
 execFileSync('git',['-C',source,'diff','--exit-code','HEAD','--','native/vice-provider'],{stdio:'inherit'});
 const lock=path.join(source,'native/vice-provider/Cargo.lock');
 const files=[filename,...(process.platform==='darwin'?['dade-mac-enclave']:[])];
 const binaries=Object.fromEntries(await Promise.all(files.map(async name=>[name,await hash(path.join(root,name))])));
 await fs.writeFile(path.join(root,'build-evidence.json'),JSON.stringify({...pin,platform:process.platform,arch:process.arch,lockSha256:await hash(lock),binaries},null,2)+'\n');
}
export async function verifyDadeEvidence(root){
 const evidence=JSON.parse(await fs.readFile(path.join(root,'build-evidence.json'),'utf8'));
 for(const [key,value] of Object.entries(pin))if(evidence[key]!==value)throw Error('DADE build provenance mismatch: '+key);
 if(evidence.platform!==process.platform||evidence.arch!==process.arch||!/^[a-f0-9]{64}$/.test(evidence.lockSha256))throw Error('DADE build target or lock mismatch.');
 for(const name of [filename,...(process.platform==='darwin'?['dade-mac-enclave']:[])])if(evidence.binaries?.[name]!==await hash(path.join(root,name)))throw Error('DADE staged binary mismatch: '+name);
}
