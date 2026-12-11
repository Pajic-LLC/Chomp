const {chromium,expect}=require('@playwright/test'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:4173/');await page.waitForSelector('#studio-workspace');
 const make=async color=>Buffer.from(await page.evaluate(color=>{const c=document.createElement('canvas');c.width=400;c.height=300;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,400,300);return c.toDataURL().split(',')[1];},color),'base64');
 await page.locator('#s-file').setInputFiles({name:'first.png',mimeType:'image/png',buffer:await make('#ff0000')});
 await expect(page.locator('#s-layer-type')).toHaveText('Image');
 const tab=page.locator('.studio-tab-select').first(),card=page.locator('.studio-tab-hover-preview');
 await tab.hover();await expect(card).toBeVisible();await expect(card.locator('.studio-tab-hover-title')).toHaveText('first.png');await expect(card.locator('.studio-tab-hover-meta')).toContainText('400 × 300 px');
 const box=await tab.boundingBox(),preview=await card.boundingBox();assert.ok(preview.y>=box.y+box.height-1,'preview should open beneath tab');
 assert.ok(preview.x>=0&&preview.x+preview.width<=1440);
 const image=card.locator('img');await expect.poll(()=>image.evaluate(i=>i.naturalWidth)).toBe(320);
 await page.mouse.move(10,500);await expect(card).toBeHidden();
 await tab.hover();await expect(card).toBeVisible();await page.keyboard.press('Escape');await expect(card).toBeHidden();
 await tab.hover();await page.mouse.move(10,500);await page.waitForTimeout(400);await expect(card).toBeHidden();
 assert.deepEqual(errors,[]);console.log('PASS document tab preview artwork, anchoring, dimensions and cancellation');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
