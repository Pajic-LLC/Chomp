'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {Worker}=require('node:worker_threads');
const {MAX_PROJECT_BYTES,MAX_EXPORT_BYTES}=require('./image-limits.mjs');
function readDocument(bytes,kind){if(kind==='eps')throw Error('Legacy EPS/PostScript is available in Chomp Convert. Export SVG there, then open it here.');if(!(bytes instanceof Uint8Array)||bytes.length>64*1024*1024)throw Error('Document exceeds import limits.');return new Promise((resolve,reject)=>{const worker=new Worker(path.join(__dirname,'chomp-pdf-worker.cjs'),{workerData:bytes,resourceLimits:{maxOldGenerationSizeMb:192}});let done=false;const finish=(error,pages)=>{if(done)return;done=true;clearTimeout(timer);worker.terminate().catch(()=>{});error?reject(error):resolve(pages);};const timer=setTimeout(()=>finish(Error('Document import timed out.')),20000);worker.once('message',m=>finish(m.error?Error(m.error):null,m.pages));worker.once('error',e=>finish(e));worker.once('exit',()=>finish(Error('Document worker exited unexpectedly.')));});}
const {embedExportMetadata}=require('./editor-export-metadata.cjs');
// Editor file and clipboard operations are independent of the conversion queue.
function registerEditorHandlers(handle,{dialog,clipboard,ClipboardItem,nativeImage,getWindow,operations,isBusy}){
  async function convertDocument(bytes,kind='pdf'){if(isBusy()||operations.writes)throw Error('Finish the current operation before pasting artwork.');operations.writes++;try{const pages=await readDocument(new Uint8Array(bytes),kind);if(pages.length!==1)throw Error('Clipboard document must contain one artwork page.');return {svg:pages[0]};}finally{operations.writes--;}}
  require('./subject-mask.cjs').registerSubjectMask(handle,{app:require('electron').app});
  require('./relight-model.cjs').registerRelight(handle,{app:require('electron').app});
  require('./studio-clipboard.cjs').registerClipboard(handle,{clipboard,ClipboardItem,nativeImage,convertDocument});
  async function openPxdPreview(chosen){
    if(process.platform!=='darwin')throw Error('PXD package preview import currently requires macOS. Export PSD from Pixelmator for layered import.');
    if(isBusy()||operations.writes)throw Error('Finish the active operation first.');
    if(path.extname(chosen).toLowerCase()!=='.pxd')throw Error('Choose a .pxd package.');
    const root=await fs.realpath(chosen),{inspectPxd,packageFile}=require('./pxd-package.cjs');let inventory=null,inspectionError=null;try{inventory=await inspectPxd(root);}catch(e){inspectionError=e.message;}const actual=await packageFile(root,path.join('QuickLook','Thumbnail.tiff'),32*1024*1024);
    const dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-pxd-'));operations.writes++;try{const output=path.join(dir,'preview.png');await require('node:util').promisify(require('node:child_process').execFile)('/usr/bin/sips',['-s','format','png','-Z','4096',actual,'--out',output],{timeout:15000});const bytes=await fs.readFile(output);if(bytes.length>64*1024*1024)throw Error('Preview too large.');return {kind:'pxd-preview',name:path.basename(chosen)+'.png',bytes:new Uint8Array(bytes),inventory,inspectionError};}finally{operations.writes--;await fs.rm(dir,{recursive:true,force:true});}
  }
  handle('studio-open-pxd',async()=>{if(process.platform!=='darwin')throw Error('PXD preview import requires macOS.');const pick=await dialog.showOpenDialog(getWindow(),{title:'Open Pixelmator Pro document',properties:['openFile'],filters:[{name:'Pixelmator documents',extensions:['pxd']}]});if(pick.canceled||!pick.filePaths.length)return null;return openPxdPreview(pick.filePaths[0]);});
  handle('studio-import-document',async ({bytes,kind}={})=>{if(isBusy()||operations.writes)throw Error('Finish the current operation first.');if(!(bytes instanceof Uint8Array)||!['pdf','ai','eps'].includes(kind))throw Error('Invalid artwork document.');operations.writes++;try{return (await readDocument(bytes,kind)).map(svg=>({format:'svg',bytes:new Uint8Array(Buffer.from(svg))}));}finally{operations.writes--;}});
  const recoveryRoot=()=>path.join(require('electron').app.getPath('userData'),'CXD Recovery');const {saveRecovery,removeRecovery,listRecovery,openRecovery}=require('./cxd-recovery.cjs');let recoveryQueue=Promise.resolve(),discardingRecovery=false;const sessionRecoveries=new Set();const enqueueRecovery=fn=>{const result=recoveryQueue.then(fn);recoveryQueue=result.catch(()=>{});return result;};
  handle('studio-autosave',payload=>enqueueRecovery(async()=>{if(discardingRecovery||operations.writes||isBusy())return false;const saved=await saveRecovery(recoveryRoot(),payload);if(saved)sessionRecoveries.add(payload.id);return saved;}));
  handle('studio-clear-autosave',id=>enqueueRecovery(async()=>{await removeRecovery(recoveryRoot(),id);sessionRecoveries.delete(id);return true;}));
  handle('studio-list-recovery',()=>enqueueRecovery(()=>listRecovery(recoveryRoot())));
  handle('studio-read-recovery',(id,previousOnly=false)=>enqueueRecovery(async()=>{const recovered=await openRecovery(recoveryRoot(),id,previousOnly===true);sessionRecoveries.add(id);return recovered;}));
  handle('studio-open-recovery',async()=>{if(operations.writes||isBusy())throw Error('Finish the active operation first.');await recoveryQueue;await fs.mkdir(recoveryRoot(),{recursive:true,mode:0o700});const pick=await dialog.showOpenDialog(getWindow(),{title:'Open a recovery copy',defaultPath:recoveryRoot(),properties:['openFile'],filters:[{name:'Chomp Creative Document',extensions:['cxd']}]});if(pick.canceled||!pick.filePaths.length)return null;const file=pick.filePaths[0],stat=await safeStat(file);if(!stat||stat.size>MAX_PROJECT_BYTES)throw Error('Recovery document exceeds limits.');const bytes=await fs.readFile(file);if(!same(stat,await safeStat(file)))throw Error('Recovery changed while reading.');return {name:path.basename(file),bytes:new Uint8Array(bytes)};});
  const projectPaths=new Map(),crypto=require('node:crypto');
  const identity=s=>({size:s.size,mtimeMs:s.mtimeMs,ino:s.ino,dev:s.dev});
  const same=(a,b)=>a&&b&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ino===b.ino&&a.dev===b.dev;
  async function safeStat(file){try{const s=await fs.lstat(file);if(!s.isFile()||s.isSymbolicLink())throw Error('Project destination is not a regular file.');return identity(s);}catch(e){if(e.code==='ENOENT')return null;throw e;}}
  function grant(file,stat){const token=crypto.randomUUID();projectPaths.set(token,{file,stat});while(projectPaths.size>128)projectPaths.delete(projectPaths.keys().next().value);return token;}
  handle('studio-open-project',async()=>{if(isBusy()||operations.writes)throw Error('Finish the current operation first.');const pick=await dialog.showOpenDialog(getWindow(),{title:'Open project',properties:process.platform==='darwin'?['openFile','openDirectory']:['openFile'],filters:[{name:'Supported project documents',extensions:process.platform==='darwin'?['cxd','chomp','pxd']:['cxd','chomp']}]});if(pick.canceled||!pick.filePaths.length)return null;const file=pick.filePaths[0];if(process.platform==='darwin'&&path.extname(file).toLowerCase()==='.pxd')return openPxdPreview(file);const stat=await safeStat(file);if(!stat||stat.size>MAX_PROJECT_BYTES)throw Error('Project exceeds size limit.');const bytes=await fs.readFile(file);if(!same(stat,await safeStat(file)))throw Error('Project changed while opening.');return {name:path.basename(file),bytes:new Uint8Array(bytes),token:path.extname(file).toLowerCase()==='.cxd'?grant(file,stat):null};});
  handle('studio-save-project',async payload=>{
    if(isBusy()||operations.writes)throw Error('Finish the current operation first.');
    const bytes=payload instanceof Uint8Array?payload:payload?.bytes;
    if(!(bytes instanceof Uint8Array)||bytes.length>MAX_PROJECT_BYTES||bytes.length<20)throw Error('Invalid project.');
    const {readCxdStructure}=await import('./cxd-structure.mjs');readCxdStructure(bytes);
    operations.writes++;
    let temp;
    try{let file,expected,token=payload?.token;
      if(token){const prior=projectPaths.get(token);if(!prior)throw Error('Project save permission expired. Use Save As.');file=prior.file;expected=prior.stat;if(!same(expected,await safeStat(file)))throw Error('Project changed externally. Use Save As or reopen it.');}
      else{const name=String(payload?.name||'Artwork').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').replace(/\.[a-z0-9]{2,5}$/i,'').slice(0,100)||'Artwork';const target=await dialog.showSaveDialog(getWindow(),{title:'Save Chomp Creative Document',defaultPath:name+'.cxd',filters:[{name:'Chomp Creative Document',extensions:['cxd']}]});if(target.canceled||!target.filePath)return false;file=target.filePath;if(path.extname(file).toLowerCase()!=='.cxd')throw Error('Choose a .cxd filename.');expected=await safeStat(file);if(expected){const confirm=await dialog.showMessageBox(getWindow(),{type:'warning',buttons:['Cancel','Replace'],defaultId:0,cancelId:0,message:'Replace this existing CXD document?'});if(confirm.response!==1)return false;}}
      temp=path.join(path.dirname(file),'.chomp-'+crypto.randomUUID()+'.tmp');const handle=await fs.open(temp,'wx',0o600);try{await handle.writeFile(bytes);await handle.sync();}finally{await handle.close();}
      const check=await fs.readFile(temp);readCxdStructure(check);if(!Buffer.from(bytes).equals(check))throw Error('Saved bytes did not pass verification. Original retained.');
      const current=await safeStat(file);if(expected?!same(expected,current):!!current)throw Error('Destination changed during save.');if(expected){
        // A recovery copy is stored outside the artwork directory before replacement.
        const recovery=path.join(require('electron').app.getPath('userData'),'CXD Save Backups');await fs.mkdir(recovery,{recursive:true,mode:0o700});const key=crypto.createHash('sha256').update(path.resolve(file)).digest('hex'),backup=path.join(recovery,key+'.cxd'),scratch=backup+'.'+crypto.randomUUID()+'.tmp';
        try{await fs.copyFile(file,scratch,require('node:fs').constants.COPYFILE_EXCL);const fd=await fs.open(scratch,'r+');try{await fd.sync();}finally{await fd.close();}await fs.rename(scratch,backup);}finally{await fs.unlink(scratch).catch(()=>{});}
        if(!same(expected,await safeStat(file)))throw Error('Destination changed while creating recovery copy.');await fs.rename(temp,file);temp=null;
      }else{await fs.link(temp,file);await fs.unlink(temp);temp=null;}
      if(process.platform!=='win32'){try{const dir=await fs.open(path.dirname(file),'r');try{await dir.sync();}finally{await dir.close();}}catch{ /* some filesystems do not support directory fsync */ }}
      const stat=await safeStat(file);if(token)projectPaths.set(token,{file,stat});else token=grant(file,stat);return {token,name:path.basename(file)};
    }finally{if(temp)await fs.unlink(temp).catch(()=>{});operations.writes--;}
  });
  handle('studio-save',async ({format,bytes,metadata}={})=>{
    if(isBusy()||operations.writes)throw Error('Finish the current operation first.');
    if(!(bytes instanceof Uint8Array)||bytes.length<8||bytes.length>MAX_EXPORT_BYTES)throw Error('Invalid artwork export.');
    const b=Buffer.from(bytes),{exportFormats,validExport}=await import('./export-formats.mjs');
    if(!validExport(format,b))throw Error('Artwork does not match a supported export format.');
    const entry=exportFormats[format];if(metadata&&Object.keys(metadata).length&&!entry.metadata)throw Error('Metadata embedding is not supported for this format.');
    operations.writes++;
    try{const {label:name,ext}=entry,target=await dialog.showSaveDialog(getWindow(),{title:'Export artwork',defaultPath:'Artwork.'+ext,filters:[{name,extensions:[ext]}]});
    if(target.canceled||!target.filePath)return false;
    if(path.extname(target.filePath).toLowerCase()!=='.'+ext)throw Error('Choose a '+ext.toUpperCase()+' filename.');
    const output=metadata&&Object.keys(metadata).length?embedExportMetadata(b,format,metadata):b;await fs.writeFile(target.filePath,output,{flag:'wx'});return true;}finally{operations.writes--;}
  });

  return {discardSessionRecovery(){discardingRecovery=true;return enqueueRecovery(async()=>{for(const id of sessionRecoveries){await removeRecovery(recoveryRoot(),id);sessionRecoveries.delete(id);}}).catch(e=>{discardingRecovery=false;throw e;});},resetSession(){discardingRecovery=false;sessionRecoveries.clear();}};
}
module.exports={registerEditorHandlers};
