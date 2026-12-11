const {chromium,expect}=require('@playwright/test'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(20000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:4173/');
 await page.waitForSelector('#studio-workspace');
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d');ctx.fillStyle='#ff0000';ctx.fillRect(0,0,64,64);return c.toDataURL().split(',')[1];});
 await page.locator('#s-file').setInputFiles({name:'red.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await expect(page.locator('#s-layer-type')).toHaveText('Image');
 const slider=page.locator('#s-opacity');await slider.scrollIntoViewIfNeeded();const box=await slider.boundingBox();
 assert.ok(box&&box.width>10);
 const alpha=()=>page.evaluate(()=>document.querySelector('canvas[aria-label="Artwork canvas"]').getContext('2d').getImageData(30,30,1,1).data[3]);
 assert.equal(await alpha(),255);
 const hit=await page.evaluate(({x,y})=>{const el=document.elementFromPoint(x,y);return {id:el?.id,tag:el?.tagName};},{x:box.x+box.width*.5,y:box.y+box.height/2});console.log('Opacity slider hit target',hit);assert.equal(hit.id,'s-opacity');await page.mouse.move(box.x+box.width-8,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width*.35,box.y+box.height/2,{steps:8});console.log('Opacity value during drag',await slider.inputValue());
 await expect.poll(alpha).toBeLessThan(180);assert.ok(await alpha()>0);await page.mouse.up();
 await page.locator('#s-undo').click();await expect.poll(alpha).toBe(255);
 await page.locator('#s-redo').click();await expect.poll(alpha).toBeLessThan(180);
 console.log('PASS opacity changes before mouseup; one undo restores original');
 await page.locator('#s-undo').click();await expect.poll(alpha).toBe(255);
 await page.locator('[data-tool="select"]').first().click();
 const art=page.locator('canvas[aria-label="Artwork canvas"]'),rect=await art.boundingBox();
 await page.mouse.move(rect.x+rect.width*.15,rect.y+rect.height*.15);await page.mouse.down();await page.mouse.move(rect.x+rect.width*.55,rect.y+rect.height*.55,{steps:10});await page.mouse.up();
 await page.keyboard.press('Control+t');
 const bar=page.locator('.studio-warp-bar');await expect(bar).toBeVisible();await expect(page.locator('#s-warp-scope')).toHaveText('Selected pixels');
 await page.locator('#s-warp-mode').selectOption('mesh');await page.locator('#s-warp-preset').selectOption('arc');await bar.locator('[data-cancel]').click();
 await expect(bar).toBeHidden();await expect.poll(alpha).toBe(255);
 console.log('PASS selected pixels enter mesh warp; Cancel preserves original artwork');
 const result=await page.evaluate(async()=>{
 const {createStudioRenderer}=await import('/src/studio-renderer.js'),{createHistoryStore,hydrateSnapshot}=await import('/src/studio-history-store.js');
 const make=()=>{const c=document.createElement('canvas');c.width=300;c.height=240;return c;};
 const source=make();source.getContext('2d').fillRect(0,0,300,240);
 const layers=[{type:'rect',x:10,y:12,w:270,h:210,color:'#ee5500',opacity:1,mask:[{size:.12,points:[[.1,.5],[.9,.5]],circular:true,hardness:75,restore:false}],layerStyle:{outline:3,outlineColor:'#ffffff',shadow:50,shadowBlur:6,shadowX:5,shadowY:5,shadowColor:'#000000'}},{type:'ellipse',x:100,y:50,w:110,h:160,opacity:.8,color:'#0088ee',clipToBelow:true}];
 const a=make(),b=make();createStudioRenderer({canvas:a,getImage:()=>source,tileThreshold:Infinity}).renderComposition(layers);
 createStudioRenderer({canvas:b,getImage:()=>source,tileThreshold:0,tileEdge:64}).renderComposition(layers);
 const x=a.getContext('2d').getImageData(0,0,300,240).data,y=b.getContext('2d').getImageData(0,0,300,240).data;let differences=0,max=0;for(let i=0;i<x.length;i++){const d=Math.abs(x[i]-y[i]);if(d>4)differences++;max=Math.max(d,max);}
 const store=createHistoryStore(),entry=await store.archive(source),images=new Map([[1,entry]]);await hydrateSnapshot(images,new Set([1]),store);const bitmap=images.get(1);const c=make();c.getContext('2d').drawImage(bitmap,0,0);const rgba=Array.from(c.getContext('2d').getImageData(20,20,1,1).data);bitmap.close();
 return {differences,max,rgba};
 });
 assert.ok(result.differences<500,JSON.stringify(result));assert.deepEqual(result.rgba,[0,0,0,255]);assert.deepEqual(errors,[]);console.log('PASS tiled rendering and actual IndexedDB archive roundtrip',result);
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
