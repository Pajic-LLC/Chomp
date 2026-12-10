const test=require('node:test'),assert=require('node:assert/strict');const {versionParts,compare,defaultChannel,selectRelease}=require('../electron/editor-releases.cjs');
test('dotted alpha revisions retain alpha channel and numeric ordering',()=>{const p=versionParts;assert.equal(p('v3.0.0-alpha.7.1').version,'3.0.0-alpha.7.1');assert.equal(defaultChannel('3.0.0-alpha.7.1'),'alpha');assert.ok(compare(p('3.0.0-alpha.7.1'),p('3.0.0-alpha.7'))>0);assert.ok(compare(p('3.0.0-alpha.8'),p('3.0.0-alpha.7.1'))>0);assert.ok(compare(p('3.0.0-alpha.7.10'),p('3.0.0-alpha.7.2'))>0);assert.equal(p('3.0.0-alpha.7.01'),null);const tag='v3.0.0-alpha.7.1',filename='Chomp-3.0.0-alpha.7.1-mac-arm64.zip',r={tag_name:tag,draft:false,prerelease:true,assets:[{name:filename,state:'uploaded',browser_download_url:'https://github.com/Pajic-LLC/Chomp/releases/download/'+tag+'/'+filename,digest:'sha256:'+'a'.repeat(64),size:2*1024*1024}]};const args={current:'3.0.0-alpha.7',channel:'alpha',platform:'darwin',arch:'arm64'};assert.equal(selectRelease([r],args).version,'3.0.0-alpha.7.1');assert.equal(selectRelease([r],{...args,channel:'stable'}),null);assert.equal(selectRelease([r],{...args,channel:'beta'}),null);});

test('dotted editor updates work on both macOS architectures and installed Windows',()=>{
 const {REPO}=require('../electron/editor-releases.cjs');
 function release(version,platform,arch,{draft=false,hash='a'.repeat(64)}={}){
   const tag='v'+version,suffix=platform==='darwin'?'mac-'+arch+'.zip':'win-x64-Setup.exe',name='Chomp-'+version+'-'+suffix;
   return {tag_name:tag,draft,prerelease:version.includes('-'),assets:[{name,state:'uploaded',browser_download_url:'https://github.com/'+REPO+'/releases/download/'+tag+'/'+name,digest:'sha256:'+hash,size:2*1024*1024}]};
 }
 for(const [platform,arch] of [['darwin','arm64'],['darwin','x64'],['win32','x64']]){
   const versions=['3.0.0-alpha.7','3.0.0-alpha.7.1','3.0.0-alpha.7.2','3.0.0-alpha.7.10'];
   const candidates=versions.map(v=>release(v,platform,arch));
   const args={current:'3.0.0-alpha.7.1',channel:'alpha',platform,arch,mode:'installed'};
   assert.equal(selectRelease(candidates,args).version,'3.0.0-alpha.7.10');
   assert.equal(selectRelease(candidates.slice(0,2),args),null);
   assert.equal(selectRelease([release('3.0.0-alpha.8.1',platform,arch,{draft:true}),...candidates],args).version,'3.0.0-alpha.7.10');
   assert.equal(selectRelease([release('3.0.0-alpha.8.1',platform,arch,{hash:'invalid'}),...candidates],args).version,'3.0.0-alpha.7.10');
   const mixed=[...candidates,release('3.0.0-beta.1.2',platform,arch),release('3.0.0-rc.1.2',platform,arch),release('3.0.0',platform,arch)];
   assert.equal(selectRelease(mixed,args).version,'3.0.0');
   assert.equal(selectRelease(mixed,{...args,channel:'stable'}).version,'3.0.0');
   assert.equal(selectRelease(mixed.slice(0,-1),{...args,channel:'beta'}).version,'3.0.0-rc.1.2');
   assert.equal(selectRelease(candidates,{...args,channel:'beta'}),null);
 }
});
test('malformed or unsafe version identifiers are not update candidates',()=>{
 for(const v of ['3.0.0-alpha.7.01','3.0.0-alpha.07.1','3.0.0-alpha.7.-1','3.0.0-alpha.7.','3.0.0-alpha.7.9007199254740992','3.0.0-alpha.7a','3.0.0-alpha.7.1/../../other'])assert.equal(versionParts(v),null,v);
});
