'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const {randomBytes,createPublicKey,createHash}=require('node:crypto');
const {signInWithID}=require('./deeds-id.cjs');
const {createRetailActivation,validateRetailEndpoint}=require('./deeds-retail.cjs');
const KEY=/^[A-Za-z0-9_-]{43}$/;
const PIN=/^[0-9a-f]{32}$/;
const HEX=/^[0-9a-f]+$/;
const ASSET='us.pajic.chomp';
function parseKey(value){
  const code=typeof value==='string'?value.trim():'';
  if(!KEY.test(code)||Buffer.from(code,'base64url').toString('base64url')!==code)throw Error('Enter a valid invitation key.');
  return code;
}
function issuerPin(key){
  const jwk=key.export({format:'jwk'});
  if(jwk.kty!=='EC'||jwk.crv!=='P-256')throw Error('Invalid issuer root.');
  const x=Buffer.from(jwk.x,'base64url'),y=Buffer.from(jwk.y,'base64url');
  if(x.length!==32||y.length!==32)throw Error('Invalid issuer root.');
  const cose=Buffer.concat([Buffer.from('a401022001215820','hex'),x,Buffer.from('225820','hex'),y]);
  return createHash('sha256').update(Buffer.from('DADE1-ISSUER\0','ascii')).update(cose).digest('hex').slice(0,32);
}
function validateConfig(value){
  if(!value||!PIN.test(value.issuer)||typeof value.root!=='string'||value.root.length>16384)throw Error('Activation configuration missing.');
  const root=Buffer.from(value.root,'hex');
  if(root.toString('hex')!==value.root)throw Error('Invalid issuer root.');
  const key=createPublicKey(root);
  if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1'||issuerPin(key)!==value.issuer)throw Error('Issuer root does not match its trust pin.');
  const url=new URL(value.endpoint);
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw Error('Invalid activation service.');
  const idClientId=value.id_client_id;
  if(idClientId!==undefined&&(typeof idClientId!=='string'||!/^[A-Za-z0-9_-]{1,200}$/.test(idClientId)))throw Error('Invalid ID configuration.');
  const retailEndpoint=value.retail_endpoint===undefined?null:validateRetailEndpoint(value.retail_endpoint,url.origin);
  return {issuer:value.issuer,root:value.root,endpoint:url.origin,idClientId,retailEndpoint};
}
async function atomic(file,content){
  await fs.mkdir(path.dirname(file),{recursive:true});
  const tmp=file+'.'+randomBytes(12).toString('hex')+'.tmp';
  try{await fs.writeFile(tmp,content,{flag:'wx',mode:0o600});await fs.rename(tmp,file);}
  finally{await fs.rm(tmp,{force:true}).catch(()=>{});}
}
function helper(executable,request){
  return new Promise((resolve,reject)=>{
    const child=spawn(executable,[],{stdio:['pipe','pipe','ignore'],windowsHide:true,shell:false});
    let bytes=0;const chunks=[];let settled=false;
    const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timeout);error?reject(error):resolve(value);};
    const timeout=setTimeout(()=>{child.kill();finish(Error('Native activation timed out.'));},45_000);
    child.on('error',()=>finish(Error('Native activation unavailable.')));
    child.stdin.on('error',()=>finish(Error('Native activation unavailable.')));
    child.stdout.on('data',chunk=>{bytes+=chunk.length;if(bytes>1_000_000){child.kill();finish(Error('Invalid activation response.'));}else chunks.push(chunk);});
    child.on('close',code=>{
      let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{}
      if(code!==0){
        const known={
          'hardware-unavailable':'This Mac does not have an available Secure Enclave.',
          'enrollment-failed':'macOS could not create the secure device key.',
          'restore-failed':'macOS could not restore the secure device key.',
          'signing-failed':'macOS could not sign the activation challenge.',
          'helper-unavailable':'The native device helper is missing or could not launch.',
          'protected-state-failed':'The operating system could not access protected activation state.',
          'native-verification-failed':'The native activation verifier rejected the operation.'
        };
        const reason=typeof data?.error==='string'&&Object.hasOwn(known,data.error)?data.error:'native-verification-failed';
        const e=Error((known[reason])+' ['+reason+']');e.activationReason=reason;return finish(e);
      }
      if(!data||typeof data!=='object')return finish(Error('Invalid activation response.'));
      finish(null,data);
    });
    child.stdin.end(JSON.stringify(request));
  });
}
function createDeedsActivation({app,resourceRoot,fetchImpl=fetch,runHelper=helper,openExternal,authenticate=signInWithID}){
  const resource=path.join(resourceRoot,'deeds');
  const home=path.join(app.getPath('userData'),'deeds-beta');
  const stateFile=path.join(home,'grant.json');
  const ownedHome=path.join(app.getPath('userData'),'deeds-owned');
  const executable=path.join(resource,process.platform==='win32'?'dade-beta.exe':'dade-beta');
  let configPromise,expiry=0,monotonicExpiry=0,lastRenew=0,grant=null,inFlight=null,permanent=false,lastOwnedCheck=0,lastLeaseCheck=0;
  async function config(){return configPromise??=(fs.readFile(path.join(resource,'config.json'),'utf8').then(JSON.parse).then(validateConfig));}
  const retail=createRetailActivation({config,app,executable,runHelper,openExternal,authenticate,fetchImpl,asset:ASSET});
  async function native(operation,fields={}){
    const c=await config();
    try{return await runHelper(executable,{...fields,operation,home:operation.endsWith('-owned')?ownedHome:home,issuer:c.issuer,asset:ASSET});}
    catch(error){const e=Error((operation==='prepare'?'Device setup':operation==='install'?'Local verification':'Device access')+': '+(error.activationReason?error.message:'Native helper could not complete the operation.'));e.activationReason=error.activationReason||'native-operation-failed';throw e;}
  }
  async function request(route,body,token){
    const c=await config();
    let response;try{response=await fetchImpl(c.endpoint+route,{method:'POST',redirect:'error',cache:'no-store',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});}catch{throw Error('Could not reach the activation service. Check your connection and retry. [network]');}
    if(!response.ok){const error=Error(response.status===429?'Too many attempts. Try again later.':response.status===400?(route.endsWith('/challenge')?'Invitation or access is unavailable. Check its expiry and status. [challenge-400]':'The issuer rejected device authorization. Check the invitation platform and device limit. [activate-400]'):'Activation service unavailable. [HTTP '+response.status+']');error.status=response.status;throw error;}
    const reader=response.body.getReader();let n=0;const chunks=[];
    try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>1_000_000)throw Error('Invalid server response.');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }
  function accepted(result){
    if(result?.allowed===true&&result.decision===0&&Number.isSafeInteger(result.expires)&&result.expires>Date.now()/1000){expiry=result.expires;lastLeaseCheck=Date.now();monotonicExpiry=performance.now()+Math.max(0,(expiry-Date.now()/1000)*1000);return true;}
    return false;
  }
  function authorized(){return permanent||retail.authorized()||(expiry>Date.now()/1000&&performance.now()<monotonicExpiry);}
  function authorizationDetails(){
    const active=authorized();
    if(!permanent&&(retail.authorized()||(!active&&retail.known())))return retail.details();
    const kind=!active?'none':permanent?'permanent-deed':'beta-invitation';
    return {active,kind,expiresAt:kind==='beta-invitation'?expiry*1000:null,verifiedAt:active?(permanent?lastOwnedCheck:lastLeaseCheck)||null:null,asset:ASSET};
  }
  async function verify(){
    try{const result=await native('verify');if(accepted(result))return true;expiry=0;return false;}catch{expiry=0;return false;}
  }
  async function verifyOwned(){
    try{const result=await native('verify-owned');permanent=result?.allowed===true&&result.decision===0&&result.permanent===true;}catch{permanent=false;}
    lastOwnedCheck=Date.now();return permanent;
  }
  async function prepareOwned(){return native('prepare-owned');}
  async function importOwned(fields){
    const c=await config();
    const result=await native('import-owned',{...fields,root:c.root});
    if(result?.allowed!==true||result.decision!==0||result.permanent!==true)throw Error('This deed is not authorized for this computer. Import its supporting credentials or request device authorization.');
    if(!await verifyOwned())throw Error('The deed could not be verified after import.');
    return true;
  }
  async function activateID(){
    const c=await config();
    if(c.retailEndpoint)return retail.activate();
    return activateBetaID();
  }
  async function renewAccount(){
    const c=await config();if(permanent||!c.retailEndpoint)throw Error('Account renewal is not required or is unavailable.');
    return retail.activate();
  }
  function accountRenewalDue(){return !permanent&&retail.needsRenewal();}
  async function activateBetaID(){
    const c=await config();
    if(!c.idClientId||typeof openExternal!=='function')throw Error('ID activation is not configured.');
    const token=await authenticate({clientId:c.idClientId,openExternal,fetchImpl});
    return transact(null,null,token);
  }
  async function getGrant(){
    try{const value=JSON.parse(await fs.readFile(stateFile,'utf8'));if(PIN.test(value.grant))grant=value.grant;}catch{}
  }
  async function transact(id,code,token){
    if(inFlight)return inFlight;
    inFlight=(async()=>{
      const c=await config();
      const start=await request(token?'/v1/account/challenge':'/v1/challenge',{asset:ASSET,...(token?{}:code?{code}:{grant:id})},token);
      if(!PIN.test(start.grant)||(id&&start.grant!==id))throw Error('Invalid activation grant.');
      id=start.grant;
      if(!/^[0-9a-f]{64}$/.test(start.challenge))throw Error('Invalid activation challenge.');
      const proof=await native('prepare',{challenge:start.challenge});
      // Save only opaque grant ID so an interrupted response can be recovered
      // with the same hardware owner identity, never by retaining the key.
      await atomic(stateFile,JSON.stringify({grant:id}));
      grant=id;
      let result;
      try{result=await request(token?'/v1/account/activate':'/v1/activate',{...proof,asset:ASSET,grant:id,challenge:start.challenge,...(code?{code}:{})},token);}
      catch(error){
        if(!code||error.status!==400)throw error;
        // A previously redeemed key may be recovered only if the existing
        // local owner/device can answer a fresh challenge without that key.
        const fresh=await request('/v1/challenge',{asset:ASSET,grant:id});
        if(fresh.grant!==id||!/^[0-9a-f]{64}$/.test(fresh.challenge))throw error;
        result=await request('/v1/activate',{...await native('prepare',{challenge:fresh.challenge}),asset:ASSET,grant:id,challenge:fresh.challenge});
      }
      if(result.grant!==id)throw Error('Activation response does not match this invitation.');
      const fields={};
      for(const k of ['deed','signing_credential','lease','lease_signing_credential']){
        const v=result[k];if(typeof v!=='string'||v.length>131072||v.length%2||!HEX.test(v))throw Error('Invalid signed credential.');fields[k]=v;
      }
      const verified=await native('install',{root:c.root,...fields});
      if(!accepted(verified))throw Error('The signed invitation could not be verified on this device. [local-decision-'+(Number.isSafeInteger(verified?.decision)?verified.decision:'unknown')+']');
      lastRenew=Date.now();return true;
    })();
    try{return await inFlight;}finally{inFlight=null;}
  }
  async function startup(){
    if(await verifyOwned())return true;
    if(await retail.verify())return true;
    await getGrant();
    const local=await verify();
    if(local){if(grant)transact(grant).catch(()=>{lastRenew=Date.now();});return true;}
    if(grant)try{return await transact(grant);}catch{}
    return false;
  }
  async function activate(key){return transact(null,parseKey(key));}
  async function refreshIfDue(){
    if(permanent){if(Date.now()-lastOwnedCheck>=60_000)return verifyOwned();return true;}
    if(await retail.refreshIfDue())return true;
    if(inFlight)return authorized();
    if(!authorized()||Date.now()-lastRenew>=24*3600*1000){
      if(grant)try{await transact(grant);return true;}catch{}
      lastRenew=Date.now();return verify();
    }
    return true;
  }
  return {authorized,authorizationDetails,startup,activate,activateID,activateBetaID,renewAccount,accountRenewalDue,prepareOwned,importOwned,refreshIfDue,verify,warned:false};
}

