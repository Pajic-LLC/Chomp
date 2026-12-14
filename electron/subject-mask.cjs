'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {execFile}=require('node:child_process'),{promisify}=require('node:util');
const {pngSize}=require('./image-limits.mjs');
function registerSubjectMask(handle,{app}){
 const executable=()=>app.isPackaged?path.join(process.resourcesPath,'chomp-subject'):path.resolve(__dirname,'../build/chomp-subject');
 const supported=async()=>{if(process.platform!=='darwin'||Number(os.release().split('.')[0])<23)return false;try{await fs.access(executable());return true;}catch{return false;}};
 let busy=false;let modelPromise;const model=()=>modelPromise??=require('./subject-model.cjs').openSubjectModel(app.isPackaged?path.join(process.resourcesPath,'subject-model'):path.resolve(__dirname,'../build/subject-model')).catch(()=>null);
 handle('studio-subject-model-info',async()=>{const m=await model();return m?{width:m.spec.width,height:m.spec.height,resizeMode:m.spec.resizeMode||'stretch',provider:m.provider}:null;});
 handle('studio-subject-model-infer',async rgba=>{if(!(rgba instanceof Uint8Array)||rgba.length>2048*2048*4)throw Error('Invalid model input.');if(busy)throw Error('Subject detection is already running.');busy=true;try{const m=await model();if(!m)throw Error('No approved subject model is installed.');return await m.infer(rgba);}finally{busy=false;}});
 handle('studio-subject-supported',supported);
 handle('studio-subject-mask',async bytes=>{
  if(busy)throw Error('Subject detection is already running.');
  if(!await supported())throw Error('Automatic subject detection requires the macOS 14+ Vision engine.');
  if(!(bytes instanceof Uint8Array)||bytes.length>32*1024*1024)throw Error('Invalid subject image.');
  const size=pngSize(bytes);if(!size||size.width<1||size.height<1||size.width>2048||size.height>2048)throw Error('Subject image exceeds analysis bounds.');
  busy=true;let dir;try{dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-subject-'));const input=path.join(dir,'source.png'),output=path.join(dir,'mask.png');await fs.writeFile(input,bytes,{mode:0o600});await promisify(execFile)(executable(),[input,output],{timeout:60000,maxBuffer:64*1024});const stat=await fs.stat(output);if(stat.size>32*1024*1024)throw Error('Invalid subject mask.');return new Uint8Array(await fs.readFile(output));}finally{busy=false;if(dir)await fs.rm(dir,{recursive:true,force:true});}
 });
}
module.exports={registerSubjectMask};
