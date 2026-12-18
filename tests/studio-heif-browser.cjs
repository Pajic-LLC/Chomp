const {chromium,expect}=require('@playwright/test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHOMP_TEST_CHROMIUM?{executablePath:process.env.CHOMP_TEST_CHROMIUM}:{})});
 try {
  const page=await browser.newPage();page.setDefaultTimeout(12000);page.on('pageerror',err=>console.error('Renderer error:',err.message));page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text())});
  await page.goto(process.env.CHOMP_TEST_URL||'http://127.0.0.1:4173/');
  const file=path.join(__dirname,'fixtures','heif','red-blue.heic'),bytes=fs.readFileSync(file);
  assert.equal(bytes.toString('ascii',4,8),'ftyp');assert.match(bytes.toString('ascii',8,12),/heic/);
  await expect(page.locator('#s-file')).toHaveAttribute('accept',/\.heic,.heif/);
  const chooser=page.waitForEvent('filechooser');await page.locator('[data-welcome="open"]').click();await (await chooser).setFiles(file);
  await expect(page.locator('#s-canvas-info')).toHaveText('96 × 48 px');await expect(page.locator('#s-layer-type')).toHaveText('Image');
  const colors=await page.locator('canvas[aria-label="Artwork canvas"]').evaluate(c=>[16,80].map(x=>Array.from(c.getContext('2d').getImageData(x,24,1,1).data)));
  assert.ok(colors[0][0]>180&&colors[0][2]<60&&colors[1][2]>180&&colors[1][0]<60&&colors.every(c=>c[3]===255),JSON.stringify(colors));
  const rows=page.locator('#s-layers .studio-layer-row');const before=await rows.count();
  await page.locator('#studio-workspace').evaluate((el,arr)=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(arr)],'Dropped.HEIF',{type:'image/heif'}));el.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));},Array.from(bytes));
  await expect(rows).toHaveCount(before+1);await expect(page.locator('#s-layers')).toContainText('Dropped.HEIF');
  await page.locator('#s-file').setInputFiles({name:'broken.heic',mimeType:'image/heic',buffer:Buffer.from('not an image')});
  await expect(page.locator('#s-status')).toContainText(/HEIC|HEIF/);await expect(rows).toHaveCount(before+1);
  console.log('PASS genuine HEVC picker open, red/blue pixels, HEIF drop as layer, and invalid input preserves document');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
