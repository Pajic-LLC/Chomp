'use strict';
const http=require('node:http');
const {randomBytes,createHash,timingSafeEqual}=require('node:crypto');
const ID_ORIGIN='https://id.pajic.it';
const REDIRECT='http://127.0.0.1:49231/id/callback';
const random=()=>randomBytes(32).toString('base64url');
function same(a,b){if(typeof a!=='string'||typeof b!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
function authorizationRequest(clientId){
  if(typeof clientId!=='string'||!/^[A-Za-z0-9_-]{1,200}$/.test(clientId))throw Error('Invalid ID client.');
  const state=random(),verifier=random(),nonce=random(),challenge=createHash('sha256').update(verifier).digest('base64url');
  const url=new URL('/api/id/authorize',ID_ORIGIN);
  for(const [key,value] of Object.entries({client_id:clientId,redirect_uri:REDIRECT,response_type:'code',scope:'openid',state,nonce,code_challenge:challenge,code_challenge_method:'S256'}))url.searchParams.set(key,value);
  return {url:url.href,state,verifier};
}
function callbackCode(target,state){
  const url=new URL(target,REDIRECT);
  if(url.origin!==new URL(REDIRECT).origin||url.pathname!=='/id/callback'||url.searchParams.getAll('state').length!==1||!same(url.searchParams.get('state'),state))return null;
  if(url.searchParams.has('error'))throw Error('ID sign-in was not completed.');
  const code=url.searchParams.get('code');
  return url.searchParams.getAll('code').length===1&&/^[a-f0-9]{64}$/.test(code||'')?code:null;
}
async function signInWithID({clientId,openExternal,fetchImpl=fetch}){
  const req=authorizationRequest(clientId);
  const code=await new Promise((resolve,reject)=>{
    let done=false;
    function finish(err,value){if(done)return;done=true;clearTimeout(timer);server.close();err?reject(err):resolve(value);}
    const server=http.createServer((request,response)=>{
      response.setHeader('Cache-Control','no-store');response.setHeader('Content-Type','text/plain; charset=utf-8');
      response.setHeader('Referrer-Policy','no-referrer');response.setHeader('X-Content-Type-Options','nosniff');
      if(request.method!=='GET'||request.headers.host!=='127.0.0.1:49231'||!request.url?.startsWith('/id/callback?')){response.writeHead(404);response.end('Not found.');return;}
      try{const value=callbackCode(request.url,req.state);if(!value){response.writeHead(400);response.end('Invalid sign-in response.');return;}response.end('ID sign-in complete. Return to Chomp.');finish(null,value);}
      catch(e){response.writeHead(400);response.end('Sign-in was not completed. Return to Chomp.');finish(e);}
    });
    const timer=setTimeout(()=>finish(Error('ID sign-in timed out.')),180_000);
    server.on('error',()=>finish(Error('Could not start the local ID sign-in callback.')));
    server.listen(49231,'127.0.0.1',()=>Promise.resolve().then(()=>openExternal(req.url)).catch(()=>finish(Error('Could not open ID sign-in.'))));
  });
  const response=await fetchImpl(ID_ORIGIN+'/api/id/token',{method:'POST',redirect:'error',cache:'no-store',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',client_id:clientId,redirect_uri:REDIRECT,code,code_verifier:req.verifier}),signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('ID sign-in could not be completed.');
  const reader=response.body.getReader();const chunks=[];let total=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>65536)throw Error('Invalid ID response.');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
  const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(typeof value.access_token!=='string'||value.access_token.length>16000||!/^Bearer$/i.test(value.token_type||''))throw Error('Invalid ID access token.');
  return value.access_token; // ephemeral; the issuer verifies its signature and audience
}
module.exports={authorizationRequest,callbackCode,signInWithID,REDIRECT};
