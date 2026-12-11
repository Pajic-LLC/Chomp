'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {validateConfig,helper}=require('./deeds-activation.cjs');
const {signInWithID}=require('./deeds-id.cjs');
const ASSET='us.pajic.chomp.sandbox',PIN='a5ba60e523fc60ddccaaff2aa735a097',ENDPOINT='https://jalnt1kdrl.execute-api.us-east-1.amazonaws.com',HEX=/^[0-9a-f]+$/;
function validateSandboxConfig(raw){
 const c=validateConfig(raw);
 if(raw.mode!=='test'||raw.asset!==ASSET||c.issuer!==PIN||c.endpoint!==ENDPOINT||c.idClientId!=='chomp-desktop-v1')throw Error('Invalid pinned purchase sandbox configuration.');
 return c;
}
function credential(value,max=131072){if(typeof value!=='string'||value.length<2||value.length>max||value.length%2||!HEX.test(value))throw Error('Invalid sandbox credential.');return value;}
function accepted(v){return v?.allowed===true&&v.decision===0&&v.permanent===true;}
function createPurchaseSandboxActivation({app,resourceRoot,fetchImpl=fetch,runHelper=helper,openExternal,authenticate=signInWithID}){
 const resource=path.join(resourceRoot,'deeds'),home=path.join(app.getPath('userData'),'deeds-purchase-sandbox'),exe=path.join(resource,process.platform==='win32'?'dade-beta.exe':'dade-beta');
 let configPromise,permanent=false,lastCheck=0,inFlight=null;
 async function config(){return configPromise??=fs.readFile(path.join(resource,'config.json'),'utf8').then(JSON.parse).then(validateSandboxConfig);}
 async function native(operation,fields={}){const c=await config();return runHelper(exe,{...fields,operation,home,issuer:c.issuer,asset:ASSET});}
 async function verify(){try{permanent=accepted(await native('verify-owned'));}catch{permanent=false;}lastCheck=Date.now();return permanent;}
 async function request(route,body,token){
  const c=await config();let response;
  try{response=await fetchImpl(c.endpoint+'/v1/sandbox/account/'+route,{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json','cache-control':'no-store'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});}catch{throw Error('Could not reach the purchase sandbox.');}
  if(!response.ok)throw Error(response.status===400?(route==='challenge'?'No claimable test purchase was found for this ID. Check the account used at checkout.':'The test deed claim was rejected. Keep your local ownership profile and retry.')+' [claim-'+route+'-400]':response.status===401?'ID sign-in was rejected. Please sign in again.':response.status===429?'Too many requests. Try again later.':'Purchase sandbox unavailable. [HTTP '+response.status+']');
  const reader=response.body.getReader(),chunks=[];let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>500000)throw Error('Oversized sandbox response.');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(data.asset!==ASSET)throw Error('Sandbox asset mismatch.');return data;
 }
 async function activateID(){
  if(inFlight)return inFlight;
  inFlight=(async()=>{
   if(await verify())return true;
   const c=await config();if(typeof openExternal!=='function')throw Error('ID sign-in unavailable.');
   const token=await authenticate({clientId:c.idClientId,openExternal,fetchImpl});
   const start=await request('challenge',{asset:ASSET},token);
   if(!/^[0-9a-f]{64}$/.test(start.challenge||''))throw Error('Invalid purchase challenge.');
   const proof=await native('prepare-purchase-sandbox',{challenge:start.challenge});
   const fields={};for(const k of ['anchor','controller','device','proof'])fields[k]=credential(proof[k]);
   const claim=await request('claim',{asset:ASSET,challenge:start.challenge,...fields},token);
   const result=await native('import-owned',{root:c.root,deed:credential(claim.deed),signing_credential:credential(claim.signing_credential),anchor:fields.anchor,controller:fields.controller,device:fields.device});
   if(!accepted(result)||!await verify())throw Error('The signed test deed could not be verified on this computer.');
   return true;
  })();
  try{return await inFlight;}finally{inFlight=null;}
 }
 const unavailable=async()=>{throw Error('This isolated build accepts only the purchased test entitlement through ID.');};
 return {authorized:()=>permanent,startup:verify,activateID,activate:unavailable,prepareOwned:unavailable,importOwned:unavailable,refreshIfDue:async()=>Date.now()-lastCheck>=60000?verify():permanent,verify,warned:false};
}
module.exports={createPurchaseSandboxActivation,validateSandboxConfig,ASSET};
