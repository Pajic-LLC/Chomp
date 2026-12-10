'use strict';
const kinds=new Set(['button','tool','toolbar','check','radio','switch','select','segments','text','number','search','multiline','color','progress','disclosure']);
function validControlPayload(payload,bounds){
 if(!payload||typeof payload.dark!=='boolean'||!Array.isArray(payload.controls)||payload.controls.length>200)return false;
 const ids=new Set();let total=0;
 for(const c of payload.controls){
  if(!c||!/^control-[1-9]\d{0,9}$/.test(c.id)||ids.has(c.id)||!kinds.has(c.kind))return false;ids.add(c.id);
  if(!['x','y','width','height'].every(k=>Number.isFinite(c[k]))||c.x<0||c.y<0||c.width<10||c.height<10||c.x+c.width>bounds.width+1||c.y+c.height>bounds.height+1)return false;
  for(const k of ['disabled','selected','primary','readonly','iconOnly','sidebar'])if(typeof c[k]!=='boolean')return false;
  for(const k of ['label','value','placeholder'])if(typeof c[k]!=='string'||c[k].length>4096)return false;
  if(!Array.isArray(c.options)||c.options.length>2048||c.options.some(o=>!o||typeof o.label!=='string'||o.label.length>512||typeof o.disabled!=='boolean'))return false;
  if(typeof c.image!=='string'||c.image.length>24000||!(/^[A-Za-z0-9+/=]*$/.test(c.image)))return false;
  if(c.image){const p=Buffer.from(c.image,'base64');if(p.length<24||!p.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||p.readUInt32BE(16)>128||p.readUInt32BE(20)>128)return false;}
  if(c.kind==='select'||c.kind==='segments'){if(!c.options.length)return false;const n=Number(c.value);if(!Number.isInteger(n)||n< -1||n>=c.options.length)return false;}
  if(c.kind==='color'&&!/^#[0-9a-f]{6}$/i.test(c.value))return false;
  if(c.kind==='progress'&&(!Number.isFinite(Number(c.value))||Number(c.value)<0||Number(c.value)>1))return false;
  total+=JSON.stringify(c).length;if(total>3500000)return false;
 }
 return true;
}
module.exports={validControlPayload};
