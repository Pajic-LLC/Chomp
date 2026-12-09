// Shared renderer/native registry. Format support is based on actual encoders.
const entries=[
 ['png','PNG','Raster','lossless, alpha','png',true],['jpg','JPEG','Raster','lossy, opaque','jpg',true],['webp','WebP','Raster','lossy, alpha','webp',false],['avif','AVIF','Raster','lossy, alpha','avif',false],
 ['tiff','TIFF','Raster','uncompressed RGBA, print resolution','tiff',false],['bmp','BMP','Raster','32-bit BGRA, alpha','bmp',false],['tga','TGA','Raster','32-bit BGRA, alpha','tga',false],['qoi','QOI','Raster','lossless RGBA','qoi',false],
 ['gif','GIF','Raster','single frame, indexed color, binary transparency','gif',false],['ppm','PPM','Raster','binary RGB, opaque','ppm',false],['pam','PAM','Raster','binary RGBA','pam',false],['pgm','PGM','Raster','grayscale, opaque','pgm',false],['pbm','PBM','Raster','1-bit black and white, opaque','pbm',false],
 ['ico','ICO','Icons','multi-resolution Windows icon','ico',false],['icns','ICNS','Icons','multi-resolution macOS icon','icns',false],
 ['svg','SVG','Vector & documents','editable vector artwork','svg',true],['pdf','PDF','Vector & documents','vector where supported; explicit raster alternative','pdf',false],['psd','PSD','Vector & documents','flattened opaque Photoshop image; not a layered project','psd',false]
];
export const exportFormats=Object.freeze(Object.fromEntries(entries.map(([id,label,group,description,ext,metadata])=>[id,Object.freeze({id,label,group,description,ext,metadata})])));
export function validExport(format,input){const b=input instanceof Uint8Array?input:new Uint8Array(input);if(b.length<8||!Object.hasOwn(exportFormats,format))return false;const str=(a,z)=>String.fromCharCode(...b.subarray(a,z)),v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 switch(format){
 case 'png':return b[0]===137&&str(1,4)==='PNG'&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10;
 case 'jpg':return b[0]===255&&b[1]===216&&b.at(-2)===255&&b.at(-1)===217;
 case 'webp':return str(0,4)==='RIFF'&&str(8,12)==='WEBP';
 case 'avif':return b.length>=16&&str(4,8)==='ftyp'&&['avif','avis'].includes(str(8,12));
 case 'tiff':return b[0]===73&&b[1]===73&&v.getUint16(2,true)===42&&v.getUint32(4,true)<b.length;
 case 'bmp':return b.length>=122&&str(0,2)==='BM'&&v.getUint32(2,true)===b.length;
 case 'tga':return b.length>=44&&b[2]===2&&b[16]===32&&str(b.length-18,b.length-1)==='TRUEVISION-XFILE.';
 case 'qoi':return str(0,4)==='qoif'&&v.getUint32(4)>0&&v.getUint32(8)>0&&b.at(-1)===1;
 case 'gif':return str(0,6)==='GIF89a'&&b.at(-1)===59;
 case 'ppm':case 'pam':case 'pgm':case 'pbm':return str(0,3)===({ppm:'P6\n',pam:'P7\n',pgm:'P5\n',pbm:'P4\n'})[format];
 case 'ico':return v.getUint16(0,true)===0&&v.getUint16(2,true)===1&&v.getUint16(4,true)>0;
 case 'icns':return str(0,4)==='icns'&&v.getUint32(4)===b.length;
 case 'svg':return str(0,5)==='<svg ';
 case 'pdf':return str(0,5)==='%PDF-';
 case 'psd':return str(0,4)==='8BPS'&&v.getUint16(4)===1;
 default:return false;}
}
