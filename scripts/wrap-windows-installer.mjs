// Wrap the original NSIS payload, preserving its versioned artifact name.
// WPF/.NET Framework is part of supported Windows 10/11 installations.
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const root=path.resolve(process.argv[2]||'.'),release=path.join(root,'release'),scratch=path.join(root,'build','setup-wrapper');
if(process.platform!=='win32')throw Error('The Pajic LLC native installer must be built on Windows.');
const windows=process.env.WINDIR||'C:\\Windows';
const compiler=path.join(windows,'Microsoft.NET','Framework64','v4.0.30319','csc.exe');
const refs=path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Reference Assemblies','Microsoft','Framework','.NETFramework','v4.8');
await fs.access(compiler);await fs.access(path.join(refs,'PresentationFramework.dll'));
const names=(await fs.readdir(release)).filter(n=>/-Setup\.exe$/i.test(n)||/^setup-smoke-[\w-]+\.exe$/i.test(n));
if(!names.length)throw Error('NSIS setup executable missing.');
await fs.mkdir(scratch,{recursive:true});
const source=path.resolve('installer/PajicSetup.cs'),icon=path.join(root,'build','icon.ico'),art=path.resolve('assets/icon-source.png');
for(const name of names){
 const original=path.join(release,name),payload=path.join(scratch,name+'.payload'),out=path.join(scratch,name);
 await fs.rm(payload,{force:true});await fs.rm(out,{force:true});await fs.rename(original,payload);
 const assemblies=['mscorlib','System','System.Core','WindowsBase','PresentationCore','PresentationFramework','System.Xaml','System.Windows.Forms','System.Drawing'];
 const pkg=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8')),version=String(pkg.version).match(/^\d+\.\d+\.\d+/)?.[0]||'0.0.0';
 const metadata=path.join(scratch,'Version.cs');await fs.writeFile(metadata,'[assembly: System.Reflection.AssemblyVersion("'+version+'.0")]\n[assembly: System.Reflection.AssemblyFileVersion("'+version+'.0")]\n[assembly: System.Reflection.AssemblyInformationalVersion("'+String(pkg.version).replace(/[^\w.+-]/g,'')+'")]\n');
 const args=['/nologo','/noconfig','/nostdlib+','/target:winexe','/platform:anycpu','/optimize+','/codepage:65001','/out:'+out,'/win32icon:'+icon,'/win32manifest:'+path.resolve('installer/setup.manifest'),'/resource:'+payload+',Pajic.Setup.Payload','/resource:'+art+',Pajic.Setup.Icon',...assemblies.map(n=>'/reference:'+path.join(refs,n+'.dll')),source,metadata];
 // Only the disposable CI fixture exposes offscreen screenshots. Production setup never includes preview entry points.
 if(pkg.name==='chomp-setup-smoke')args.push('/define:SETUP_PREVIEW');
 const result=spawnSync(compiler,args,{stdio:'inherit',windowsHide:true});
 if(result.error||result.status!==0)throw result.error||Error('Native setup compile failed: '+result.status);
 await fs.rename(out,original);await fs.rm(payload,{force:true});
 // Metadata belonging to the inner executable is invalid once wrapped.
 await fs.rm(original+'.blockmap',{force:true});
 console.log('Pajic LLC native setup:',name);
}
