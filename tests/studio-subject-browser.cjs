const {chromium,expect}=require('@playwright/test'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.goto('http://127.0.0.1:4173/');await page.waitForSelector('#studio-workspace');
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=192;c.height=256;const x=c.getContext('2d');x.fillStyle='#8e9ba3';x.fillRect(0,0,192,256);for(const [cx,cy] of [[64,64],[130,70]]){x.fillStyle='#181e26';x.fillRect(cx-27,cy+15,54,256-cy-15);x.fillStyle='#bc8058';x.beginPath();x.ellipse(cx,cy,25,36,0,0,Math.PI*2);x.fill();}return c.toDataURL().split(',')[1];});
 await page.locator('#s-file').setInputFiles({name:'two-subjects.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await expect(page.locator('#s-layer-type')).toHaveText('Image');
 await page.locator('[data-tool="select"]').click();
 const button=page.locator('#s-select-subject');await expect(button).toBeEnabled();await button.click();
 await expect(page.locator('#s-status')).toContainText('Chomp local segmentation',{timeout:20000});await expect(page.locator('#s-selection-count')).toContainText('px selected');await expect(page.locator('#s-select-mask')).toBeEnabled();
 await page.locator('#s-select-mask').click();await expect(page.locator('[data-matte-preview]')).toBeVisible();
 console.log('PASS Select Subject without native or neural model, editable selection and mask refinement');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
