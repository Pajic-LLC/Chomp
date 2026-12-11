import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
if(process.platform==='darwin'){
 await fs.mkdir('build',{recursive:true});
 const arches=['arm64','x86_64'];
 for(const arch of arches)execFileSync('xcrun',['--sdk','macosx','swiftc','-O','-target',arch+'-apple-macos14.0','native/subject-mask.swift','-o','build/chomp-subject-'+arch],{stdio:'inherit'});
 execFileSync('/usr/bin/lipo',['-create',...arches.map(a=>'build/chomp-subject-'+a),'-output','build/chomp-subject'],{stdio:'inherit'});
 await fs.chmod('build/chomp-subject',0o755);
 for(const a of arches)await fs.rm('build/chomp-subject-'+a);
}
