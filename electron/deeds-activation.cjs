'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const {randomBytes,createPublicKey}=require('node:crypto');
const KEY=/^[A-Za-z0-9_-]{43}$/;
const PIN=/^[0-9a-f]{32}$/;
const HEX=/^[0-9a-f]+$/;
const ASSET='us.pajic.chomp';
function parseKey(value){
  const code=typeof value==='string'?value.trim():'';
  if(!KEY.test(code)||Buffer.from(code,'base64url').toString('base64url')!==code)throw Error('Enter a valid invitation key.');
  return code;
}
function validateConfig(value){
  if(!value||!PIN.test(value.issuer)||typeof value.root!=='string'||value.root.length>16384)throw Error('Activation configuration missing.');
  const root=Buffer.from(value.root,'hex');
  if(root.toString('hex')!==value.root)throw Error('Invalid issuer root.');
  const key=createPublicKey(root);
  if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error('Invalid issuer root.');
  const url=new URL(value.endpoint);
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw Error('Invalid activation service.');
  return {issuer:value.issuer,root:value.root,endpoint:url.origin};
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
    child.on('close',code=>{if(code!==0)return finish(Error('Secure device activation failed.'));try{finish(null,JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{finish(Error('Invalid activation response.'));}});
    child.stdin.end(JSON.stringify(request));
  });
}
function createDeedsActivation({app,resourceRoot,fetchImpl=fetch,runHelper=helper}){
  const resource=path.join(resourceRoot,'deeds');
  const home=path.join(app.getPath('userData'),'deeds-beta');
  const stateFile=path.join(home,'grant.json');
  const executable=path.join(resource,process.platform==='win32'?'dade-beta.exe':'dade-beta');
  let configPromise,expiry=0,monotonicExpiry=0,lastRenew=0,grant=null,inFlight=null;
  async function config(){return configPromise??=(fs.readFile(path.join(resource,'config.json'),'utf8').then(JSON.parse).then(validateConfig));}
  async function native(operation,fields={}){
    const c=await config();
    return runHelper(executable,{...fields,operation,home,issuer:c.issuer,asset:ASSET});
  }
  async function request(route,body){
    const c=await config();
    const response=await fetchImpl(c.endpoint+route,{method:'POST',redirect:'error',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
    if(!response.ok){const error=Error(response.status===429?'Too many attempts. Try again later.':response.status===400?'Access could not be verified. Check the key or contact the issuer.':'Activation service unavailable.');error.status=response.status;throw error;}
    const reader=response.body.getReader();let n=0;const chunks=[];
    try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>1_000_000)throw Error('Invalid server response.');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }
  function accepted(result){
    if(result?.allowed===true&&result.decision===0&&Number.isSafeInteger(result.expires)&&result.expires>Date.now()/1000){expiry=result.expires;monotonicExpiry=performance.now()+Math.max(0,(expiry-Date.now()/1000)*1000);return true;}
    return false;
  }
  function authorized(){return expiry>Date.now()/1000&&performance.now()<monotonicExpiry;}
  async function verify(){
    try{const result=await native('verify');if(accepted(result))return true;expiry=0;return false;}catch{expiry=0;return false;}
  }
  async function getGrant(){
    try{const value=JSON.parse(await fs.readFile(stateFile,'utf8'));if(PIN.test(value.grant))grant=value.grant;}catch{}
  }
  async function transact(id,code){
    if(inFlight)return inFlight;
    inFlight=(async()=>{
      const c=await config();
      const start=await request('/v1/challenge',{asset:ASSET,...(code?{code}:{grant:id})});
      if(!PIN.test(start.grant)||(id&&start.grant!==id))throw Error('Invalid activation grant.');
      id=start.grant;
      if(!/^[0-9a-f]{64}$/.test(start.challenge))throw Error('Invalid activation challenge.');
      const proof=await native('prepare',{challenge:start.challenge});
      // Save only opaque grant ID so an interrupted response can be recovered
      // with the same hardware owner identity, never by retaining the key.
      await atomic(stateFile,JSON.stringify({grant:id}));
      grant=id;
      let result;
      try{result=await request('/v1/activate',{...proof,asset:ASSET,grant:id,challenge:start.challenge,...(code?{code}:{})});}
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
      if(!accepted(verified))throw Error('This invitation could not be verified on this device.');
      lastRenew=Date.now();return true;
    })();
    try{return await inFlight;}finally{inFlight=null;}
  }
  async function startup(){
    await getGrant();
    const local=await verify();
    if(local){if(grant)transact(grant).catch(()=>{lastRenew=Date.now();});return true;}
    if(grant)try{return await transact(grant);}catch{}
    return false;
  }
  async function activate(key){return transact(null,parseKey(key));}
  async function refreshIfDue(){
    if(inFlight)return authorized();
    if(!authorized()||Date.now()-lastRenew>=24*3600*1000){
      if(grant)try{await transact(grant);return true;}catch{}
      lastRenew=Date.now();return verify();
    }
    return true;
  }
  return {authorized,startup,activate,refreshIfDue,verify,warned:false};
}

function showActivationWindow({BrowserWindow,ipcMain,activation,updates}){
  return new Promise(resolve=>{
    let done=false,busy=false;
    const file=path.join(__dirname,'deeds-activation.html');
    const url=pathToFileURL(file).href;
    const win=new BrowserWindow({width:510,height:480,resizable:false,title:'Activate Chomp',autoHideMenuBar:true,
      webPreferences:{preload:path.join(__dirname,'deeds-activation-preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true}});
    win.setMenu(null);
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    win.webContents.on('will-navigate',e=>e.preventDefault());
    const channels=['deeds-activate','deeds-retry','deeds-update-check','deeds-update-download','deeds-update-install'];
    function trusted(event){return !win.isDestroyed()&&event.sender===win.webContents&&event.senderFrame===win.webContents.mainFrame&&event.senderFrame.url===url;}
    function cleanup(value){if(done)return;done=true;for(const channel of channels)ipcMain.removeHandler(channel);resolve(value);}
    async function submit(event,fn){
      if(!trusted(event)||busy)return {ok:false,message:'Activation is busy.'};
      busy=true;try{const ok=await fn();if(ok&&activation.authorized()){cleanup(true);win.destroy();return {ok:true};}return {ok:false,message:'Unable to activate. Check your key and connection.'};}
      catch(e){return {ok:false,message:e.message||'Activation unavailable.'};}finally{busy=false;}
    }
    ipcMain.handle('deeds-activate',(event,key)=>submit(event,()=>activation.activate(key)));
    ipcMain.handle('deeds-retry',event=>submit(event,()=>activation.startup()));
    for(const [channel,method] of [['deeds-update-check','check'],['deeds-update-download','download'],['deeds-update-install','install']])
      ipcMain.handle(channel,event=>{if(!trusted(event))throw Error('Unauthorized.');return updates[method]();});
    win.on('closed',()=>cleanup(false));
    win.loadFile(file).catch(()=>{cleanup(false);win.destroy();});
  });
}
module.exports={parseKey,validateConfig,createDeedsActivation,showActivationWindow,ASSET};
