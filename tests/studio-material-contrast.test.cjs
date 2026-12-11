const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const css=fs.readFileSync(path.join(__dirname,'../src/styles/chomp3.css'),'utf8');
const light=css.match(/:root\[data-product=editor\]\s*\{([^}]+)\}/)[1];
const dark=css.match(/:root\[data-product=editor\]\[data-theme=dark\]\s*\{([^}]+)\}/)[1];
const token=(theme,name)=>{const m=theme.match(new RegExp('--'+name+':([^;]+);'));assert.ok(m,'Missing '+name);return m[1].trim();};
const hex=s=>{assert.match(s,/^#[\da-f]{6}$/i);return [1,3,5].map(i=>parseInt(s.slice(i,i+2),16));};
const lum=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
function blend(tint,under){const match=tint.match(/^rgba\(([^)]+)\)$/);assert.ok(match);const [r,g,b,a]=match[1].split(',').map(Number);return [r,g,b].map((v,i)=>v*a+under[i]*(1-a));}
test('opaque fallback panel text stays readable over worst-case artwork in both appearances',()=>{
  for(const [name,theme,under] of [['light',light,[0,0,0]],['dark',dark,[255,255,255]]]){
    for(const material of ['studio-glass']){
      const bg=blend(token(theme,material),under);
      for(const fg of ['ink','muted'])assert.ok(ratio(hex(token(theme,fg)),bg)>=4.5,name+' '+material+' '+fg+' contrast');
    }
    assert.ok(ratio(hex(token(theme,'studio-active')),hex(token(theme,'studio-active-ink')))>=4.5,name+' active tool contrast');
  }
});
test('native glass uses a contrast tint and artwork checker is scoped to the artwork surface',()=>{
  assert.match(css,/\[data-native-glass-panel\]\s*\{\s*background:var\(--studio-native-tint\)!important/);
  assert.match(css,/\.studio-stage>\.studio-canvas-wrap\s*\{background:repeating-conic-gradient/);assert.match(css,/\.studio-canvas-wrap canvas\{background:transparent!important;box-shadow:none!important/);
});

test('original teal brand and macOS concentric capsule geometry are preserved',()=>{assert.equal(token(light,'accent'),'#00aa91');assert.equal(token(dark,'accent'),'#35d2b6');assert.match(css,/--mac-panel-radius:22px/);assert.match(css,/--mac-inner-radius:calc\(var\(--mac-panel-radius\) - var\(--mac-panel-inset\)\)/);assert.match(css,/--mac-capsule:999px/);});

test('native glass is revealed through transparent web ancestors, with a light scrim rather than an opaque second panel',()=>{for(const theme of [light,dark]){const alpha=Number(token(theme,'studio-native-tint').match(/,([.\d]+)\)$/)[1]);assert.ok(alpha<=.35);}assert.match(css,/\.studio-body,\.studio-viewport\)\{background:transparent!important\}/);assert.match(css,/\.studio-viewport>\.studio-zoom-controls\{\s*position:absolute/);});
