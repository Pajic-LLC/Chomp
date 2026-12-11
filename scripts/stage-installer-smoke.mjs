// Build a disposable installer using the production presentation and NSIS
// settings, but never distribute or activate a real Chomp package in this check.
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve('build/setup-smoke');
const pkg=JSON.parse(await fs.readFile('package.json','utf8'));
await fs.mkdir(path.join(root,'build'),{recursive:true});
await fs.mkdir(path.join(root,'installer'),{recursive:true});
for(const file of ['icon.ico','installerHeader.bmp','installerSidebar.bmp'])await fs.copyFile('build/'+file,path.join(root,'build',file));
await fs.copyFile('installer/pajic-setup.nsh',path.join(root,'installer/pajic-setup.nsh'));
await fs.writeFile(path.join(root,'main.cjs'),"require('electron').app.whenReady().then(()=>require('electron').app.quit());\n");
const config={name:'chomp-setup-smoke',version:'0.0.1',description:'Non-distributable installer presentation smoke fixture',author:'Pajic LLC',main:'main.cjs',build:{appId:'us.pajic.chomp.setup-smoke',productName:'Chomp Setup Smoke',electronVersion:pkg.devDependencies.electron,npmRebuild:false,files:['main.cjs','package.json'],directories:{output:'release'},win:pkg.build.win,nsis:{...pkg.build.nsis,artifactName:'setup-smoke-${arch}.${ext}'}}};
await fs.writeFile(path.join(root,'package.json'),JSON.stringify(config,null,2));
