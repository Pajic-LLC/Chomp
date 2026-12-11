const {chromium,expect}=require('@playwright/test'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:4173/');await page.waitForSelector('#studio-workspace');
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=1100;c.height=1000;const x=c.getContext('2d');for(let i=0;i<1100;i+=6){x.fillStyle=i%12?'#e0a050':'#194e70';x.fillRect(i,0,6,1000);}return c.toDataURL().split(',')[1];});
 await page.locator('#s-file').setInputFiles({name:'reshape.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await expect(page.locator('#s-layer-type')).toHaveText('Image');
 const canvas=page.locator('#studio-workspace canvas').first(),sample=()=>canvas.evaluate(c=>{const d=c.getContext('2d').getImageData(Math.floor(c.width*.35),Math.floor(c.height*.35),Math.floor(c.width*.3),Math.floor(c.height*.3)).data;let hash=0;for(let i=0;i<d.length;i++)hash=(Math.imul(hash,31)+d[i])|0;return hash;});
 const before=await sample();
 await page.locator('[data-toolbar-command="liquify"]').click();const bar=page.locator('.studio-liquify-bar');await expect(bar).toBeVisible();await expect(page.locator('#s-liquify-size')).toHaveAttribute('min','1');await expect(bar.locator('[data-apply]')).toHaveText('Done');
 const size=page.locator('#s-liquify-size-number');await size.fill('1');await size.press('Tab');await expect(page.locator('#s-liquify-size')).toHaveValue('1');await size.fill('40');await size.press('Tab');await expect(page.locator('#s-liquify-size')).toHaveValue('40');
 const stroke=await canvas.evaluate(el=>{const r=el.getBoundingClientRect();for(const v of [.5,.45,.55,.4,.6])for(const u of [.5,.45,.4]){const x=r.left+r.width*u,y=r.top+r.height*v,end=x+r.width*.06;if([x,(x+end)/2,end].every(px=>document.elementFromPoint(px,y)===el))return {x,y,end};}throw Error('No unobstructed canvas stroke target');});await page.mouse.move(stroke.x,stroke.y);await page.mouse.down();await page.mouse.move(stroke.end,stroke.y,{steps:15});await page.mouse.up();await expect.poll(sample).not.toBe(before);
 await page.locator('[data-tool="move"]').click();await expect(bar).toBeHidden();const after=await sample();assert.notEqual(after,before,'stroke should survive leaving tool without Done');
 await page.keyboard.press('Control+z');await expect.poll(sample).toBe(before);await page.keyboard.press('Control+Shift+z');await expect.poll(sample).toBe(after);
 await page.locator('[data-toolbar-command="transform-layer"]').click();const warp=page.locator('.studio-warp-bar');await expect(warp).toBeVisible();const field=page.locator('#s-warp-x');const start=Number(await field.inputValue());await field.fill(String(start+20));await field.press('Tab');
 await page.locator('[data-tool="move"]').click();await expect(warp).toBeHidden();await expect(page.locator('#s-x')).toHaveValue(String(start+20));
 assert.deepEqual(errors,[]);console.log('PASS one-pixel size control, live reshape persistence, document undo/redo and automatic Transform exit');
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
