const {chromium,expect}=require('@playwright/test'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.goto('http://127.0.0.1:4173/');await page.waitForSelector('#studio-workspace');
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=64;c.getContext('2d').fillRect(0,0,64,64);return c.toDataURL().split(',')[1];});
 await page.locator('#s-file').setInputFiles({name:'adjustments.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await expect(page.locator('#s-layer-type')).toHaveText('Image');
 await page.evaluate(()=>{document.documentElement.dataset.platform='darwin';});
 await page.locator('[data-toolbar-command="adjustments"]').click();
 const panel=page.locator('.studio-color-adjustments');await expect(panel).toBeVisible();
 const inspector=page.locator('.studio-inspector');const geometry=panel.locator('.studio-geometry-actions');
 for(const theme of ['light','dark'])for(const width of [200,240,300,360]){
  await inspector.evaluate((el,{theme,width})=>{document.documentElement.dataset.theme=theme;el.style.width=width+'px';},{theme,width});
  await expect(geometry).toBeVisible();
  const result=await panel.evaluate(el=>{
   const rect=node=>node.getBoundingClientRect(),p=rect(el),g=el.querySelector('.studio-geometry-actions'),buttons=[...g.querySelectorAll('button:not([hidden])')],status=rect(g.querySelector('p'));
   const overflow=[...el.querySelectorAll('.extras-body button,.extras-body input,.extras-body select,.extras-body output,.extras-body summary')].filter(n=>{if(!n.getClientRects().length)return false;const r=rect(n);return r.left<p.left-1||r.right>p.right+1||n.tagName==='BUTTON'&&(n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1);}).map(n=>n.id||n.textContent);
   const aligned=[...el.querySelectorAll('#s-adjust-fields summary')].every(n=>{const title=rect(n.querySelector('.studio-adjust-section-name')),auto=n.querySelector('button'),toggle=rect(n.querySelector('input'));return auto?title.right<=rect(auto).left+1&&rect(auto).right<=toggle.left+1:title.right<=toggle.left+1;});
   return {overflow,aligned,widths:buttons.map(b=>rect(b).width),panelWidth:p.width,vertical:rect(buttons[0]).bottom<=rect(buttons[1]).top&&rect(buttons[1]).bottom<=status.top};
  });
  assert.deepEqual(result.overflow,[],theme+' '+width+'px clipped adjustments: '+JSON.stringify(result));assert.ok(result.aligned&&result.vertical&&result.widths.every(w=>w>100),'Geometry and headers: '+JSON.stringify(result));
 }
 const field=panel.locator('[data-adjust-key="lightAngle"] input[type=range]');await field.focus();await field.press('ArrowRight');const value=await field.inputValue();await expect(panel.locator('[data-adjust-key="lightAngle"] input[type=number]')).toHaveValue(value);
 console.log('PASS actual Color Adjustments layout, geometry actions, headers and live light slider');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
