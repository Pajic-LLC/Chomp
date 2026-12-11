import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {validateSandboxConfig}=require('../electron/deeds-purchase-sandbox.cjs');
const root=path.resolve('build/deeds');
const raw=JSON.parse(await fs.readFile(path.join(root,'config.json'),'utf8'));
const config=validateSandboxConfig(raw);
if(process.env.CHOMP_PURCHASE_SANDBOX_PACKAGE!=='1')throw Error('Sandbox package must be explicitly enabled.');
if(!config.idClientId)throw Error('ID public client must be configured.');
if(raw.staging===true&&process.env.CHOMP_STAGING_PACKAGE!=='1')throw Error('Staging trust configuration cannot enter a production package.');
if(new URL(config.endpoint).hostname.endsWith('.invalid')&&raw.staging!==true)throw Error('Invalid production issuer endpoint.');
const filename=path.join(root,process.platform==='win32'?'dade-beta.exe':'dade-beta');
const info=await fs.stat(filename);
if(!info.isFile()||info.size<4096)throw Error('Native Deeds beta helper is missing.');
if(process.platform==='darwin'){const info=await fs.stat(path.join(root,'dade-mac-enclave'));if(!info.isFile()||info.size<4096)throw Error('Native CryptoKit bridge is missing.');}
await fs.access(path.resolve('electron/chomp-activation-icon.png'));
console.log('Deeds resources present. Production trust and code signing are separate release gates.');
