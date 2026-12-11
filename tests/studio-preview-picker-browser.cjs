const {chromium,expect}=require('@playwright/test'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:800,height:600}});
 await page.route('**/preview-menu-fixture',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><html data-product="editor" data-platform="darwin" data-theme="dark"><head><link rel="stylesheet" href="/src/style.css"><link rel="stylesheet" href="/src/styles/chomp3.css"><link rel="stylesheet" href="/src/styles/mac-controls.css"></head><body><select id="font" style="position:fixed;right:12px;bottom:40px"><option>System sans</option><option>Arial</option><option>Apple Symbols</option><option>Georgia</option></select><select id="blend" style="position:fixed;right:12px;top:40px"><option value="source-over">Normal</option><option value="multiply">Multiply</option><option value="screen">Screen</option><option value="overlay">Overlay</option></select><script type="module">import {mountPreviewPicker} from '/src/studio-preview-picker.js';import {usesNativeControlMirror} from '/src/native-controls.js';window.mirror=usesNativeControlMirror;window.events=[];for(const id of ['font','blend']){const el=document.getElementById(id);mountPreviewPicker(el,{font:id==='font',preview:value=>events.push(['preview',value]),restore:()=>events.push(['restore'])});el.onchange=()=>events.push(['commit',el.value]);}</script></body></html>`}));
 await page.goto('http://127.0.0.1:4173/preview-menu-fixture');await page.waitForFunction(()=>typeof window.mirror==='function');
 for(const theme of ['dark','light']){
  await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
  await page.locator('#font').click();const pop=page.locator('.studio-preview-picker'),row=pop.getByRole('option',{name:'Apple Symbols',exact:true});await expect(row).toBeVisible();
  assert.equal(await row.evaluate(el=>window.mirror(el)),false);assert.equal(await pop.getByRole('searchbox').evaluate(el=>window.mirror(el)),false);
  assert.equal(await row.locator('.studio-preview-picker-sample').evaluate(el=>el.style.fontFamily.replace(/^['"]|['"]$/g,'')),'Apple Symbols');
  assert.equal(await row.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
  const box=await pop.boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=800&&box.y+box.height<=600);
  await pop.getByRole('searchbox').fill('georgia');await expect(pop.getByRole('option')).toHaveCount(1);
  await pop.getByRole('option',{name:'Georgia'}).hover();await expect.poll(()=>page.evaluate(()=>events.some(e=>e[0]==='preview'&&e[1]==='Georgia'))).toBe(true);
  await page.keyboard.press('Escape');await expect(pop).toHaveCount(0);await expect(page.locator('#font')).toHaveValue('System sans');
  await page.locator('#blend').click();await expect(pop.locator('.studio-preview-picker-divider')).toHaveCount(3);await expect(pop.locator('[aria-selected=true] .studio-preview-picker-check')).toBeVisible();
  await pop.getByRole('option',{name:'Multiply'}).hover();await expect(page.locator('#blend')).toHaveValue('source-over');await pop.getByRole('option',{name:'Multiply'}).click();await expect(page.locator('#blend')).toHaveValue('multiply');
  await page.locator('#blend').evaluate(el=>{el.value='source-over';});
 }
 console.log('PASS readable font previews, non-mirrored menu controls, bounded geometry, search, cancellation and blend commit');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
