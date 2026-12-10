import fs from 'node:fs/promises';
import path from 'node:path';
// The standalone editor verifies versioned GitHub assets and their SHA-256 digests directly.
// Never ship the old unified electron-updater manifests, on any release channel.
const directory=path.resolve('release');
for(const name of ['latest.yml','beta.yml','alpha.yml','latest-mac.yml','beta-mac.yml','alpha-mac.yml'])await fs.rm(path.join(directory,name),{force:true});
console.log('Standalone editor: removed obsolete updater manifests; GitHub asset verification remains active.');
