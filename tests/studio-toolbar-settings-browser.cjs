const {chromium,expect}=require('@playwright/test');
(async()=>{const browser=await chromium.launch({headless:true});try{const page=await browser.newPage({viewport:{width:1440,height:1000}});await page.goto('http://127.0.0.1:4173/');await page.waitForSelector('#studio-workspace');const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=64;c.getContext('2d').fillRect(0,0,64,64);return c.toDataURL().split(',')[1];});await page.locator('#s-file').setInputFiles({name:'ruler.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await expect(page.locator('#s-layer-type')).toHaveText('Image');await page.locator('#studio-workspace').focus();const ruler=page.locator('.studio-ruler-top');const initial=await ruler.isVisible();await page.keyboard.press('Control+r');await expect.poll(()=>ruler.isVisible()).toBe(!initial);await page.keyboard.press('Meta+r');await expect.poll(()=>ruler.isVisible()).toBe(initial);
const platform=await page.evaluate(()=>{const prior=document.documentElement.dataset.platform;document.documentElement.dataset.platform='darwin';return prior;});
if(!initial){await page.keyboard.press('Control+r');await expect(ruler).toBeVisible();}
const layerPanel=page.locator('.studio-layers-panel');
for(const width of [1440,980]){
 await page.setViewportSize({width,height:800});
 await expect.poll(async()=>{const l=await layerPanel.boundingBox(),r=await ruler.boundingBox();return l.y-r.y-r.height;}).toBeGreaterThanOrEqual(5);
 const geometry=await layerPanel.evaluate(el=>{const r=el.getBoundingClientRect(),b=el.closest('.studio-body').getBoundingClientRect();return {width:r.width,bottom:r.bottom,limit:b.bottom};});
 if(geometry.width>215||geometry.bottom>geometry.limit)throw Error('Layer panel footprint: '+JSON.stringify(geometry));
}
if(!initial){await page.keyboard.press('Control+r');await expect(ruler).not.toBeVisible();}
await page.evaluate(platform=>{if(platform===undefined)delete document.documentElement.dataset.platform;else document.documentElement.dataset.platform=platform;},platform);
await page.setViewportSize({width:1440,height:1000});
await page.keyboard.press('Control+,');await page.locator('[data-settings-section=toolbar]').click();const current=page.locator('#pref-toolbar-current'),library=page.locator('#pref-toolbar-available');await expect(current.locator('[data-toolbar-id="tool:move"] svg')).toHaveCount(1);await expect(current.locator('.studio-toolbar-config-row')).toHaveCount(0);await page.locator('#pref-toolbar-search').fill('Smudge');await expect(library.locator('[data-toolbar-id="tool:smudge"]')).toBeVisible();await expect(library.locator('[data-toolbar-id="tool:darken"]')).toHaveCount(0);await page.locator('#pref-toolbar-search').fill('');
const settings=page.locator('[data-settings-page=toolbar]');
for(const theme of ['light','dark'])for(const width of [1440,980,760]){
 await page.setViewportSize({width,height:720});
 await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
 await expect(settings).toBeVisible();
 await expect(settings.locator('.toolbar-customizer')).toBeVisible();
 const geometry=await settings.evaluate(el=>{
  const section=el.getBoundingClientRect(),scroll=el.closest('.preferences-scroll');
  const clipped=[...el.querySelectorAll('.toolbar-choice')].filter(tile=>{
   const r=tile.getBoundingClientRect(),label=tile.querySelector('.toolbar-choice-label'),text=label.getBoundingClientRect();
   return r.left<section.left-1||r.right>section.right+1||text.bottom>r.bottom+1||text.right>r.right+1||label.scrollWidth>label.clientWidth+1||label.scrollHeight>label.clientHeight+1;
  }).map(tile=>tile.dataset.toolbarId);
  const available=el.querySelector('#pref-toolbar-available');
  return {clipped,overflow:scroll.scrollWidth-scroll.clientWidth,libraryScroll:getComputedStyle(available).overflowY,nested:!!el.querySelector('.pref-card .toolbar-customizer')};
 });
 if(geometry.clipped.length||geometry.overflow>1||geometry.libraryScroll!=='visible'||geometry.nested)throw Error(theme+' '+width+'px toolbar layout: '+JSON.stringify(geometry));
 await page.locator('#pref-toolbar-reset').scrollIntoViewIfNeeded();await expect(page.locator('#pref-toolbar-reset')).toBeInViewport();
}
console.log('PASS ruler keyboard toggle, visual toolbar library, responsive tiles and single scrolling settings page');}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});