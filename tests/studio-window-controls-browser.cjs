const {chromium,expect}=require('@playwright/test'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:960,height:720},deviceScaleFactor:1.5});
 await page.goto('http://127.0.0.1:4173/');
 await page.evaluate(async()=>{
  const {mountWindowControls}=await import('/src/window-controls.js');
  const root=document.documentElement;root.dataset.platform='win32';root.dataset.product='editor';
  const bar=document.querySelector('.chomp-titlebar');bar.querySelector('#editor-status').textContent='A very long artwork status '.repeat(30);
  let state={maximized:false,fullscreen:false,minimized:false},listener;window.actions=[];
  window.emitWindowState=value=>{state=value;listener(state);};
  mountWindowControls(bar,{getWindowState:()=>new Promise(resolve=>{window.resolveInitialWindowState=()=>resolve({maximized:false,fullscreen:false});}),onWindowState:fn=>{listener=fn;return()=>{};},windowAction:async action=>{window.actions.push(action);if(action==='maximize')state={...state,maximized:!state.maximized};listener(state);if(window.deferWindowAction){window.deferWindowAction=false;const old={...state};return new Promise(resolve=>{window.resolveWindowAction=()=>resolve(old);});}return state;}},'win32');
 });
 const bar=page.locator('.chomp-titlebar'),controls=bar.getByRole('group',{name:'Window controls'});
 await expect(controls).toBeVisible();await expect(bar).toHaveCSS('height','40px');
 await page.evaluate(()=>{window.emitWindowState({maximized:true,fullscreen:false});window.resolveInitialWindowState();});
 await expect(controls.getByRole('button',{name:'Restore window'})).toBeVisible();
 await page.evaluate(()=>window.emitWindowState({maximized:false,fullscreen:false}));
 for(const width of [960,1240,1600]){
  await page.setViewportSize({width,height:720});
  const b=await bar.boundingBox(),c=await controls.boundingBox(),status=await page.locator('#editor-status').boundingBox(),workspace=await page.locator('.app-shell').boundingBox();
  assert.ok(status.x+status.width<=c.x+1);assert.ok(c.x+c.width<=b.x+b.width);assert.ok(c.y+c.height<=workspace.y+1);
  assert.ok(await controls.evaluate(el=>[...el.querySelectorAll('button')].every(b=>getComputedStyle(b).webkitAppRegion==='no-drag')));
 }
 await controls.getByRole('button',{name:'Maximize window'}).click();await expect(controls.getByRole('button',{name:'Restore window'})).toBeVisible();
 await controls.getByRole('button',{name:'Restore window'}).click();await expect(controls.getByRole('button',{name:'Maximize window'})).toBeVisible();
 await page.evaluate(()=>{window.deferWindowAction=true;});
 await controls.getByRole('button',{name:'Maximize window'}).click();
 await expect(controls.getByRole('button',{name:'Restore window'})).toBeVisible();
 await page.evaluate(()=>{window.emitWindowState({maximized:false});window.resolveWindowAction();});
 await expect(controls.getByRole('button',{name:'Maximize window'})).toBeVisible();
 await page.evaluate(()=>window.emitWindowState({maximized:true}));await expect(controls.getByRole('button',{name:'Restore window'})).toBeVisible();
 await controls.getByRole('button',{name:'Minimize window'}).click();await controls.getByRole('button',{name:'Close window'}).click();
 assert.deepEqual(await page.evaluate(()=>window.actions),['maximize','maximize','maximize','minimize','close']);
 await page.mouse.move(20,70);await page.evaluate(()=>document.documentElement.dataset.theme='dark');await expect(controls.getByRole('button',{name:'Close window'})).toHaveCSS('color','rgb(245, 245, 248)');
 await page.evaluate(()=>document.documentElement.dataset.platform='darwin');await expect(bar).toBeHidden();
 console.log('PASS Windows caption layout, DPI geometry, actions, OS state sync, and Mac layout isolation');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
