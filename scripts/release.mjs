import fs from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import releaseContract from '../electron/editor-releases.cjs';
const {REPO,versionParts,verifiedAsset}=releaseContract;
const {version}=JSON.parse(await fs.readFile('package.json','utf8')),parsed=versionParts(version);
if(!parsed||parsed.version!==version)throw Error('Unsupported release version.');
const prerelease=parsed.stage!=='stable',tag='v'+version;
function gh(...args){const result=spawnSync('gh',args,{encoding:'utf8',maxBuffer:8*1024*1024});if(result.status!==0)throw Error('gh '+args[0]+' failed: '+(result.stderr||result.stdout||result.error?.message));return result.stdout.trim();}
const read=()=>JSON.parse(gh('api','repos/'+REPO+'/releases/tags/'+encodeURIComponent(tag)));
const state=read();if(state.tag_name!==tag||state.prerelease!==prerelease)throw Error('Release stage or tag mismatch.');
const suffixes=['mac-x64.dmg','mac-x64.zip','mac-arm64.dmg','mac-arm64.zip','win-x64-Setup.exe'];
const required=suffixes.map(s=>'Chomp-'+version+'-'+s);
for(const name of required)if(!verifiedAsset(state,name))throw Error('Missing or unverifiable release asset: '+name);
for(const name of ['SHA256SUMS.txt','editor-licenses-Linux-x64.tar.gz']){if(name.startsWith('editor-licenses-'))continue;if(!state.assets?.some(a=>a.name===name&&a.state==='uploaded'&&a.size>0&&/^sha256:[a-f0-9]{64}$/i.test(a.digest||'')))throw Error('Missing release integrity file: '+name);}
if(!state.assets?.some(a=>/^editor-licenses-.*\.tar\.gz$/.test(a.name)&&a.state==='uploaded'&&a.size>0&&/^sha256:[a-f0-9]{64}$/i.test(a.digest||'')))throw Error('Missing license archive.');
console.log('Verified update-compatible artifacts for '+version+' ('+parsed.stage+').');
if(process.argv.includes('--verify-only')||!state.draft)process.exit(0);
gh('release','edit',tag,'--repo',REPO,'--draft=false',...(prerelease?['--prerelease','--latest=false']:['--prerelease=false','--latest=true']),'--title','Chomp '+version,'--notes-file','RELEASE_NOTES.md');
const confirmed=read();if(confirmed.draft||confirmed.prerelease!==prerelease)throw Error('Publication verification failed.');
console.log('Published '+tag+' '+confirmed.html_url);
