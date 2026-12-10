const {_electron:electron,expect}=require('@playwright/test');
const assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const executable=process.env.CHOMP_TEST_EXECUTABLE;if(!executable)throw Error('Packaged application required.');
 const app=await electron.launch({executablePath:executable,args:[]});
 try{
  const page=await app.firstWindow();
  await expect(page.getByRole('button',{name:'Sign in with ID'})).toBeVisible({timeout:30000});
  const branded=page.getByRole('button',{name:'Sign in with ID'});
  await expect(branded).toHaveClass('id-signin-btn id-signin-btn--blue');
  await expect(branded.locator('img')).toHaveAttribute('src','id-logo-white.svg');
  await expect.poll(()=>branded.locator('img').evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
  await expect(branded).toHaveCSS('border-top-left-radius','999px');
  await expect(page.getByRole('button',{name:'Activate with a deed'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Activate with invitation key'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Check for updates'})).toBeVisible();
  await expect(page.locator('.brand h1')).toHaveText('Welcome to Chomp');
  await expect.poll(()=>page.locator('.app-icon').evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
  await expect(page.getByRole('button',{name:'Activate with a deed'})).toHaveCSS('border-top-left-radius','999px');
  await expect(page.locator('#studio-workspace')).toHaveCount(0);
  assert.equal(await page.evaluate(()=>typeof window.desktop),'undefined');
  await page.locator('#key').fill('invalid');
  await page.getByRole('button',{name:'Activate with invitation key'}).click();
  await expect(page.locator('#status')).toContainText('valid invitation key');
  await expect(page.locator('#key')).toHaveValue('invalid');
  await expect(page.locator('#status')).toHaveAttribute('data-kind','error');
  await expect(page.locator('#studio-workspace')).toHaveCount(0);
 }finally{await app.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
