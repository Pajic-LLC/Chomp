const {chromium,expect}=require('@playwright/test'),assert=require('node:assert/strict');const {defaults}=require('../electron/preferences.cjs');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.addInitScript(p=>{let prefs={...p,theme:'system'};window.desktop={getAppearance:async()=>({platform:'win32',dark:false}),onAppearance:()=>{},getPreferences:async()=>prefs,setPreference:async(k,v)=>(prefs={...prefs,[k]:v}),getBrandIcon:async()=>null,getUpdateState:async()=>({version:'3.0.0-beta.8',channel:'beta',mode:'unavailable',status:'unavailable'}),getAuthorizationStatus:async()=>({active:true}),onOpenSettings:()=>{},onUpdateStatus:()=>{},studioDirty:async()=>{},studioMenuState:async()=>{},studioReadClipboard:async()=>window.testClipboard||null};},defaults);
 await page.goto('http://127.0.0.1:4173/');await page.waitForSelector('#studio-workspace');
 const workspace=page.locator('#studio-workspace');
 await page.evaluate(()=>{function image(w,h,color){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,w,h);return Uint8Array.from(atob(c.toDataURL().split(',')[1]),v=>v.charCodeAt(0));}
  window.testClipboard={fileImage:{bytes:image(80,48,'#f00'),type:'image/png',name:'Actual photo.png'},png:image(16,16,'#888'),formats:['public.file-url','image/png']};});
 const paste=()=>workspace.evaluate(el=>{el.focus();el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:new DataTransfer(),bubbles:true,cancelable:true}));});
 await paste();await expect(page.locator('#s-layer-type')).toHaveText('Image');await expect(page.locator('#s-canvas-info')).toHaveText('80 × 48 px');await expect(page.locator('#s-layers')).toContainText('Actual photo.png');
 const layers=page.locator('#s-layers .studio-layer-row'),before=await layers.count();
 await page.evaluate(()=>{window.testClipboard={fileError:'The copied artwork file is unavailable.',png:window.testClipboard.png,formats:['public.file-url','image/png']};});
 await paste();await expect(page.locator('#s-status')).toContainText('copied artwork file is unavailable');await expect(layers).toHaveCount(before);
 console.log('PASS source PNG dimensions and filename, icon suppressed on missing file');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
