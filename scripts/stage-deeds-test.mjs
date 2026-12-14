import {writeDadeEvidence} from './dade-build-evidence.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {generateKeyPairSync} from 'node:crypto';
import {createRequire} from 'node:module';
const {issuerPin}=createRequire(import.meta.url)('../electron/deeds-activation.cjs');
if(process.env.CHOMP_STAGING_PACKAGE!=='1')throw Error('Staging-only packaging script.');
const root=path.resolve('build/deeds');await fs.mkdir(root,{recursive:true});
const {publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const config={staging:true,issuer:issuerPin(publicKey),root:Buffer.from(publicKey.export({type:'spki',format:'pem'}),'utf8').toString('hex'),endpoint:'https://activation.invalid/',id_client_id:'chomp-desktop-v1'};
await fs.writeFile(path.join(root,'config.json'),JSON.stringify(config,null,2));
const name=process.platform==='win32'?'dade-beta.exe':'dade-beta';
await fs.copyFile(path.resolve('dade-source/native/vice-provider/target/release',name),path.join(root,name));
if(process.platform!=='win32')await fs.chmod(path.join(root,name),0o755);

// Include the real product icon and the architecture-specific Apple CryptoKit bridge.
await fs.copyFile(path.resolve('assets/chompicon.png'),path.resolve('electron/chomp-activation-icon.png'));
if(process.platform==='darwin'){
  const {execFileSync}=await import('node:child_process');
  const output=path.join(root,'dade-mac-enclave');
  execFileSync('xcrun',['swiftc','-O','-o',output,path.resolve('dade-source/native/vice-provider/macos/dade-mac-enclave.swift')],{stdio:'inherit'});
  await fs.chmod(output,0o755);
  execFileSync('codesign',['--force','--sign','-',output],{stdio:'inherit'});
}

await writeDadeEvidence(root);
