import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';
const pkg=JSON.parse(await fs.readFile('package.json','utf8'));
assert.equal(pkg.license,'UNLICENSED');
for(const resource of [...pkg.build.extraResources,...(pkg.build.mac.extraResources||[])])assert.doesNotMatch(JSON.stringify(resource),/document-runtime|mupdf|ghostscript|ffmpeg/i);
for(const key of ['pack','dist:win','dist:mac'])assert.doesNotMatch(pkg.scripts[key],/prepare-document-runtime|prepare-ffmpeg/);
for(const key of Object.keys(pkg.dependencies))assert.doesNotMatch(key,/mupdf|ghostscript|ffmpeg/i);
async function scan(dir){for(const entry of await fs.readdir(dir,{withFileTypes:true})){assert.doesNotMatch(entry.name,/^(?:document-runtime|mupdf|wghostscript|ghostscript|ffmpeg)(?:[.-]|$)/i,'Unexpected prohibited runtime file '+path.join(dir,entry.name));if(entry.isDirectory()&&!entry.isSymbolicLink())await scan(path.join(dir,entry.name));}}
await scan('release');console.log('Editor package resource boundary passed; not a complete dependency/license audit.');
