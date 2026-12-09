import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';
const pkg=JSON.parse(await fs.readFile('package.json','utf8'));
assert.equal(pkg.license,'UNLICENSED');
for(const resource of [...pkg.build.extraResources,...(pkg.build.mac.extraResources||[])])assert.doesNotMatch(JSON.stringify(resource),/document-runtime|mupdf|ghostscript|ffmpeg/i);
for(const key of ['pack','dist:win','dist:mac'])assert.doesNotMatch(pkg.scripts[key],/prepare-document-runtime|prepare-ffmpeg/);
for(const key of Object.keys(pkg.dependencies))assert.doesNotMatch(key,/mupdf|ghostscript|ffmpeg/i);
const prohibited=/^(?:document-runtime|mupdf|wghostscript|ghostscript|ffmpeg)(?:[.-]|$)/i;
// Electron ships its own Chromium media support DLL beside the executable.
// Never exempt a bundled ffmpeg executable, resource directory or app dependency.
function prohibitedEntry(relative,isFile){
  const parts=relative.split('/');
  if(isFile && parts.length===2 && /^win(?:-(?:arm64|ia32|x64))?-unpacked$/.test(parts[0]) && parts[1]==='ffmpeg.dll')return false;
  return prohibited.test(parts.at(-1));
}
for(const [relative,isFile,expected] of [
 ['win-unpacked/ffmpeg.dll',true,false],
 ['win-arm64-unpacked/ffmpeg.dll',true,false],
 ['win-unpacked/ffmpeg.dll',false,true],
 ['win-unpacked/resources/ffmpeg.dll',true,true],
 ['win-unpacked/resources/ffmpeg.exe',true,true],
 ['win-unpacked/resources/ffmpeg',false,true],
 ['win-unpacked/resources/document-runtime',false,true],
 ['mac/Chomp.app/Contents/Resources/ghostscript',false,true],
 ['win-unpacked/Chomp.exe',true,false]
])assert.equal(prohibitedEntry(relative,isFile),expected,relative);
async function scan(dir){
  for(const entry of await fs.readdir(dir,{withFileTypes:true})){
    const file=path.join(dir,entry.name);
    const relative=path.relative('release',file).split(path.sep).join('/');
    assert.equal(prohibitedEntry(relative,entry.isFile()),false,'Unexpected prohibited runtime file '+file);
    if(entry.isDirectory()&&!entry.isSymbolicLink())await scan(file);
  }
}
await scan('release');console.log('Editor package resource boundary passed; not a complete dependency/license audit.');
