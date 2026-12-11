// Pajić Windows setup artwork, generated from the product's actual icon.
// NSIS requires Windows 24-bit BMPs. No OS-specific drawing tools or fonts.
import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=path.join(root,'build');
const brand=JSON.parse(await fs.readFile(path.join(root,'installer/brand.json'),'utf8'));
const source=path.join(root,brand.icon);
export function bmp24(rgb,w,h){
 if(rgb.length!==w*h*3)throw Error('Invalid RGB bitmap');
 const stride=(w*3+3)&~3,b=Buffer.alloc(54+stride*h);
 b.write('BM');b.writeUInt32LE(b.length,2);b.writeUInt32LE(54,10);
 b.writeUInt32LE(40,14);b.writeInt32LE(w,18);b.writeInt32LE(h,22);
 b.writeUInt16LE(1,26);b.writeUInt16LE(24,28);b.writeUInt32LE(stride*h,34);
 b.writeInt32LE(3780,38);b.writeInt32LE(3780,42);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*3,j=54+(h-1-y)*stride+x*3;b[j]=rgb[i+2];b[j+1]=rgb[i+1];b[j+2]=rgb[i];}return b;
}
const svg=(w,h,body)=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+body+'</svg>');
const sidebar=(w,h)=>svg(w,h,`<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#171a20"/><stop offset="1" stop-color="${brand.dark}"/></linearGradient><radialGradient id="glow"><stop stop-color="${brand.accent}" stop-opacity=".40"/><stop offset="1" stop-color="${brand.accent}" stop-opacity="0"/></radialGradient><linearGradient id="ribbon" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${brand.light}"/><stop offset="1" stop-color="${brand.accent}" stop-opacity=".08"/></linearGradient></defs><rect width="164" height="314" fill="url(#bg)"/><ellipse cx="92" cy="140" rx="132" ry="150" fill="url(#glow)"/><g transform="rotate(-24 82 220)" fill="none"><rect x="-34" y="169" width="224" height="64" rx="32" stroke="url(#ribbon)" stroke-opacity=".38"/><rect x="-45" y="187" width="224" height="64" rx="32" stroke="url(#ribbon)" stroke-opacity=".25"/><rect x="-56" y="205" width="224" height="64" rx="32" stroke="url(#ribbon)" stroke-opacity=".18"/></g><rect x="35" y="86" width="94" height="94" rx="25" fill="#ffffff" fill-opacity=".045" stroke="#ffffff" stroke-opacity=".13"/><rect x="22" y="288" width="32" height="3" rx="1.5" fill="${brand.light}"/><rect x="59" y="288" width="83" height="3" rx="1.5" fill="#ffffff" fill-opacity=".14"/>`);
const header=()=>svg(150,57,`<rect width="150" height="57" fill="#ffffff"/><rect x="15" y="13" width="120" height="31" rx="15.5" fill="#e7f3f0"/><path d="M30 28.5h51" stroke="${brand.accent}" stroke-opacity=".32" stroke-width="2" stroke-linecap="round"/><circle cx="30" cy="28.5" r="3" fill="${brand.accent}"/>`);
async function write(name,art,w,h,iconSize,left,top){
 const icon=await sharp(source).resize(iconSize,iconSize,{fit:'contain',background:'#00000000'}).png().toBuffer();
 const pixels=await sharp(art).composite([{input:icon,left,top}]).flatten({background:'#ffffff'}).removeAlpha().raw().toBuffer();
 await fs.writeFile(path.join(output,name+'.bmp'),bmp24(pixels,w,h));
}
export async function generateInstallerArt(){await fs.mkdir(output,{recursive:true});await write('installerSidebar',sidebar(164,314),164,314,72,46,97);await write('installerHeader',header(),150,57,27,104,15);}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){await generateInstallerArt();console.log('Generated Pajić / '+brand.name+' installer artwork.');}
