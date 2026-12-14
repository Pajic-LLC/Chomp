import {writeDadeEvidence} from './dade-build-evidence.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const {validateConfig}=createRequire(import.meta.url)('../electron/deeds-activation.cjs');
// Public verification materials are reviewed and pinned in Git; no signing or admin secret belongs here.
const raw=JSON.parse(await fs.readFile(new URL('../config/deeds-production.json',import.meta.url),'utf8'));
if(process.env.DEEDS_PRODUCTION_CONFIG){const override=validateConfig(JSON.parse(process.env.DEEDS_PRODUCTION_CONFIG));const pinned=validateConfig(raw);if(JSON.stringify(override)!==JSON.stringify(pinned))throw Error('Production override differs from reviewed public trust configuration.');}
if(!raw||raw.staging!==undefined)throw Error('Approved production trust configuration required.');
const config=validateConfig(raw);
if(config.idClientId!=='chomp-desktop-v1')throw Error('Production ID client configuration required.');
if(new URL(config.endpoint).hostname.endsWith('.invalid'))throw Error('Production issuer endpoint required.');
const health=await fetch(config.endpoint+'/health',{redirect:'error',signal:AbortSignal.timeout(10000)});
if(!health.ok||(await health.json()).status!=='available')throw Error('Issuer service not reachable.');
if(config.retailEndpoint){
  const response=await fetch(config.retailEndpoint+'/health',{redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Retail issuer service not reachable.');
  const retail=await response.json();
  if(retail.status!=='available'||retail.mode!=='live'||retail.asset!=='us.pajic.chomp'||retail.issuer!==config.issuer)throw Error('Retail issuer health or trust mismatch.');
}
// Liveness is not proof that issuance works; release approval separately requires real activation.
const root=path.resolve('build/deeds');
await fs.mkdir(root,{recursive:true});
await fs.writeFile(path.join(root,'config.json'),JSON.stringify({issuer:config.issuer,root:config.root,endpoint:config.endpoint,id_client_id:config.idClientId,...(config.retailEndpoint?{retail_endpoint:config.retailEndpoint}:{})},null,2));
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
