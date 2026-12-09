'use strict';
// Independent, deliberately strict PDF subset. No execution of PDF scripts,
// actions, embedded files, fonts, PostScript, or external resources.
const zlib=require('node:zlib');
const MAX=64*1024*1024, LIMIT=16*1024*1024;
function bad(message){throw Error('Chomp PDF import: '+message);}
const num=v=>{const n=Number(v);if(!Number.isFinite(n)||Math.abs(n)>1e7)bad('invalid coordinate');return n;};
const fmt=n=>String(Math.round(n*10000)/10000);
function refs(s){return [...s.matchAll(/(\d+)\s+(\d+)\s+R\b/g)].map(m=>m[1]+':'+m[2]);}
function pdfObjects(input){
 const b=Buffer.from(input);if(b.length>MAX||b.length<12||!b.subarray(0,5).equals(Buffer.from('%PDF-')))bad('not a supported PDF-compatible document');
 const s=b.toString('latin1'),tail=s.slice(-8192).match(/startxref\s+(\d+)\s+%%EOF\s*$/);if(!tail)bad('missing cross-reference table');
 let pos=Number(tail[1]);if(!Number.isSafeInteger(pos)||pos<0||pos>=b.length)bad('invalid cross-reference offset');
 const offsets=new Map(),cache=new Map(),active=new Set(),objectStreams=new Map();let decodedTotal=0,trailer;
 function readAt(at,key,bootstrap=false){
  const header=/^(\d+)\s+(\d+)\s+obj\b\s*/.exec(s.slice(at,at+128));if(!header||key&&header[1]+':'+header[2]!==key)bad('invalid object offset');
  const start=at+header[0].length,end=s.indexOf('endobj',start);if(end<0)bad('unterminated object');
  const st=/\bstream(?:\r\n|\n|\r)/.exec(s.slice(start,Math.min(end,start+65536)));if(!st){if(end-start>LIMIT)bad('object exceeds limit');return {dict:s.slice(start,end),stream:null};}
  const dict=s.slice(start,start+st.index),m=dict.match(/\/Length\s+(\d+)(?:\s+(\d+)\s+R\b)?/);if(!m||bootstrap&&m[2]!==undefined)bad('unsupported stream length');
  const size=m[2]!==undefined?Number(object(m[1]+':'+m[2]).dict.trim()):Number(m[1]),begin=start+st.index+st[0].length;
  if(!Number.isSafeInteger(size)||size<0||size>LIMIT||begin+size>b.length||!/^\s*endstream\b/.test(s.slice(begin+size,begin+size+32)))bad('invalid stream bounds');
  let stream=b.subarray(begin,begin+size);if(/\/Filter\b/.test(dict)){if(!/\/Filter\s*(?:\/FlateDecode|\[\s*\/FlateDecode\s*\])(?=\s|\/|>)/.test(dict))bad('unsupported stream filter');try{stream=zlib.inflateSync(stream,{maxOutputLength:LIMIT});}catch{bad('invalid compressed stream');}
   if(/\/DecodeParms\b/.test(dict)){const pred=Number(dict.match(/\/Predictor\s+(\d+)/)?.[1]||1);if(pred!==1){const cols=Number(dict.match(/\/Columns\s+(\d+)/)?.[1]||1),colors=Number(dict.match(/\/Colors\s+(\d+)/)?.[1]||1),bits=Number(dict.match(/\/BitsPerComponent\s+(\d+)/)?.[1]||8),row=cols*colors;if(pred<10||pred>15||bits!==8||row<1||row>65536||stream.length%(row+1))bad('unsupported stream predictor');const out=Buffer.alloc(stream.length/(row+1)*row);for(let y=0;y<stream.length/(row+1);y++){const type=stream[y*(row+1)];if(type>4)bad('invalid PNG predictor');for(let x=0;x<row;x++){const k=y*row+x,a=x>=colors?out[k-colors]:0,u=y?out[k-row]:0,c=y&&x>=colors?out[k-row-colors]:0,p=a+u-c,pa=Math.abs(p-a),pb=Math.abs(p-u),pc=Math.abs(p-c),extra=type===0?0:type===1?a:type===2?u:type===3?Math.floor((a+u)/2):pa<=pb&&pa<=pc?a:pb<=pc?u:c;out[k]=(stream[y*(row+1)+x+1]+extra)&255;}}stream=out;}}
  }
  decodedTotal+=stream.length;if(decodedTotal>64*1024*1024)bad('decoded streams exceed limit');return {dict,stream};
 }
 function object(key){if(cache.has(key))return cache.get(key);if(active.has(key)||active.size>32)bad('cyclic or deeply nested object');const loc=offsets.get(key);if(!loc)bad('missing referenced object');active.add(key);try{let o;if(loc.type===1)o=readAt(loc.at,key);else{const container=loc.container+':0';let index=objectStreams.get(container);if(!index){const obj=object(container),n=Number(obj.dict.match(/\/N\s+(\d+)/)?.[1]),first=Number(obj.dict.match(/\/First\s+(\d+)/)?.[1]);if(!obj.stream||!/\/Type\s*\/ObjStm\b/.test(obj.dict)||!Number.isInteger(n)||n<1||n>10000||!Number.isInteger(first)||first<1||first>obj.stream.length)bad('invalid object stream');const head=obj.stream.subarray(0,first).toString('ascii').trim().split(/\s+/).map(Number);if(head.length!==2*n||head.some(v=>!Number.isSafeInteger(v)||v<0))bad('invalid object stream index');index=[];for(let i=0;i<n;i++){const from=first+head[2*i+1],to=i+1<n?first+head[2*i+3]:obj.stream.length;if(from<first||to<from||to>obj.stream.length)bad('invalid compressed object bounds');index.push({id:head[2*i],dict:obj.stream.subarray(from,to).toString('latin1')});}objectStreams.set(container,index);}const item=index[loc.index];if(!item||item.id+':0'!==key)bad('compressed object mismatch');o={dict:item.dict,stream:null};}cache.set(key,o);return o;}finally{active.delete(key);}}
 if(s.slice(pos,pos+4)==='xref'){pos+=4;const line=()=>{const m=/^([^\r\n]*)(?:\r\n|\r|\n)/.exec(s.slice(pos,pos+256));if(!m)bad('malformed cross-reference line');pos+=m[0].length;return m[1].trim();};while(/\s/.test(s[pos]||'')&&pos<s.length)pos++;
  while(s.slice(pos,pos+7)!=='trailer'){const h=line().match(/^(\d+)\s+(\d+)$/);if(!h)bad('malformed cross-reference subsection');const a=Number(h[1]),n=Number(h[2]);if(n>20000||offsets.size+n>20000)bad('too many objects');for(let i=0;i<n;i++){const m=line().match(/^(\d{10})\s+(\d{5})\s+([nf])$/);if(!m)bad('invalid cross-reference entry');if(m[3]==='n')offsets.set((a+i)+':'+Number(m[2]),{type:1,at:Number(m[1])});}while(/\s/.test(s[pos]||'')&&pos<s.length)pos++;}trailer=s.slice(pos,Math.min(s.length,pos+65536)).split('startxref')[0];
 }else{const o=readAt(pos,null,true);trailer=o.dict;if(!o.stream||!/\/Type\s*\/XRef\b/.test(trailer))bad('invalid cross-reference stream');const array=k=>trailer.match(new RegExp('/'+k+'\\s*\\[([^\\]]+)\\]'))?.[1].trim().split(/\s+/).map(Number),width=array('W'),size=Number(trailer.match(/\/Size\s+(\d+)/)?.[1]),ranges=array('Index')||[0,size];if(!width||width.length!==3||width.some(v=>!Number.isInteger(v)||v<0||v>6)||!width.reduce((a,b)=>a+b,0)||ranges.length%2||ranges.some(v=>!Number.isSafeInteger(v)||v<0)||ranges.filter((_,i)=>i%2).reduce((a,b)=>a+b,0)>20000)bad('invalid cross-reference stream layout');let off=0;const field=n=>{let v=0;if(off+n>o.stream.length)bad('truncated cross-reference stream');while(n--)v=v*256+o.stream[off++];return v;};for(let i=0;i<ranges.length;i+=2)for(let j=0;j<ranges[i+1];j++){const t=width[0]?field(width[0]):1,a=field(width[1]),z=field(width[2]),id=ranges[i]+j;if(t===1)offsets.set(id+':'+z,{type:1,at:a});else if(t===2)offsets.set(id+':0',{type:2,container:a,index:z});else if(t!==0)bad('unsupported cross-reference entry');}if(off!==o.stream.length)bad('unexpected cross-reference stream size');
 }
 if(/\/(?:Encrypt|Prev|XRefStm)\b/.test(trailer))bad('encrypted, hybrid or incrementally updated PDF not supported yet');const root=refs(trailer.match(/\/Root\s+\d+\s+\d+\s+R\b/)?.[0]||'')[0];if(!root)bad('missing document catalog');
 return {root,object};
}
const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
const point=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
const color=rgb=>'#'+rgb.map(v=>Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0')).join('');
function contentSvg(content,box){
 const [x0,y0,x1,y1]=box,w=x1-x0,h=y1-y0;if(w<=0||h<=0||w>4096||h>4096)bad('page dimensions exceed limits');
 const s=content.toString('latin1');const tokens=s.match(/%[^\r\n]*|[-+]?(?:\d+\.?\d*|\.\d+)|[A-Za-z][A-Za-z0-9*]*|[^\s]/g)||[];if(tokens.length>500000)bad('content operation limit exceeded');
 let state={m:[1,0,0,1,0,0],fill:'#000000',stroke:'#000000',width:1,cap:'butt',join:0,miter:10},stack=[],args=[],path=[],out=[],current=null,start=null;
 const xy=(x,y)=>point(state.m,x,y).map(fmt).join(' '),take=n=>{if(args.length!==n)bad('invalid operands');const a=args;args=[];return a;},add=(cmd,vals)=>{path.push(cmd+vals.join(' '));if(path.length>12000)bad('path too complex');};
 function paint(op){if(!path.length){if(op==='n')return;bad('painting without path');}if(['s','b','b*'].includes(op))add('Z',[]);const fill=/^[fFBb]/.test(op),stroke=/^[SsBb b]/.test(op);const m=state.m,sx=Math.hypot(m[0],m[1]),sy=Math.hypot(m[2],m[3]);if(stroke&&(Math.abs(sx-sy)>1e-5||Math.abs(m[0]*m[2]+m[1]*m[3])>1e-5||![0,1,2].includes(state.join)))bad('stroke transform or join is not supported; export outlined SVG instead');if(op!=='n'){out.push('<path d="'+path.join(' ')+'" fill="'+(fill?state.fill:'none')+'" stroke="'+(stroke?state.stroke:'none')+'" stroke-width="'+fmt(state.width*sx)+'" stroke-linejoin="'+['miter','round','bevel'][state.join]+'" stroke-miterlimit="'+fmt(state.miter)+'" stroke-linecap="'+state.cap+'" fill-rule="'+(op.endsWith('*')?'evenodd':'nonzero')+'"/>');if(out.length>200)bad('page exceeds editable layer limit');}path=[];current=start=null;}
 for(const t of tokens){if(t[0]==='%')continue;if(/^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(t)){args.push(num(t));if(args.length>16)bad('too many operands');continue;}switch(t){
 case 'q':take(0);if(stack.length>=64)bad('graphics stack limit');stack.push({...state,m:[...state.m]});break;
 case 'Q':take(0);if(!stack.length)bad('unbalanced graphics state');state=stack.pop();break;
 case 'cm':{const a=take(6);if(path.length)bad('transform inside path not supported');state.m=mul(state.m,a);if(!state.m.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e7))bad('invalid transform');break;}
 case 'm':case 'l':{const a=take(2);if(t==='l'&&!current)bad('missing move');current=a;if(t==='m')start=a;add(t.toUpperCase(),[xy(...a)]);break;}
 case 'c':{const a=take(6);if(!current)bad('missing move');add('C',[xy(a[0],a[1]),xy(a[2],a[3]),xy(a[4],a[5])]);current=a.slice(4);break;}
 case 'v':case 'y':{const a=take(4);if(!current)bad('missing move');add('C',t==='v'?[xy(...current),xy(a[0],a[1]),xy(a[2],a[3])]:[xy(a[0],a[1]),xy(a[2],a[3]),xy(a[2],a[3])]);current=a.slice(2);break;}
 case 'h':take(0);if(!start)bad('missing subpath');add('Z',[]);current=start;break;
 case 're':{const [x,y,w,h]=take(4);add('M',[xy(x,y)]);add('L',[xy(x+w,y)]);add('L',[xy(x+w,y+h)]);add('L',[xy(x,y+h)]);add('Z',[]);current=start=[x,y];break;}
 case 'f':case 'F':case 'f*':case 'S':case 's':case 'B':case 'B*':case 'b':case 'b*':case 'n':take(0);paint(t);break;
 case 'rg':case 'RG':state[t==='rg'?'fill':'stroke']=color(take(3));break;
 case 'g':case 'G':{const [v]=take(1);state[t==='g'?'fill':'stroke']=color([v,v,v]);break;}
 case 'k':case 'K':{const [c,m,y,k]=take(4);state[t==='k'?'fill':'stroke']=color([(1-c)*(1-k),(1-m)*(1-k),(1-y)*(1-k)]);break;}
 case 'w':state.width=take(1)[0];if(state.width<=0)bad('hairline stroke not supported');break;
 case 'J':state.cap=['butt','round','square'][take(1)[0]];if(!state.cap)bad('invalid line cap');break;
 case 'j':state.join=take(1)[0];break;
 case 'M':state.miter=take(1)[0];if(state.miter<1||state.miter>1000)bad('invalid miter limit');break;
 default:bad('unsupported PDF operator '+t.slice(0,30)+' (text, images, clipping, patterns and transparency are not reconstructed yet)');
 }}
 if(args.length||stack.length||path.length)bad('incomplete graphics content');return '<svg xmlns="http://www.w3.org/2000/svg" width="'+fmt(w)+'" height="'+fmt(h)+'" viewBox="0 0 '+fmt(w)+' '+fmt(h)+'"><g transform="matrix(1 0 0 -1 '+fmt(-x0)+' '+fmt(y1)+')">'+out.join('')+'</g></svg>';
}
function importPdf(bytes){const {root,object}=pdfObjects(bytes),catalog=object(root).dict,tree=refs(catalog.match(/\/Pages\s+\d+\s+\d+\s+R\b/)?.[0]||'')[0];if(!tree)bad('missing page tree');const seen=new Set(),pages=[];function walk(key,inherited,depth){if(depth>32||seen.has(key))bad('invalid page tree');seen.add(key);const d=object(key).dict;const boxMatch=d.match(/\/(?:CropBox|MediaBox)\s*\[([^\]]+)\]/),box=boxMatch?boxMatch[1].trim().split(/\s+/).map(num):inherited;if(box&&box.length!==4)bad('invalid page box');if(/\/Rotate\s+(?!0\b)[+-]?\d+|\/UserUnit\b|\/Annots\b/.test(d))bad('rotated pages, alternate units or annotations are not supported yet');if(/\/Type\s*\/Pages\b/.test(d)){const kids=d.match(/\/Kids\s*\[([^\]]*)\]/);if(!kids)bad('missing page children');for(const k of refs(kids[1]))walk(k,box,depth+1);return;}if(!/\/Type\s*\/Page\b/.test(d)||!box||pages.length>=12)bad('invalid page or page count limit');const m=d.match(/\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R\b)/);const streams=m?refs(m[1]).map(k=>{const o=object(k);if(!o.stream)bad('invalid page content');return o.stream;}):[];pages.push(contentSvg(Buffer.concat(streams.flatMap((v,i)=>i?[Buffer.from('\n'),v]:[v])),box));}
 walk(tree,null,0);if(!pages.length)bad('no pages');return pages;}
module.exports={importPdf,contentSvg};
