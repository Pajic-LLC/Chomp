import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const {validateSandboxConfig}=createRequire(import.meta.url)('../electron/deeds-purchase-sandbox.cjs');
// Public verification materials are reviewed and pinned in Git; no signing or admin secret belongs here.
const raw=JSON.parse(await fs.readFile(new URL('../config/deeds-purchase-sandbox.json',import.meta.url),'utf8'));
const config=validateSandboxConfig(raw);
const health=await fetch(config.endpoint+'/health',{redirect:'manual',signal:AbortSignal.timeout(15000)});
if(!health.ok)throw Error('Sandbox issuer service unavailable.');
const info=await health.json();
if(info.status!=='available'||info.mode!=='test'||info.asset!==raw.asset||info.issuer!==config.issuer)throw Error('Sandbox health trust mismatch.');
// Liveness is not proof that issuance works; release approval separately requires real activation.
const root=path.resolve('build/deeds');
await fs.mkdir(root,{recursive:true});
await fs.writeFile(path.join(root,'config.json'),JSON.stringify(raw,null,2));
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
