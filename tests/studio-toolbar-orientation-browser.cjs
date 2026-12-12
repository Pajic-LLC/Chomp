const {chromium,expect}=require('@playwright/test'),assert=require('node:assert/strict');const {defaults}=require('../electron/preferences.cjs');
(async()=>{const browser=await chromium.launch({headless:true});try{const page=await browser.newPage({viewport:{width:1440,height:1000}});await page.addInitScript(p=>{let prefs={...p,theme:'system',version:'3.0.0-beta.7'};window.desktop={getAppearance:async()=>({platform:'win32',dark:false}),onAppearance:()=>{},getPreferences:async()=>prefs,setPreference:async(k,v)=>(prefs={...prefs,[k]:v}),getBrandIcon:async()=>null,getUpdateState:async()=>({version:prefs.version,channel:'beta',mode:'unavailable',status:'unavailable'}),getAuthorizationStatus:async()=>({active:true}),onOpenSettings:()=>{},onUpdateStatus:()=>{},studioDirty:async()=>{},studioMenuState:async()=>{}};},defaults);await page.goto('http://127.0.0.1:4173/');await page.waitForSelector('#studio-workspace');const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=64;c.getContext('2d').fillRect(0,0,64,64);return c.toDataURL().split(',')[1];});await page.locator('#s-file').setInputFiles({name:'orientation.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await expect(page.locator('#s-layer-type')).toHaveText('Image');const workspace=page.locator('#studio-workspace'),grid=workspace.locator('.studio-tool-grid'),move=grid.locator('[data-tool=move]'),order=()=>grid.locator('button[data-tool]:not([hidden]),button[data-toolbar-command]:not([hidden])').evaluateAll(nodes=>nodes.map(n=>n.dataset.tool||n.dataset.toolbarCommand));const before=await order();await page.keyboard.press('Control+,');await page.locator('[data-settings-section=toolbar]').click();const field=page.locator('#pref-studioToolbarOrientation');await expect(field).toHaveValue('vertical');await field.selectOption('horizontal');await expect(workspace).toHaveAttribute('data-toolbar-orientation','horizontal');await page.locator('#settings-back').click();await expect.poll(()=>grid.evaluate(el=>getComputedStyle(el).flexDirection)).toBe('row');const b=await move.boundingBox();assert.ok(Math.abs(b.width-b.height)<1);assert.deepEqual(await order(),before);await page.keyboard.press('Control+,');await page.locator('[data-settings-section=toolbar]').click();await expect(field).toHaveValue('horizontal');await field.selectOption('vertical');await expect(workspace).toHaveAttribute('data-toolbar-orientation','vertical');await page.locator('#settings-back').click();await expect.poll(()=>grid.evaluate(el=>getComputedStyle(el).flexDirection)).toBe('column');assert.deepEqual(await order(),before);
// Exercise the macOS cascade on the real workspace, not just Windows geometry.
await page.evaluate(()=>{document.documentElement.dataset.platform='darwin';document.documentElement.dataset.glass='fallback';});
const ruler=page.locator('.studio-ruler-top'),rail=workspace.locator('.studio-tools');
if(!await ruler.isVisible()){await workspace.focus();await page.keyboard.press('Control+r');await expect(ruler).toBeVisible();}
for(const labels of [false,true])for(const width of [1440,980]){
 await page.setViewportSize({width,height:800});
 // The macOS cascade hides the single-document dock; wait for the ruler's
 // asynchronous ResizeObserver/RAF layout to match the actual board, rather
 // than taking a stale Windows baseline after changing platform/viewport.
 const board=workspace.locator('.studio-board');
 await expect.poll(async()=>Math.abs((await ruler.boundingBox()).y-(await board.boundingBox()).y)).toBeLessThanOrEqual(1);
 const start=await ruler.boundingBox();
 for(const orientation of ['horizontal','vertical','horizontal','vertical']){
  await workspace.focus();await page.keyboard.press('Control+,');await page.locator('[data-settings-section=toolbar]').click();
  const labelToggle=page.locator('#pref-studioToolbarLabels');
  if(await labelToggle.isChecked()!==labels)await labelToggle.setChecked(labels);
  await field.selectOption(orientation);await expect(workspace).toHaveAttribute('data-toolbar-orientation',orientation);
  await page.locator('#settings-back').click();
  await expect.poll(()=>grid.evaluate(el=>getComputedStyle(el).flexDirection)).toBe(orientation==='horizontal'?'row':'column');
  await expect.poll(async()=>Math.abs((await ruler.boundingBox()).y-(await board.boundingBox()).y)).toBeLessThanOrEqual(1);
  await expect.poll(async()=>Math.abs((await ruler.boundingBox()).y-start.y)).toBeLessThanOrEqual(2);
  const g=await grid.evaluate((el,o)=>{const r=el.getBoundingClientRect(),buttons=[...el.querySelectorAll('button[data-tool]:not([hidden]),button[data-toolbar-command]:not([hidden])')];return {width:r.width,height:r.height,scroll: o==='horizontal'?el.scrollWidth:el.scrollHeight,client:o==='horizontal'?el.clientWidth:el.clientHeight,buttons:buttons.map(b=>{const x=b.getBoundingClientRect();return {w:x.width,h:x.height};})};},orientation);
  assert.ok(g.width>=34&&g.height>=34&&g.buttons.every(b=>b.w>=30&&b.h>=30),'Tool viewport and button geometry '+JSON.stringify(g));
  assert.deepEqual(await order(),before);
  if(orientation==='horizontal'){
   const r=await rail.boundingBox(),rr=await ruler.boundingBox();assert.ok(r.y>=rr.y+rr.height-1,'Toolbar must remain below ruler');
   await grid.evaluate(el=>{el.scrollLeft=el.scrollWidth;});const last=grid.locator('button[data-tool]:not([hidden]),button[data-toolbar-command]:not([hidden])').last();
   const gb=await grid.boundingBox(),lb=await last.boundingBox();assert.ok(lb.x+lb.width<=gb.x+gb.width+1&&lb.x>=gb.x-1,'Last tool must remain reachable');
  }
 }
}
console.log('PASS repeated toolbar switches on macOS and Windows styles, icon and label modes, stable ruler and reachable last tool');}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});