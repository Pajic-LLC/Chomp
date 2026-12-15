const { app, BrowserWindow, dialog, ipcMain, protocol, net, shell, session, nativeTheme, Menu, clipboard, ClipboardItem, nativeImage, Notification } = require('electron');
const {aboutLink,readAboutDocument}=require('./about.cjs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {createEditorUpdater:createUpdateService}=require('./editor-updater.cjs');
const {createDeedsActivation,showActivationWindow}=require('./deeds-activation.cjs');
const {acknowledgeUpdateHealth}=require('./update-health.cjs');
let deedsActivation=null,activationWindowTransition=false;
const {resolveChannel,defaultChannel}=require('./editor-releases.cjs');
app.setName('Chomp');
app.setPath('userData',path.join(app.getPath('appData'),'Chomp Editor 3'));
const {createMacGlass}=require('./mac-glass.cjs');
let macGlass=null,glassActive=false;
const {createFeedbackService}=require('./feedback.cjs');
const {defaults,loadOptions,validateOption}=require('./preferences.cjs');
protocol.registerSchemesAsPrivileged([{ scheme: 'chomp', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
let win;
let updates;
const {registerEditorHandlers}=require('./editor-service.cjs');
const {registerEditorMetadata}=require('./editor-metadata.cjs');
const operations={writes:0};
let themePreference = 'system';
let preferences = { ...defaults,updateChannel:defaultChannel(app.getVersion()),editorUpdaterVersion:1 };
let studioDirty=false,notifiedVersion=null,updateNotification=null;
function confirmEditorQuit(){return !studioDirty||dialog.showMessageBoxSync(win,{type:'warning',buttons:['Keep editing','Quit and keep recovery'],defaultId:0,cancelId:0,message:'You have unsaved changes.',detail:'The most recent completed autosave is kept for recovery. Save your document first to preserve every edit.'})===1;}
const studioMenuCatalog=require('./studio-menu.json');const studioLayoutCommands=['focus','layers-toggle','tools-toggle','tabs-toggle','zoom-bar-toggle','shortcuts-toggle'];let studioMenuState={active:false};const startMenuCommands=new Set(['new','open','project-open','project-recovery','settings','paste-artwork','paste-layer','new-from-clipboard']);
function refreshStudioMenu(){if(process.platform!=='darwin')return;const items=Menu.getApplicationMenu();if(!items)return;for(const group of studioMenuCatalog)for(const [id,,requires] of group.items){const item=items.getMenuItemById('studio-'+id);if(item&&studioLayoutCommands.includes(id))item.checked=!!studioMenuState['checked-'+id];if(item&&id==='new-from-clipboard')item.visible=!!studioMenuState.clipboardArtwork;if(item&&studioMenuState.groupAppearance&&['adjustments','curves','selective','effects'].includes(id)){item.enabled=!!studioMenuState.active&&!!studioMenuState.document;continue;}if(item)item.enabled=!!studioMenuState.active&&(studioMenuState.document||startMenuCommands.has(id))&&(!requires||!!studioMenuState[requires])&&(!studioMenuState.range||!['layer','unlocked','photo','warpable','vector','text','path','shape','clip','raster','selection'].includes(requires)||['hide','lock','duplicate','transform-layer',...(studioMenuState.groupSelected?['rename-layer','layer-top','layer-bottom','up','down','copy-layer','cut-layer']:[])].includes(id))&&(id!=='undo'||studioMenuState.undo)&&(id!=='redo'||studioMenuState.redo)&&(id!=='paste-layer'||studioMenuState.paste);}}
const preferencePath=()=>path.join(app.getPath('userData'),'preferences.json');
let preferenceWrites=Promise.resolve();
function persistPreferences(){
  const contents=JSON.stringify({...preferences,theme:themePreference});
  preferenceWrites=preferenceWrites.catch(()=>{}).then(()=>fs.writeFile(preferencePath(),contents));
  return preferenceWrites;
}
const themeState = () => ({ preference: themePreference, dark: nativeTheme.shouldUseDarkColors, platform: process.platform, glass:glassActive?'native':'opaque',glassPreferences:{mode:preferences.studioGlassMode,opacity:preferences.studioGlassOpacity,blur:preferences.studioGlassBlur,tint:preferences.studioGlassTint,reflections:preferences.studioGlassReflections} });
function updateTheme() {
  if (!win || win.isDestroyed()) return;
  const dark = nativeTheme.shouldUseDarkColors;
  glassActive=macGlass?.apply(win)===true;if(!glassActive){macGlass?.setPanels(win,null);macGlass?.setSliders(win,null);macGlass?.setControls(win,null);}win.setBackgroundColor(glassActive?'#00000000':dark ? '#101e25' : '#f1f8f7');
  win.webContents.send('theme-changed', themeState());
}
function handle(name, fn) {
  ipcMain.handle(name, async (event, ...args) => {
    if (!win || win.isDestroyed() || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame || !event.senderFrame.url.startsWith('chomp://app/')) throw new Error('Unauthorized request.');
    if (name.startsWith('studio-') || name.startsWith('editor-metadata-')) {
      const recoverySafe=new Set(['studio-save','studio-save-project','studio-autosave','studio-clear-autosave','studio-dirty','studio-menu-state']);
      if (!deedsActivation?.authorized()&&!recoverySafe.has(name)) throw new Error('Chomp access expired. Save your work and reactivate.');
    }
    return fn(...args);
  });
}
function registerLocalProtocol(){
  // Read only the trusted, packaged renderer. Explicit MIME avoids file://
  // fetch failures under custom schemes and keeps ES modules and WASM valid.
  const base=path.join(__dirname,'..','dist');
  const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.wasm':'application/wasm','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.woff':'font/woff'};
  protocol.handle('chomp',async request=>{
    try{
      const url=new URL(request.url);
      if(url.host!=='app'||!['GET','HEAD'].includes(request.method))return new Response('',{status:403});
      const file=path.resolve(base,'.'+decodeURIComponent(url.pathname));
      if(!file.startsWith(base+path.sep))return new Response('',{status:403});
      const bytes=await fs.readFile(file);
      return new Response(request.method==='HEAD'?null:new Uint8Array(bytes),{headers:{'Content-Type':mime[path.extname(file).toLowerCase()]||'application/octet-stream','X-Content-Type-Options':'nosniff'}});
    }catch(error){console.error('Renderer resource:',error.code||error.message);return new Response('',{status:404});}
  });
}
app.whenReady().then(async () => {
  try { const saved = JSON.parse(await fs.readFile(path.join(app.getPath('userData'), 'preferences.json'), 'utf8')); if (['system', 'light', 'dark'].includes(saved.theme)) themePreference = saved.theme; Object.assign(preferences,loadOptions(saved)); preferences.updateChannel=resolveChannel(app.getVersion(),saved); } catch {}
  await persistPreferences().catch(error=>console.warn('Preferences migration:',error.message));
  nativeTheme.themeSource = themePreference;
  nativeTheme.on('updated', updateTheme);
  registerLocalProtocol();
  const localFontsAllowed=(wc,permission,url)=>permission==='local-fonts'&&wc===win?.webContents&&typeof url==='string'&&(url==='chomp://app'||url.startsWith('chomp://app/'));
  session.defaultSession.setPermissionRequestHandler((wc,permission,callback,details)=>callback(details?.isMainFrame===true&&localFontsAllowed(wc,permission,details.requestingUrl)));
  session.defaultSession.setPermissionCheckHandler((wc,permission,origin,details)=>details?.isMainFrame===true&&localFontsAllowed(wc,permission,details.requestingUrl||origin));
  updates = createUpdateService({
    send: state => {
      if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('update-status', state);
      const item=Menu.getApplicationMenu()?.getMenuItemById('chomp-updates');if(item)item.label=state.status==='available'||state.status==='ready'?'Update available — '+state.availableVersion+'…':'Check for Updates…';
      if(state.status==='available'&&state.availableVersion!==notifiedVersion){notifiedVersion=state.availableVersion;if(Notification.isSupported()&&!process.env.CI)try{updateNotification=new Notification({title:'Chomp update available',body:'Chomp '+state.availableVersion+' is ready to download.'});updateNotification.on('click',()=>{if(win&&!win.isDestroyed()){win.show();win.focus();win.webContents.send('open-settings','updates');}});updateNotification.show();}catch(error){console.warn('Update notification:',error.message);}}
    },
    initialChannel:preferences.updateChannel,
    requestRestart: () => {if(operations.writes)throw Error('Finish the active file operation before restarting.');return confirmEditorQuit();},
    quitForUpdate: () => app.exit(0)
  });
  handle('get-authorization-status',()=>deedsActivation?.authorizationDetails()||{active:false,kind:'none',expiresAt:null,verifiedAt:null});
  handle('renew-account-license',async()=>{if(!deedsActivation)throw Error('Activation unavailable.');await deedsActivation.renewAccount();deedsActivation.warned=false;return deedsActivation.authorizationDetails();});
  handle('open-purchase-account',()=>shell.openExternal('https://id.pajic.it/id/dashboard/#purchases'));
  handle('get-update-state', () => updates.getState());
  handle('check-for-updates', () => updates.check());
  handle('download-update', () => updates.download());
  handle('install-update', () => updates.install());
  handle('download-split-products',ids=>updates.downloadSplit(ids));
  handle('open-split-product',id=>updates.openSplitProduct(id));
  handle('skip-split-update',()=>updates.skipSplit());
  handle('set-product-track',value=>updates.setProductTrack(value));
  handle('get-appearance', () => themeState());
  const windowsState=()=>({maximized:win.isMaximized(),fullscreen:win.isFullScreen(),minimized:win.isMinimized()});
  handle('window-state',()=>{if(process.platform!=='win32')throw Error('Windows controls unavailable.');return windowsState();});
  handle('window-action',action=>{if(process.platform!=='win32')throw Error('Windows controls unavailable.');if(action==='minimize')win.minimize();else if(action==='maximize'){if(win.isFullScreen())win.setFullScreen(false);else if(win.isMaximized())win.unmaximize();else if(win.isMaximizable())win.maximize();}else if(action==='close'){const current=win;setImmediate(()=>{if(!current.isDestroyed())current.close();});}else throw Error('Invalid window action.');return windowsState();});
  handle('get-brand-icon',async()=>{if(process.platform!=='darwin')return null;const filename=app.isPackaged?path.join(process.resourcesPath,'mac-brand','chompicon.png'):path.join(app.getAppPath(),'assets','chompicon.png');try{const image=nativeImage.createFromBuffer(await fs.readFile(filename));return image.isEmpty()?null:image.toDataURL();}catch{return null;}});
  handle('set-appearance', async theme => {
    if (!['system', 'light', 'dark'].includes(theme)) throw new Error('Invalid theme.');
    themePreference = theme; nativeTheme.themeSource = theme;
    await persistPreferences();
    updateTheme(); return themeState();
  });
  handle('about-document',key=>readAboutDocument(app.getAppPath(),process.resourcesPath||app.getAppPath(),key));
  handle('about-link',key=>shell.openExternal(aboutLink(key,app.getVersion())));
  handle('get-preferences',()=>({...preferences,theme:themePreference,version:app.getVersion()}));
  handle('set-update-channel',async value=>{const state=updates.setChannel(value);preferences.updateChannel=state.channel;await persistPreferences();return state;});
  const submitFeedback=createFeedbackService({info:{version:app.getVersion(),platform:process.platform,arch:process.arch}});
  handle('send-feedback',submitFeedback);
  handle('set-preference',async (key,value)=>{preferences[key]=validateOption(key,value);await persistPreferences();if(key.startsWith('studioGlass')){if(key==='studioGlassMode'){macGlass?.setPanels(win,null);macGlass?.setControls(win,null);macGlass?.setSliders(win,null);}updateTheme();}if(key==='autoUpdateChecks'){updates.dispose();if(value)updates.start();}return {...preferences,theme:themePreference,version:app.getVersion()};});
  handle('studio-dirty',value=>{studioDirty=value===true;});
  handle('studio-menu-state',value=>{studioMenuState=Object.fromEntries(['active','document','layer','unlocked','photo','warpable','vector','text','path','shape','group','groupSelected','groupAppearance','range','groupable','mergeable','deletable','rasterizable','booleanable','clip','raster','selection','artwork','undo','redo','paste','clipboardArtwork','subject',...studioLayoutCommands.map(id=>'checked-'+id)].map(key=>[key,value?.[key]===true]));refreshStudioMenu();});
  const nativeControlAction=(id,value,phase)=>{if(win&&!win.isDestroyed()&&!win.webContents.isDestroyed())win.webContents.send('native-control-action',{id,value,phase});};
  handle('studio-context-menu',payload=>{if(process.platform!=='darwin')throw Error('Native menu unavailable');return require('./editor-context-menu.cjs').popupEditorMenu(Menu,win,payload);});
  handle('studio-native-controls',payload=>{if(!glassActive||!payload){macGlass?.setControls(win,null);return [];}return macGlass?.setControls(win,{...payload,systemNative:preferences.studioGlassMode==='system'},nativeControlAction)||[];});
  const nativeSliderAction=(id,value,phase)=>{if(win&&!win.isDestroyed()&&!win.webContents.isDestroyed())win.webContents.send('native-slider-action',{id,value,phase});};
  handle('studio-native-sliders',payload=>{if(!glassActive||!payload||!win?.isFocused()){macGlass?.setSliders(win,null);return false;}return macGlass?.setSliders(win,{...payload,systemNative:preferences.studioGlassMode==='system'},nativeSliderAction)===true;});
  handle('studio-glass-panels',payload=>{if(!glassActive||!payload||preferences.studioGlassMode==='custom'){macGlass?.setPanels(win,null);return false;}return macGlass?.setPanels(win,{...payload,systemNative:preferences.studioGlassMode==='system'})===true;});
  handle('studio-color-loupe',payload=>{if(!glassActive||!win?.isFocused()){macGlass?.setLoupe(win,null);return false;}return macGlass?.setLoupe(win,payload)===true;});
  const editorRecovery=registerEditorHandlers(handle,{dialog,clipboard,ClipboardItem,nativeImage,getWindow:()=>win,operations,isBusy:()=>false});
  registerEditorMetadata(handle,{dialog,getWindow:()=>win,operations,isBusy:()=>false});
  function createWindow() {
    if (!deedsActivation?.authorized()) throw new Error('Activation required.');
    const dark = nativeTheme.shouldUseDarkColors;
    macGlass=createMacGlass({app});glassActive=false;
    win = new BrowserWindow({ width: 1240, height: 940, minWidth: 960, minHeight: 720, backgroundColor: dark ? '#101e25' : '#f1f8f7', ...(macGlass.supported?{transparent:true}:{}), title: 'Chomp', ...(process.platform!=='darwin'?{icon:path.join(app.getAppPath(),'dist','icon.png')}:{}), ...(process.platform==='win32'?{frame:false,thickFrame:true}:process.platform==='darwin'?{titleBarStyle:'hiddenInset'}:{titleBarStyle:'hidden',titleBarOverlay:{color:dark?'#10242c':'#e9f6f2',symbolColor:dark?'#d8f6ed':'#164e4d',height:32}}), autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true } });
    if(process.platform==='win32'){const current=win;const sendState=()=>{if(!current.isDestroyed()&&!current.webContents.isDestroyed())current.webContents.send('window-state-changed',{maximized:current.isMaximized(),fullscreen:current.isFullScreen(),minimized:current.isMinimized()});};for(const event of ['maximize','unmaximize','minimize','restore','enter-full-screen','leave-full-screen'])current.on(event,sendState);}
    // Let macOS use the native Icon Composer asset in the packaged app.
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', event => event.preventDefault());
    let closing=false,closeApproved=false;win.on('close',event=>{if(closeApproved)return;if(operations.writes||updates?.getState().status==='installing'||closing){event.preventDefault();return;}if(!studioDirty)return;const choice=dialog.showMessageBoxSync(win,{type:'warning',buttons:['Keep editing','Discard and quit','Quit and keep recovery'],defaultId:0,cancelId:0,message:'You have unsaved changes.',detail:'Discard removes recovery checkpoints for the open projects. Keep recovery retains the most recent completed autosave.'});if(choice===0){event.preventDefault();return;}if(choice===2){studioDirty=false;return;}event.preventDefault();closing=true;const current=win;editorRecovery.discardSessionRecovery().then(()=>{studioDirty=false;closeApproved=true;if(!current.isDestroyed())current.close();editorRecovery.resetSession();}).catch(e=>{closing=false;dialog.showErrorBox('Could not discard recovery data',e.message);});});
    win.webContents.on('did-fail-load',(_event,code,description,url,main)=>{if(main)console.error('Editor renderer load failed:',code,description,url);});
    win.loadURL('chomp://app/index.html').catch(error=>console.error('Editor renderer navigation:',error.message));
    win.webContents.once('did-finish-load', () => {acknowledgeUpdateHealth().catch(()=>{});if(macGlass.supported){win.setWindowButtonVisibility(true);updateTheme();}win.webContents.send('update-status', updates.getState());});
    win.on('focus',()=>{if(macGlass.supported)updateTheme();});win.on('blur',()=>{macGlass?.setLoupe(win,null);macGlass?.setSliders(win,null);win.webContents.send('native-sliders-reset');});win.on('resize',()=>macGlass?.setLoupe(win,null));
  }
  if(process.platform==='darwin'){
    const application={label:app.name,submenu:[{label:'About Chomp',click:()=>win?.webContents.send('open-settings','about')},{type:'separator'},{id:'chomp-settings',label:'Settings…',accelerator:'Cmd+,',click:()=>win?.webContents.send('open-settings','general')},{label:'License & Account…',click:()=>win?.webContents.send('open-settings','about')},{id:'chomp-updates',label:'Check for Updates…',click:()=>{win?.webContents.send('open-settings','updates');updates.check().catch(error=>console.error('Update check:',error));}},{type:'separator'},{role:'hide'},{role:'hideOthers'},{role:'unhide'},{type:'separator'},{role:'quit'}]};
    const accelerators={'new':'Cmd+N','new-from-clipboard':'Option+N','new-empty-layer':'Cmd+Shift+N','duplicate':'Cmd+J','image-size':'Cmd+Option+I','open':'Cmd+O','project-save':'Cmd+S','project-save-as':'Cmd+Shift+S','export':'Cmd+Shift+E','adjustments':'Cmd+Option+A','gradient-fill':'Cmd+Option+G','next-tab':'Ctrl+Tab','previous-tab':'Ctrl+Shift+Tab','transform-layer':'Cmd+T','canvas-only':'Cmd+Shift+F','toggle-rulers':'Cmd+R','group-range':'Cmd+G','ungroup':'Cmd+Shift+G'};
    const commandItem=([id,label])=>({id:'studio-'+id,label,enabled:false,...(id==='new-from-clipboard'?{visible:false}:{}),...(studioLayoutCommands.includes(id)?{type:'checkbox',checked:false}:{}),...(accelerators[id]?{accelerator:accelerators[id]}:{}),click:()=>{if(win&&!win.isDestroyed())win.webContents.send('studio-command',id);}});
    const categories={View:[['Rulers & Guides',['toggle-rulers','toggle-guides','guide-horizontal','guide-vertical','lock-guides','clear-guides','snap-guides']],['Pixel Grid',['toggle-pixel-grid','snap-pixel-grid']]],Effects:[['Blur',['gaussian','box','motion','spin','zoom','lens','tilt','surface','median'].map(k=>'effect-'+k)],['Noise',['uniformNoise','gaussianNoise','colorNoise','saltPepper','speckle','grain','denoise'].map(k=>'effect-'+k)],['Distort',['bulge','pinch','twirl','ripple','bend'].map(k=>'effect-'+k)],['Detail & Light',['highPass','clarity','bloom','sharpen'].map(k=>'effect-'+k)]],Format:[['Transform',['transform-layer','perspective-warp','mesh-warp','liquify','reset-liquify','reset-warp','rotate','flipx','flipy']],['Text',['edit-text','text-auto-width','text-fixed-width','text-track-circle','text-track-arc','text-track-wave','text-track-custom','text-straight','text-outline']],['Combine Shapes',['boolean-union','boolean-subtract','boolean-intersect','boolean-xor']],['Layer Styles',['layer-style','reset-style']]]};
    const studioMenus=studioMenuCatalog.map(group=>{const cats=categories[group.label]||[],used=new Set(cats.flatMap(([,ids])=>ids));return {label:group.label,submenu:[...(group.label==='Edit'?[{role:'cut'},{role:'copy'},{role:'paste'},{type:'separator'}]:[]),...group.items.filter(([id])=>!used.has(id)&&id!=='settings').map(commandItem),...cats.map(([label,ids])=>({label,submenu:group.items.filter(([id])=>ids.includes(id)).map(commandItem)}))]};});

    const appearance={label:'Appearance',submenu:['system','light','dark'].map(theme=>({label:theme[0].toUpperCase()+theme.slice(1),type:'radio',checked:themePreference===theme,click:async()=>{themePreference=theme;nativeTheme.themeSource=theme;await persistPreferences();updateTheme();}}))};
    Menu.setApplicationMenu(Menu.buildFromTemplate([application,...studioMenus,appearance,{role:'windowMenu'}]));refreshStudioMenu();
  }else Menu.setApplicationMenu(null);
  deedsActivation=createDeedsActivation({app,openExternal:url=>shell.openExternal(url),resourceRoot:app.isPackaged?process.resourcesPath:path.join(app.getAppPath(),'build')});
  let opening=false;
  async function openAuthorizedEditor(){
    if(opening||win&&!win.isDestroyed())return;
    opening=true;activationWindowTransition=true;
    try{
      if(!await deedsActivation.startup()){
        const accepted=await showActivationWindow({BrowserWindow,ipcMain,activation:deedsActivation,updates,dialog});
        if(!accepted||!deedsActivation.authorized()){app.quit();return;}
      }
      createWindow();
    }catch{dialog.showErrorBox('Chomp activation','The activation service or installation is unavailable. Reinstall an official signed copy or contact support.');app.quit();}
    finally{opening=false;activationWindowTransition=false;}
  }
  await openAuthorizedEditor();
  if(preferences.autoUpdateChecks)updates.start();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) openAuthorizedEditor(); });
  // Never destroy an unsaved document on expiry. Save/recovery remains available;
  // warn and require reactivation before another editor session.
  let licenseCheckBusy=false,renewalNoticeFor=0;
  const licenseTimer=setInterval(async()=>{
    if(licenseCheckBusy||!win||win.isDestroyed())return;
    licenseCheckBusy=true;
    try{
      await deedsActivation.refreshIfDue();
      const status=deedsActivation.authorizationDetails();
      const account=status.kind==='account-license';
      if(account&&deedsActivation.accountRenewalDue()&&renewalNoticeFor!==status.expiresAt){
        renewalNoticeFor=status.expiresAt;
        const result=await dialog.showMessageBox(win,{type:status.active?'info':'warning',message:status.active?'Renew your Chomp access':'Your Chomp access has expired.',detail:'Sign in to ID to renew access on this computer. Your purchase remains yours; no additional payment is needed. You can save your work even if access expires.',buttons:['Renew access','Later'],defaultId:0,cancelId:1,noLink:true});
        if(result.response===0)try{await deedsActivation.renewAccount();deedsActivation.warned=false;}catch(error){if(win&&!win.isDestroyed())dialog.showMessageBox(win,{type:'warning',message:'Renewal could not be completed.',detail:error.message+' You can retry in Settings → About.'});}
      }else if(!status.active&&!deedsActivation.warned&&!account){deedsActivation.warned=true;await dialog.showMessageBox(win,{type:'warning',message:'Your Chomp access has expired.',detail:'Save your work and restart Chomp to renew access. Existing documents are not deleted.'});}
    }catch(error){console.warn('License verification unavailable');}finally{licenseCheckBusy=false;}
  },60_000);licenseTimer.unref();
  app.once('before-quit',()=>clearInterval(licenseTimer));
});
app.on('before-quit', () => {updates?.dispose();});
app.on('window-all-closed', () => { if (process.platform !== 'darwin'&&!activationWindowTransition) app.quit(); });
