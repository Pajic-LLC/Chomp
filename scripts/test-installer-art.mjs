import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {bmp24,generateInstallerArt} from './installer-art.mjs';
const sample=bmp24(Buffer.from([255,0,0,0,255,0,0,0,255,255,255,255]),2,2);
assert.equal(sample.toString('ascii',0,2),'BM');
assert.equal(sample.readUInt32LE(2),70);
assert.equal(sample.readUInt16LE(28),24);
assert.deepEqual([...sample.subarray(54,62)],[255,0,0,255,255,255,0,0]);
await generateInstallerArt();
for(const [name,w,h] of [['installerHeader',150,57],['installerSidebar',164,314]]){
 const data=await fs.readFile('build/'+name+'.bmp');
 assert.equal(data.toString('ascii',0,2),'BM');
 assert.equal(data.readInt32LE(18),w);assert.equal(data.readInt32LE(22),h);
 assert.equal(data.readUInt16LE(28),24);
 assert.equal(data.length,54+((w*3+3)&~3)*h);
 assert.equal(data.readUInt32LE(2),data.length);
}
const pkg=JSON.parse(await fs.readFile('package.json','utf8'));
assert.equal(pkg.build.appId,'us.pajic.chomp');
assert.equal(pkg.build.nsis.include,'installer/pajic-setup.nsh');
assert.equal(pkg.build.nsis.oneClick,false);
assert.equal(pkg.build.nsis.deleteAppDataOnUninstall,false);
assert.equal(pkg.build.nsis.runAfterFinish,false);
assert.match(pkg.scripts['dist:win'],/installer-art\.mjs.*electron-builder/);
const nsh=await fs.readFile(pkg.build.nsis.include,'utf8');
for(const name of ['customWelcomePage','customFinishPage','customUnWelcomePage'])assert.ok(nsh.includes('!macro '+name));
console.log('Pajic Windows installer assets, bitmap encoding and integration checks passed.');

const setup=await fs.readFile('installer/PajicSetup.cs','utf8');assert.match(setup,/new Hyperlink\(new Run\("About"\)\)/);assert.doesNotMatch(setup,/Pill\("About"/);
