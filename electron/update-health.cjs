'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
async function acknowledgeUpdateHealth(argv=process.argv,execPath=process.execPath){
 const flags=argv.filter(v=>typeof v==='string'&&v.startsWith('--chomp-update-health='));
 if(process.platform!=='darwin'||flags.length!==1)return false;
 const file=flags[0].slice('--chomp-update-health='.length),bundle=path.dirname(path.dirname(path.dirname(execPath))),parent=path.dirname(bundle),dir=path.dirname(file);
 if(path.basename(bundle)!=='Chomp.app'||path.basename(file)!=='healthy'||path.dirname(dir)!==parent||!/^\.chomp-update\.[A-Za-z0-9]+$/.test(path.basename(dir)))return false;
 try{const stat=await fs.lstat(dir);if(!stat.isDirectory()||stat.isSymbolicLink()||stat.uid!==process.getuid()||(stat.mode&0o077)!==0)return false;await fs.writeFile(file,'ready\n',{flag:'wx',mode:0o600});return true;}catch{return false;}
}
module.exports={acknowledgeUpdateHealth};
