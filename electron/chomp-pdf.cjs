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
 let pos=Number(tail[1]);if(!Number.isSafeInteger(pos)||s.slice(pos,pos+4)!=='xref')bad('compressed cross-reference tables are not supported yet');
 pos+=4;const offsets=new Map();const line=()=>{const m=/^([^\r\n]*)(?:\r\n|\r|\n)/.exec(s.slice(pos,pos+256));if(!m)bad('malformed cross-reference line');pos+=m[0].length;return m[1].trim();};
 while(/\s/.test(s[pos]||'')&&pos<s.length)pos++;
 while(s.slice(pos,pos+7)!=='trailer'){const h=line().match(/^(\d+)\s+(\d+)$/);if(!h)bad('malformed cross-reference subsection');const a=Number(h[1]),n=Number(h[2]);if(n>20000||offsets.size+n>20000)bad('too many objects');for(let i=0;i<n;i++){const m=line().match(/^(\d{10})\s+(\d{5})\s+([nf])$/);if(!m)bad('invalid cross-reference entry');if(m[3]==='n')offsets.set((a+i)+':'+Number(m[2]),Number(m[1]));}while(/\s/.test(s[pos]||'')&&pos<s.length)pos++;}
 const trailer=s.slice(pos,Math.min(s.length,pos+65536)).split('startxref')[0];if(/\/(?:Encrypt|Prev|XRefStm)\b/.test(trailer))bad('encrypted, hybrid or incrementally updated PDF not supported yet');const root=refs(trailer.match(/\/Root\s+\d+\s+\d+\s+R\b/)?.[0]||'')[0];if(!root)bad('missing document catalog');
 const cache=new Map(),active=new Set();let decodedTotal=0;function object(key){if(cache.has(key))return cache.get(key);if(active.has(key))bad('cyclic stream length');const at=offsets.get(key);if(at==null||at<0||at>=b.length)bad('missing referenced object');active.add(key);try{const header=/^(\d+)\s+(\d+)\s+obj\b\s*/.exec(s.slice(at,at+128));if(!header||header[1]+':'+header[2]!==key)bad('invalid object offset');const start=at+header[0].length;const end=s.indexOf('endobj',start);if(end<0)bad('unterminated object');const st=/\bstream(?:\r\n|\n|\r)/.exec(s.slice(start,Math.min(end,start+65536)));let dict,stream=null;if(st){dict=s.slice(start,start+st.index);const m=dict.match(/\/Length\s+(\d+)(?:\s+(\d+)\s+R\b)?/);if(!m)bad('missing stream length');const size=m[2]!==undefined?Number(object(m[1]+':'+m[2]).dict.trim()):Number(m[1]);const begin=start+st.index+st[0].length;if(!Number.isSafeInteger(size)||size<0||size>LIMIT||begin+size>b.length||!/^\s*endstream\b/.test(s.slice(begin+size,begin+size+32)))bad('invalid stream bounds');stream=b.subarray(begin,begin+size);if(/\/Filter\b/.test(dict)){if(!/\/Filter\s*(?:\/FlateDecode|\[\s*\/FlateDecode\s*\])(?=\s|\/|>)/.test(dict)||/\/DecodeParms\b/.test(dict))bad('unsupported stream filter');try{stream=zlib.inflateSync(stream,{maxOutputLength:LIMIT});}catch{bad('invalid compressed stream');}}decodedTotal+=stream.length;if(decodedTotal>64*1024*1024)bad('decoded streams exceed limit');}else{if(end-start>LIMIT)bad('object exceeds limit');dict=s.slice(start,end);}const o={dict,stream};cache.set(key,o);return o;}finally{active.delete(key);}}
 return {root,object};
}
const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
const point=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
const color=rgb=>'#'+rgb.map(v=>Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0')).join('');
function contentSvg(content,box){
 const [x0,y0,x1,y1]=box,w=x1-x0,h=y1-y0;if(w<=0||h<=0||w>4096||h>4096)bad('page dimensions exceed limits');
 const s=content.toString('latin1');const tokens=s.match(/%[^\r\n]*|[-+]?(?:\d+\.?\d*|\.\d+)|[A-Za-z][A-Za-z0-9*]*|[^\s]/g)||[];if(tokens.length>500000)bad('content operation limit exceeded');
 let state={m:[1,0,0,1,0,0],fill:'#000000',stroke:'#000000',width:1,cap:'butt',join:0},stack=[],args=[],path=[],out=[],current=null,start=null;
 const xy=(x,y)=>point(state.m,x,y).map(fmt).join(' '),take=n=>{if(args.length!==n)bad('invalid operands');const a=args;args=[];return a;},add=(cmd,vals)=>{path.push(cmd+vals.join(' '));if(path.length>12000)bad('path too complex');};
 function paint(op){if(!path.length){if(op==='n')return;bad('painting without path');}if(['s','b','b*'].includes(op))add('Z',[]);const fill=/^[fFBb]/.test(op),stroke=/^[SsBb b]/.test(op);const m=state.m,sx=Math.hypot(m[0],m[1]),sy=Math.hypot(m[2],m[3]);if(stroke&&(Math.abs(sx-sy)>1e-5||Math.abs(m[0]*m[2]+m[1]*m[3])>1e-5||state.join!==1))bad('stroke transform or join is not supported; export outlined SVG instead');if(op!=='n'){out.push('<path d="'+path.join(' ')+'" fill="'+(fill?state.fill:'none')+'" stroke="'+(stroke?state.stroke:'none')+'" stroke-width="'+fmt(state.width*sx)+'" stroke-linejoin="round" stroke-linecap="'+state.cap+'" fill-rule="'+(op.endsWith('*')?'evenodd':'nonzero')+'"/>');if(out.length>200)bad('page exceeds editable layer limit');}path=[];current=start=null;}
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
 case 'M':take(1);break;
 default:bad('unsupported PDF operator '+t.slice(0,30)+' (text, images, clipping, patterns and transparency are not reconstructed yet)');
 }}
 if(args.length||stack.length||path.length)bad('incomplete graphics content');return '<svg xmlns="http://www.w3.org/2000/svg" width="'+fmt(w)+'" height="'+fmt(h)+'" viewBox="0 0 '+fmt(w)+' '+fmt(h)+'"><g transform="matrix(1 0 0 -1 '+fmt(-x0)+' '+fmt(y1)+')">'+out.join('')+'</g></svg>';
}
function importPdf(bytes){const {root,object}=pdfObjects(bytes),catalog=object(root).dict,tree=refs(catalog.match(/\/Pages\s+\d+\s+\d+\s+R\b/)?.[0]||'')[0];if(!tree)bad('missing page tree');const seen=new Set(),pages=[];function walk(key,inherited,depth){if(depth>32||seen.has(key))bad('invalid page tree');seen.add(key);const d=object(key).dict;const boxMatch=d.match(/\/(?:CropBox|MediaBox)\s*\[([^\]]+)\]/),box=boxMatch?boxMatch[1].trim().split(/\s+/).map(num):inherited;if(box&&box.length!==4)bad('invalid page box');if(/\/Rotate\s+(?!0\b)[+-]?\d+|\/UserUnit\b|\/Annots\b/.test(d))bad('rotated pages, alternate units or annotations are not supported yet');if(/\/Type\s*\/Pages\b/.test(d)){const kids=d.match(/\/Kids\s*\[([^\]]*)\]/);if(!kids)bad('missing page children');for(const k of refs(kids[1]))walk(k,box,depth+1);return;}if(!/\/Type\s*\/Page\b/.test(d)||!box||pages.length>=12)bad('invalid page or page count limit');const m=d.match(/\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R\b)/);const streams=m?refs(m[1]).map(k=>{const o=object(k);if(!o.stream)bad('invalid page content');return o.stream;}):[];pages.push(contentSvg(Buffer.concat(streams.flatMap((v,i)=>i?[Buffer.from('\n'),v]:[v])),box));}
 walk(tree,null,0);if(!pages.length)bad('no pages');return pages;}
module.exports={importPdf,contentSvg};
