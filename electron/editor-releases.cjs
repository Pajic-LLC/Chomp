'use strict';
const REPO='Pajic-LLC/Chomp',LIST_URL='https://api.github.com/repos/'+REPO+'/releases?per_page=100';
const CHANNELS=['stable','beta','alpha'],rank={alpha:0,beta:1,rc:2,stable:3};
function versionParts(value){const m=/^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|rc)\.([1-9]\d*)(?:\.([1-9]\d*))?)?$/.exec(String(value));if(!m)return null;const n=[Number(m[1]),Number(m[2]),Number(m[3]),Number(m[5]||0),Number(m[6]||0)];if(!n.every(Number.isSafeInteger)||n[0]<3)return null;return {n,stage:m[4]||'stable',version:m.slice(1,4).join('.')+(m[4]?'-'+m[4]+'.'+m[5]+(m[6]?'.'+m[6]:''):'')};}
function compare(a,b){for(let i=0;i<3;i++)if(a.n[i]!==b.n[i])return Math.sign(a.n[i]-b.n[i]);return rank[a.stage]-rank[b.stage]||Math.sign(a.n[3]-b.n[3])||Math.sign(a.n[4]-b.n[4]);}
function defaultChannel(version){const stage=versionParts(version)?.stage;return stage==='alpha'?'alpha':stage==='beta'||stage==='rc'?'beta':'stable';}
function selectRelease(releases,{current,channel,platform,arch,mode}){
 const local=versionParts(current);if(!local||!CHANNELS.includes(channel)||!Array.isArray(releases)||!['x64','arm64'].includes(arch))return null;
 const candidates=[];for(const r of releases){
  const v=versionParts(r?.tag_name);if(!v||r.tag_name!=='v'+v.version||r.draft!==false||r.prerelease!==(v.stage!=='stable')||compare(v,local)<=0)continue;
  if(channel==='stable'&&v.stage!=='stable'||channel==='beta'&&v.stage==='alpha')continue;
  let suffix;if(platform==='darwin')suffix='mac-'+arch+'.zip';else if(platform==='win32'&&arch==='x64')suffix=mode==='portable'?'win-x64-Portable.exe':mode==='zip'?'win-x64.zip':'win-x64-Setup.exe';else continue;
  const filename='Chomp-'+v.version+'-'+suffix,url='https://github.com/'+REPO+'/releases/download/'+r.tag_name+'/'+filename;
  const a=r.assets?.find?.(a=>a.name===filename),hash=/^sha256:([a-f0-9]{64})$/i.exec(a?.digest||'');
  if(!a||a.state!=='uploaded'||a.browser_download_url!==url||!hash||!Number.isSafeInteger(a.size)||a.size<1024*1024||a.size>512*1024*1024)continue;
  candidates.push({version:v.version,filename,url,sha256:hash[1].toLowerCase(),size:a.size,arch,parts:v});
 }
 const best=candidates.sort((a,b)=>compare(b.parts,a.parts))[0];if(!best)return null;const {parts,...asset}=best;return asset;
}
function resolveChannel(version,saved){return saved?.editorUpdaterVersion===1&&CHANNELS.includes(saved.updateChannel)?saved.updateChannel:defaultChannel(version);}
module.exports={REPO,LIST_URL,CHANNELS,versionParts,compare,defaultChannel,selectRelease,resolveChannel};