async function boundedFile(file,optional=false){
  let handle;
  try{
    handle=await fs.open(file,'r');const info=await handle.stat();
    if(!info.isFile()||info.size<1||info.size>65536)throw Error('Invalid deed credential file.');
    const data=Buffer.alloc(65537);const {bytesRead}=await handle.read(data,0,data.length,0);
    if(bytesRead<1||bytesRead>65536)throw Error('Invalid deed credential file.');
    return data.subarray(0,bytesRead).toString('hex');
  }catch(e){if(optional&&e.code==='ENOENT')return undefined;throw e;}
  finally{await handle?.close();}
}
function showActivationWindow({BrowserWindow,ipcMain,activation,updates,dialog}){
  return new Promise(resolve=>{
    let done=false,busy=false;
    const file=path.join(__dirname,'deeds-activation.html');
    const url=pathToFileURL(file).href;
    const mac=process.platform==='darwin';
    const win=new BrowserWindow({width:460,height:680,minWidth:420,minHeight:580,resizable:mac,title:'Activate Chomp',autoHideMenuBar:true,show:false,
      ...(mac?{titleBarStyle:'hiddenInset',trafficLightPosition:{x:18,y:18},backgroundColor:require('electron').nativeTheme.shouldUseDarkColors?'#1c1c20':'#e8e8ec'}:{}),
      webPreferences:{preload:path.join(__dirname,'deeds-activation-preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true}});
    win.setMenu(null);
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    win.webContents.on('will-navigate',e=>e.preventDefault());
    const channels=['deeds-activate','deeds-sign-in','deeds-beta-sign-in','deeds-import','deeds-device-request','deeds-retry','deeds-update-check','deeds-update-download','deeds-update-install'];
    function trusted(event){return !win.isDestroyed()&&event.sender===win.webContents&&event.senderFrame===win.webContents.mainFrame&&event.senderFrame.url===url;}
    function cleanup(value){if(done)return;done=true;for(const channel of channels)ipcMain.removeHandler(channel);resolve(value);}
    async function submit(event,fn){
      if(!trusted(event)||busy)return {ok:false,message:'Activation is busy.'};
      busy=true;try{const ok=await fn();if(ok&&activation.authorized()){cleanup(true);win.destroy();return {ok:true};}return {ok:false,message:'Unable to activate. Check your access or try another activation method.'};}
      catch(e){return {ok:false,message:e.message||'Activation unavailable.'};}finally{busy=false;}
    }
    ipcMain.handle('deeds-activate',(event,key)=>submit(event,()=>activation.activate(key)));
    ipcMain.handle('deeds-sign-in',event=>submit(event,()=>activation.activateID()));
    ipcMain.handle('deeds-beta-sign-in',event=>submit(event,()=>activation.activateBetaID()));
    ipcMain.handle('deeds-import',event=>submit(event,async()=>{
      const selection=await dialog.showOpenDialog(win,{title:'Choose your digital deed',properties:['openFile'],filters:[{name:'Digital Deed Certificate',extensions:['ddc']}]});
      if(selection.canceled)return false;
      const selected=selection.filePaths[0];
      if(path.extname(selected).toLowerCase()!=='.ddc')throw Error('Choose a .ddc digital deed.');
      const fields={deed:await boundedFile(selected)};
      for(const [field,name] of Object.entries({signing_credential:'signing-credential.cbor',anchor:'anchor.pem',controller:'controller.cbor',device:'device-authorization.cbor',issuer_snapshot:'issuer-snapshot.cbor',owner_snapshot:'owner-snapshot.cbor'})){
        const value=await boundedFile(path.join(path.dirname(selected),name),true);if(value!==undefined)fields[field]=value;
      }
      return activation.importOwned(fields);
    }));
    ipcMain.handle('deeds-device-request',async event=>{
      if(!trusted(event)||busy)return {ok:false,message:'Activation is busy.'};
      busy=true;
      try{
        const selected=await dialog.showSaveDialog(win,{title:'Export public device authorization request',defaultPath:'chomp-device-request.json',filters:[{name:'Device request',extensions:['json']}]});
        if(selected.canceled)return {ok:false,message:'Export canceled.'};
        const request=await activation.prepareOwned();
        await atomic(selected.filePath,JSON.stringify({version:1,asset:ASSET,...request},null,2));
        return {ok:true,message:'Device request saved. Have your trusted ownership controller authorize this device, then import the deed and supporting files.'};
      }catch{return {ok:false,message:'Could not prepare this computer for deed authorization.'};}
      finally{busy=false;}
    });
    ipcMain.handle('deeds-retry',event=>submit(event,()=>activation.startup()));
    for(const [channel,method] of [['deeds-update-check','check'],['deeds-update-download','download'],['deeds-update-install','install']])
      ipcMain.handle(channel,event=>{if(!trusted(event))throw Error('Unauthorized.');return updates[method]();});
    win.on('closed',()=>cleanup(false));
    win.once('ready-to-show',()=>{win.show();require('./update-health.cjs').acknowledgeUpdateHealth().catch(()=>{});});
    win.loadFile(file).catch(()=>{cleanup(false);win.destroy();});
  });
}
module.exports={parseKey,validateConfig,issuerPin,createDeedsActivation,showActivationWindow,ASSET};
