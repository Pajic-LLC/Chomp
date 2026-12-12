'use strict';
const REPO='Pajic-LLC/Chomp',LIST_URL='https://api.github.com/repos/'+REPO+'/releases?per_page=100';
const CHANNELS=Object.freeze(['stable','rc','public-beta','beta','alpha']);
const rank=Object.freeze({alpha:0,beta:1,'public-beta':2,rc:3,stable:4});
// Versioned release contract. Keep the exact published spelling for filenames,
// while normalizing known stage aliases for ordering. Build metadata is never
// an ordering signal; publish a new patch or prerelease number for an update.
function versionParts(value){
 if(typeof value!=='string'||value.length>160)return null;
 const m=/^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|public-beta|public\.beta|publicbeta|rc)\.((?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/.exec(value);
 if(!m)return null;
 const core=m.slice(1,4).map(Number),sequence=m[5]?m[5].split('.').map(Number):[];
 if(core[0]<3||sequence.length>16||![...core,...sequence].every(Number.isSafeInteger))return null;
 const stage=['public.beta','publicbeta'].includes(m[4])?'public-beta':m[4]||'stable';
 return {n:core,sequence,stage,version:value.replace(/^v/,'')};
}
function compare(a,b){
 for(let i=0;i<3;i++)if(a.n[i]!==b.n[i])return Math.sign(a.n[i]-b.n[i]);
 if(a.stage!==b.stage)return Math.sign(rank[a.stage]-rank[b.stage]);
 for(let i=0;i<Math.max(a.sequence.length,b.sequence.length);i++){
  if(i>=a.sequence.length)return -1;
  if(i>=b.sequence.length)return 1;
  if(a.sequence[i]!==b.sequence[i])return Math.sign(a.sequence[i]-b.sequence[i]);
 }return 0;
}
function defaultChannel(version){return versionParts(version)?.stage||'stable';}
function channelAllows(channel,stage){return CHANNELS.includes(channel)&&Object.hasOwn(rank,stage)&&rank[stage]>=rank[channel];}
function assetName(version,{platform,arch,mode=platform==='darwin'?'mac':undefined}){
 if(!versionParts(version)||!['x64','arm64'].includes(arch))return null;
 if(platform==='darwin'&&['mac','mac-move'].includes(mode))return 'Chomp-'+version+'-mac-'+arch+'.zip';
 if(platform==='win32'&&arch==='x64'){const suffix={windows:'Setup.exe',portable:'Portable.exe',zip:'x64.zip'}[mode];return suffix?'Chomp-'+version+'-'+(mode==='zip'?'win-':'win-x64-')+suffix:null;}
 return null;
}
function verifiedAsset(release,filename){
 if(!Array.isArray(release?.assets))return null;
 const matches=release.assets.filter(a=>a?.name===filename);if(matches.length!==1)return null;
 const a=matches[0],hash=/^sha256:([a-f0-9]{64})$/i.exec(a.digest||'');
 const expected='https://github.com/'+REPO+'/releases/download/'+release.tag_name+'/'+filename;
 const encoded='https://github.com/'+REPO+'/releases/download/'+encodeURIComponent(release.tag_name)+'/'+encodeURIComponent(filename);
 if(a.state!=='uploaded'||![expected,encoded].includes(a.browser_download_url)||!hash||!Number.isSafeInteger(a.size)||a.size<1024*1024||a.size>512*1024*1024)return null;
 return {filename,url:a.browser_download_url,sha256:hash[1].toLowerCase(),size:a.size};
}
function selectRelease(releases,{current,channel,platform,arch,mode}){
 const local=versionParts(current);if(!local||!CHANNELS.includes(channel)||!Array.isArray(releases))return null;
 const candidates=[];
 for(const r of releases){
  const v=versionParts(r?.tag_name);if(!v||r.tag_name!=='v'+v.version||r.draft!==false||r.prerelease!==(v.stage!=='stable')||compare(v,local)<=0||!channelAllows(channel,v.stage))continue;
  const filename=assetName(v.version,{platform,arch,mode});if(!filename)continue;
  const asset=verifiedAsset(r,filename);if(asset){
   const name=filename+'.manifest.json',matches=r.assets.filter(x=>x?.name===name);
   const expected='https://github.com/'+REPO+'/releases/download/'+r.tag_name+'/'+name;
   const encoded='https://github.com/'+REPO+'/releases/download/'+encodeURIComponent(r.tag_name)+'/'+encodeURIComponent(name);
   const manifest=matches.length===1&&matches[0].state==='uploaded'&&Number.isSafeInteger(matches[0].size)&&matches[0].size>0&&matches[0].size<=8192&&[expected,encoded].includes(matches[0].browser_download_url)?matches[0].browser_download_url:null;
   candidates.push({version:v.version,stage:v.stage,...asset,arch,parts:v,...(manifest?{manifestUrl:manifest}:{})});
  }
 }
 candidates.sort((a,b)=>compare(b.parts,a.parts)||a.version.localeCompare(b.version));
 const best=candidates[0];if(!best)return null;
 // Equal-precedence aliases/rebuilds must not silently select ambiguous binaries.
 if(candidates.some(c=>compare(c.parts,best.parts)===0&&(c.version!==best.version||c.sha256!==best.sha256)))return null;
 const {parts,...asset}=best;return asset;
}
function resolveChannel(version,saved){return saved?.editorUpdaterVersion>=1&&CHANNELS.includes(saved.updateChannel)?saved.updateChannel:defaultChannel(version);}
module.exports={REPO,LIST_URL,CHANNELS,versionParts,compare,defaultChannel,channelAllows,assetName,verifiedAsset,selectRelease,resolveChannel};
