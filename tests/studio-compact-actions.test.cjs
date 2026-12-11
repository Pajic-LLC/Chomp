const test=require('node:test'),assert=require('node:assert/strict');
function button(){return {title:'',innerHTML:'old text',attributes:{'aria-pressed':'false'},classes:new Set(),get classList(){return {add:c=>this.classes.add(c)}},setAttribute(k,v){this.attributes[k]=v},onclick:()=>42,disabled:false,hidden:false};}
test('compact actions preserve semantics, handlers and state; icon is decorative',async()=>{
 const {compactAction}=await import('../src/studio-compact-actions.js');
 const b=button(),handler=b.onclick;b.disabled=true;b.attributes['aria-pressed']='true';
 assert.equal(compactAction(b,'nodes','Edit selected path'),true);
 assert.equal(b.title,'Edit selected path');assert.equal(b.attributes['aria-label'],b.title);assert.equal(b.attributes['aria-pressed'],'true');assert.equal(b.onclick,handler);assert.equal(b.disabled,true);assert.ok(b.classes.has('studio-compact-action'));assert.match(b.innerHTML,/aria-hidden="true"/);assert.doesNotMatch(b.innerHTML,/old text/);
 assert.equal(compactAction(b,'overlay','Show selection overlay'),true);assert.equal(b.attributes['aria-label'],'Show selection overlay');assert.equal(b.attributes['aria-pressed'],'true');
 assert.equal(compactAction(b,'unknown','Unknown'),false);assert.equal(b.title,'Show selection overlay');
});
test('compact editor action audit leaves main dialog and export actions untouched',async()=>{
 const {compactStudioActions}=await import('../src/studio-compact-actions.js');
 const elements=new Map(['#s-curve-add','#s-curve-finish','#s-select-invert','#s-heal-source','#s-export','[data-node-action="join"]','.liquify-secondary [data-reset]'].map(id=>[id,button()]));
 compactStudioActions({querySelector:s=>elements.get(s)});
 for(const [id,b] of elements)if(id!=='#s-export'){assert.ok(b.classes.has('studio-compact-action'));assert.ok(b.title);assert.match(b.innerHTML,/<svg/);}else assert.equal(b.innerHTML,'old text');
});
