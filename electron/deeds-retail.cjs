'use strict';
const path=require('node:path');
const HEX=/^[0-9a-f]+$/;
function validateRetailEndpoint(value,betaEndpoint){
 const u=new URL(value);
 if(!/^https:\/\/[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com$/.test(u.origin)||u.origin===betaEndpoint||u.pathname!=='/'||u.username||u.password||u.search||u.hash)throw Error('Invalid retail activation service.');
 return u.origin;
}
function credential(v,max=131072){if(typeof v!=='string'||v.length<2||v.length>max||v.length%2||!HEX.test(v))throw Error('Invalid signed account authorization.');return v;}
function createRetailActivation({config,app,executable,runHelper,openExternal,authenticate,fetchImpl,asset}){
 const home=path.join(app.getPath('userData'),'deeds-account');
 let expiry=0,monotonic=0,checked=0,inFlight=null;
 const authorized=()=>expiry>Date.now()/1000&&performance.now()<monotonic;
 const details=()=>({active:authorized(),kind:'account-license',expiresAt:expiry*1000,verifiedAt:checked||null,asset});
 const known=()=>checked>0;
 const needsRenewal=()=>known()&&expiry*1000-Date.now()<=30*60*1000;
 function accept(r){if(r?.allowed!==true||r.decision!==0||!Number.isSafeInteger(r.expires)||r.expires<=Date.now()/1000||r.expires>Date.now()/1000+86400+60)return false;expiry=r.expires;checked=Date.now();monotonic=performance.now()+Math.max(0,expiry*1000-Date.now());return true;}
 async function native(operation,fields={}){const c=await config();return runHelper(executable,{...fields,operation,home,issuer:c.issuer,asset});}
 async function verify(){if(inFlight)return authorized();try{const c=await config();if(!c.retailEndpoint)return false;if(accept(await native('verify')))return true;}catch{}expiry=0;return false;}
 async function request(route,body,token){
 const c=await config();if(!c.retailEndpoint)throw Error('Retail activation is not configured.');
 let response;try{response=await fetchImpl(c.retailEndpoint+'/v1/retail/account/'+route,{method:'POST',redirect:'error',cache:'no-store',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});}catch{throw Error('Could not connect to account activation.');}
 if(!response.ok)throw Error(response.status===400?'No active account license or device limit reached. Check your purchases.':response.status===401?'Sign in again.':response.status===429?'Too many attempts. Try again later.':'Account activation unavailable.');
 const reader=response.body.getReader();let n=0;const chunks=[];try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>500000)throw Error('Invalid activation response');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
 const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(data.asset!==asset)throw Error('Account authorization asset mismatch');return data;
 }
 async function activate(){if(inFlight)return inFlight;inFlight=(async()=>{
 const c=await config();if(!c.retailEndpoint||!c.idClientId||typeof openExternal!=='function')throw Error('Account activation is not available.');
 const token=await authenticate({clientId:c.idClientId,openExternal,fetchImpl});
 const start=await request('challenge',{asset},token);if(!/^[a-f0-9]{64}$/.test(start.challenge||''))throw Error('Invalid account activation challenge.');
 const proof=await native('prepare',{challenge:start.challenge});const body={asset,challenge:start.challenge};for(const k of ['anchor','controller','device','proof'])body[k]=credential(proof[k]);
 const r=await request('activate',body,token);
 if(r.kind!=='account-access'||!Number.isSafeInteger(r.expires)||r.expires<=Date.now()/1000||r.expires>Date.now()/1000+86400+60)throw Error('Invalid account authorization.');
 const fields={deed:credential(r.deed),signing_credential:credential(r.deed_credential),lease:credential(r.lease,8192),lease_signing_credential:credential(r.lease_credential)};
 if(!accept(await native('install',{root:c.root,...fields})))throw Error('Account authorization could not be verified on this computer.');
 return true;
 })();try{return await inFlight;}finally{inFlight=null;}}
 async function refreshIfDue(){if(!authorized())return false;if(Date.now()-checked>60000)return verify();return true;}
 return {authorized,details,known,needsRenewal,verify,activate,refreshIfDue};
}
module.exports={createRetailActivation,validateRetailEndpoint};
