'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createDocumentImporter}=require('./document-import.cjs');
const {embedExportMetadata}=require('./editor-export-metadata.cjs');
// Editor file and clipboard operations are independent of the conversion queue.
function registerEditorHandlers(handle,{dialog,clipboard,ClipboardItem,nativeImage,getWindow,operations,isBusy}){
  const importer=createDocumentImporter();
  async function convertDocument(bytes,kind='pdf'){
    if(isBusy()||operations.writes||importer.busy)throw Error('Finish the current operation before pasting vector artwork.');
    operations.writes++;
    if(!['pdf','eps'].includes(kind)){operations.writes--;throw Error('Unsupported clipboard document.');}
    let dir;
    try{dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-clipboard-pdf-'));const file=path.join(dir,'clipboard.'+kind);await fs.writeFile(file,bytes,{flag:'wx'});const outputs=await importer.convert(file,{pageArtwork:kind==='pdf'});if(outputs.length!==1)throw Error('Clipboard document must contain one artwork page.');const output=outputs[0],stat=await fs.stat(output);if(stat.size>64*1024*1024)throw Error('Converted clipboard artwork exceeds limits.');const data=await fs.readFile(output);return /\.svg$/i.test(output)?{svg:data.toString('utf8')}:{png:new Uint8Array(data)};}finally{try{await importer.clear();}finally{if(dir)await fs.rm(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});operations.writes--;}}
  }
  require('./studio-clipboard.cjs').registerClipboard(handle,{clipboard,ClipboardItem,nativeImage,convertDocument});
  handle('studio-open-pxd',async()=>{
    if(process.platform!=='darwin')throw Error('PXD package preview import currently requires macOS. Export PSD from Pixelmator for layered import.');
    if(isBusy()||operations.writes)throw Error('Finish the active operation first.');
    const pick=await dialog.showOpenDialog(getWindow(),{title:'Open Pixelmator Pro document',properties:['openDirectory','treatPackageAsDirectory']});
    if(pick.canceled||!pick.filePaths.length)return null;const chosen=pick.filePaths[0];if(path.extname(chosen).toLowerCase()!=='.pxd')throw Error('Choose a .pxd package.');
    const root=await fs.realpath(chosen),{inspectPxd,packageFile}=require('./pxd-package.cjs');let inventory=null,inspectionError=null;try{inventory=await inspectPxd(root);}catch(e){inspectionError=e.message;}const actual=await packageFile(root,path.join('QuickLook','Thumbnail.tiff'),32*1024*1024);
    const dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-pxd-'));operations.writes++;try{const output=path.join(dir,'preview.png');await require('node:util').promisify(require('node:child_process').execFile)('/usr/bin/sips',['-s','format','png','-Z','4096',actual,'--out',output],{timeout:15000});const bytes=await fs.readFile(output);if(bytes.length>64*1024*1024)throw Error('Preview too large.');return {name:path.basename(chosen)+'.png',bytes:new Uint8Array(bytes),inventory,inspectionError};}finally{operations.writes--;await fs.rm(dir,{recursive:true,force:true});}
  });
  handle('studio-import-document',async ({bytes,kind}={})=>{if(isBusy()||operations.writes||importer.busy)throw Error('Finish the current operation first.');if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>128*1024*1024||!['ai','pdf','eps'].includes(kind))throw Error('Invalid artwork document.');let dir;operations.writes++;try{dir=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-artwork-import-'));const source=path.join(dir,'artwork.'+kind);await fs.writeFile(source,bytes,{flag:'wx'});const files=await importer.convert(source,{pageArtwork:true});if(!files.length||files.length>12)throw Error('Import supports up to 12 artwork pages at once.');const pages=[];let total=0;for(const file of files){const data=await fs.readFile(file);total+=data.length;if(total>128*1024*1024)throw Error('Artwork import output exceeds limit.');pages.push({format:/\.svg$/i.test(file)?'svg':'png',bytes:new Uint8Array(data)});}return pages;}finally{try{await importer.clear();}finally{if(dir)await fs.rm(dir,{recursive:true,force:true}).catch(()=>{});operations.writes--;}}});
  const recoveryRoot=()=>path.join(require('electron').app.getPath('userData'),'CXD Recovery');const {saveRecovery,removeRecovery}=require('./cxd-recovery.cjs');let recovering=false;
  handle('studio-autosave',async payload=>{if(recovering||operations.writes||isBusy())return false;recovering=true;try{return await saveRecovery(recoveryRoot(),payload);}finally{recovering=false;}});
  handle('studio-clear-autosave',async id=>{if(recovering)return false;await removeRecovery(recoveryRoot(),id);return true;});
  handle('studio-open-recovery',async()=>{if(recovering||operations.writes||isBusy())throw Error('Finish the active operation first.');await fs.mkdir(recoveryRoot(),{recursive:true,mode:0o700});const pick=await dialog.showOpenDialog(getWindow(),{title:'Open a recovery copy',defaultPath:recoveryRoot(),properties:['openFile'],filters:[{name:'Chomp Creative Document',extensions:['cxd']}]});if(pick.canceled||!pick.filePaths.length)return null;const file=pick.filePaths[0],stat=await safeStat(file);if(!stat||stat.size>128*1024*1024)throw Error('Recovery document exceeds limits.');const bytes=await fs.readFile(file);if(!same(stat,await safeStat(file)))throw Error('Recovery changed while reading.');return {name:path.basename(file),bytes:new Uint8Array(bytes)};});
  const projectPaths=new Map(),crypto=require('node:crypto');
  const identity=s=>({size:s.size,mtimeMs:s.mtimeMs,ino:s.ino,dev:s.dev});
  const same=(a,b)=>a&&b&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ino===b.ino&&a.dev===b.dev;
  async function safeStat(file){try{const s=await fs.lstat(file);if(!s.isFile()||s.isSymbolicLink())throw Error('Project destination is not a regular file.');return identity(s);}catch(e){if(e.code==='ENOENT')return null;throw e;}}
  function grant(file,stat){const token=crypto.randomUUID();projectPaths.set(token,{file,stat});while(projectPaths.size>128)projectPaths.delete(projectPaths.keys().next().value);return token;}
  handle('studio-open-project',async()=>{if(isBusy()||operations.writes)throw Error('Finish the current operation first.');const pick=await dialog.showOpenDialog(getWindow(),{title:'Open Chomp document',properties:['openFile'],filters:[{name:'Chomp documents',extensions:['cxd','chomp']}]});if(pick.canceled||!pick.filePaths.length)return null;const file=pick.filePaths[0],stat=await safeStat(file);if(!stat||stat.size>128*1024*1024)throw Error('Project exceeds size limit.');const bytes=await fs.readFile(file);if(!same(stat,await safeStat(file)))throw Error('Project changed while opening.');return {name:path.basename(file),bytes:new Uint8Array(bytes),token:path.extname(file).toLowerCase()==='.cxd'?grant(file,stat):null};});
  handle('studio-save-project',async payload=>{
    if(isBusy()||operations.writes)throw Error('Finish the current operation first.');
    const bytes=payload instanceof Uint8Array?payload:payload?.bytes;
    if(!(bytes instanceof Uint8Array)||bytes.length>128*1024*1024||bytes.length<20)throw Error('Invalid project.');
    const {unpackCxd}=await import('./cxd-envelope.mjs');unpackCxd(bytes);
    operations.writes++;
    let temp;
    try{let file,expected,token=payload?.token;
      if(token){const prior=projectPaths.get(token);if(!prior)throw Error('Project save permission expired. Use Save As.');file=prior.file;expected=prior.stat;if(!same(expected,await safeStat(file)))throw Error('Project changed externally. Use Save As or reopen it.');}
      else{const name=String(payload?.name||'Artwork').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').replace(/\.[a-z0-9]{2,5}$/i,'').slice(0,100)||'Artwork';const target=await dialog.showSaveDialog(getWindow(),{title:'Save Chomp Creative Document',defaultPath:name+'.cxd',filters:[{name:'Chomp Creative Document',extensions:['cxd']}]});if(target.canceled||!target.filePath)return false;file=target.filePath;if(path.extname(file).toLowerCase()!=='.cxd')throw Error('Choose a .cxd filename.');expected=await safeStat(file);if(expected){const confirm=await dialog.showMessageBox(getWindow(),{type:'warning',buttons:['Cancel','Replace'],defaultId:0,cancelId:0,message:'Replace this existing CXD document?'});if(confirm.response!==1)return false;}}
      temp=path.join(path.dirname(file),'.chomp-'+crypto.randomUUID()+'.tmp');const handle=await fs.open(temp,'wx',0o600);try{await handle.writeFile(bytes);await handle.sync();}finally{await handle.close();}
      const check=await fs.readFile(temp);unpackCxd(check);if(!Buffer.from(bytes).equals(check))throw Error('Saved bytes did not pass verification. Original retained.');
      const current=await safeStat(file);if(expected?!same(expected,current):!!current)throw Error('Destination changed during save.');if(expected){
        // A recovery copy is stored outside the artwork directory before replacement.
        const recovery=path.join(require('electron').app.getPath('userData'),'CXD Recovery');await fs.mkdir(recovery,{recursive:true,mode:0o700});const key=crypto.createHash('sha256').update(path.resolve(file)).digest('hex'),backup=path.join(recovery,key+'.cxd'),scratch=backup+'.'+crypto.randomUUID()+'.tmp';
        try{await fs.copyFile(file,scratch,require('node:fs').constants.COPYFILE_EXCL);const fd=await fs.open(scratch,'r+');try{await fd.sync();}finally{await fd.close();}await fs.rename(scratch,backup);}finally{await fs.unlink(scratch).catch(()=>{});}
        if(!same(expected,await safeStat(file)))throw Error('Destination changed while creating recovery copy.');await fs.rename(temp,file);temp=null;
      }else{await fs.link(temp,file);await fs.unlink(temp);temp=null;}
      if(process.platform!=='win32'){try{const dir=await fs.open(path.dirname(file),'r');try{await dir.sync();}finally{await dir.close();}}catch{ /* some filesystems do not support directory fsync */ }}
      const stat=await safeStat(file);if(token)projectPaths.set(token,{file,stat});else token=grant(file,stat);return {token,name:path.basename(file)};
    }finally{if(temp)await fs.unlink(temp).catch(()=>{});operations.writes--;}
  });
  handle('studio-save',async ({format,bytes,metadata}={})=>{
    if(isBusy()||operations.writes)throw Error('Finish the current operation first.');
    if(!(bytes instanceof Uint8Array)||bytes.length<8||bytes.length>128*1024*1024)throw Error('Invalid artwork export.');
    const b=Buffer.from(bytes),formats={png:['PNG image','png'],jpg:['JPEG image','jpg'],webp:['WebP image','webp'],ico:['Windows icon','ico'],svg:['SVG artwork','svg']};
    if(!Object.hasOwn(formats,format))throw Error('Unsupported export format.');
    const valid=format==='png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):format==='jpg'?b[0]===255&&b[1]===216:format==='webp'?b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP':format==='ico'?b[0]===0&&b[1]===0&&b[2]===1&&b[3]===0&&b.readUInt16LE(4)>0: b.toString('utf8',0,64).startsWith('<svg ');
    if(!valid)throw Error('Artwork does not match the selected format.');
    operations.writes++;
    try{const [name,ext]=formats[format],target=await dialog.showSaveDialog(getWindow(),{title:'Export artwork',defaultPath:'Artwork.'+ext,filters:[{name,extensions:[ext]}]});
    if(target.canceled||!target.filePath)return false;
    if(path.extname(target.filePath).toLowerCase()!=='.'+ext)throw Error('Choose a '+ext.toUpperCase()+' filename.');
    const output=metadata&&Object.keys(metadata).length?embedExportMetadata(b,format,metadata):b;await fs.writeFile(target.filePath,output,{flag:'wx'});return true;}finally{operations.writes--;}
  });

}
module.exports={registerEditorHandlers};
