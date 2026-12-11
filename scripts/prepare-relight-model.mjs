// Stage the reviewed model and native runtime at packaging time. The app
// never downloads executable code or uploads artwork at runtime.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{HASH,openDepth,SIZE}=require('../electron/relight-model.cjs');
const root=path.resolve('build/relight-model'),file=path.join(root,'model.onnx');
const url='https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model.onnx';
await fs.mkdir(root,{recursive:true});
async function valid(){try{return createHash('sha256').update(await fs.readFile(file)).digest('hex')===HASH;}catch{return false;}}
if(!await valid()){const response=await fetch(url,{signal:AbortSignal.timeout(180000)});if(!response.ok)throw Error('Depth model download failed: '+response.status);const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>120e6||createHash('sha256').update(bytes).digest('hex')!==HASH)throw Error('Depth model download failed integrity verification');await fs.writeFile(file,bytes);}
const pkg={name:'chomp-relight-runtime',version:'1.0.0',private:true,dependencies:{'onnxruntime-node':'1.22.0'}};
await fs.writeFile(path.join(root,'package.json'),JSON.stringify(pkg,null,2));
const npm=process.env.npm_execpath;
const args=['install','--prefix',root,'--omit=dev','--ignore-scripts','--no-audit','--no-fund'];
const result=process.platform==='win32'?spawnSync('npm.cmd',args,{stdio:'inherit',shell:true}):spawnSync('npm',args,{stdio:'inherit'});
if(result.error||result.status!==0)throw result.error||Error('ONNX Runtime staging failed.');
await fs.copyFile('licenses/legacy-chomp-apache-2.0.txt',path.join(root,'Apache-2.0.txt'));
await fs.writeFile(path.join(root,'NOTICE.txt'),'Depth Anything V2 Small — Apache-2.0. Authors: Lihe Yang et al. https://github.com/DepthAnything/Depth-Anything-V2\nONNX conversion: https://huggingface.co/onnx-community/depth-anything-v2-small\nONNX Runtime: Microsoft, MIT; bundled notices retained.\n');
if(process.argv.includes('--verify')){const model=await openDepth(root);const rgba=new Uint8Array(SIZE*SIZE*4);for(let i=0;i<rgba.length;i+=4){const x=(i/4)%SIZE,y=Math.floor(i/4/SIZE);rgba.set([x%256,y%256,120,255],i);}const out=await model.infer(rgba);if(out.length!==SIZE*SIZE||!out.every(Number.isFinite))throw Error('Depth inference smoke test failed.');console.log('Neural depth inference passed',model.provider);}
console.log('Verified Chomp relight model staged.');
