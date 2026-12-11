const {test}=require('node:test');const assert=require('node:assert/strict');
const {parseKey,validateConfig,issuerPin}=require('../electron/deeds-activation.cjs');
const {generateKeyPairSync}=require('node:crypto');
test('only scoped well-formed invitations are accepted',()=>{const code=Buffer.alloc(32,7).toString('base64url');assert.equal(parseKey(code),code);assert.equal(parseKey(' '+code+' '),code);for(const bad of ['','CHOMP-'+code,code+'x','z'.repeat(43),'https://example.org'])assert.throws(()=>parseKey(bad));});
test('activation configuration requires HTTPS and an EC issuer root',()=>{const {publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});const root=Buffer.from(publicKey.export({type:'spki',format:'pem'}),'utf8').toString('hex');const valid={issuer:issuerPin(publicKey),root,endpoint:'https://issuer.example.org/'};assert.equal(validateConfig(valid).endpoint,'https://issuer.example.org');for(const endpoint of ['http://issuer.example.org/','https://user:pass@issuer.example.org/','https://issuer.example.org/x','https://issuer.example.org/?x=1'])assert.throws(()=>validateConfig({...valid,endpoint}));assert.throws(()=>validateConfig({...valid,root:'bad'}));assert.throws(()=>validateConfig({...valid,issuer:'f'.repeat(32)}));});

test('native verification and one-time code exchange do not retain plaintext key',async()=>{
 const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
 const {createDeedsActivation}=require('../electron/deeds-activation.cjs');
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-deeds-test-'));
 try{
  const root=path.join(tmp,'resources'),home=path.join(tmp,'profile');
  await fs.mkdir(path.join(root,'deeds'),{recursive:true});
  const {publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  await fs.writeFile(path.join(root,'deeds','config.json'),JSON.stringify({issuer:issuerPin(publicKey),root:Buffer.from(publicKey.export({type:'spki',format:'pem'}),'utf8').toString('hex'),endpoint:'https://issuer.example.org/'}));
  const grant='b'.repeat(32),code=Buffer.alloc(32,9).toString('base64url'),challenge='d'.repeat(64);
  const requests=[],operations=[];
  const activation=createDeedsActivation({app:{getPath:()=>home},resourceRoot:root,
    runHelper:async(exe,input)=>{operations.push(input);if(input.operation==='verify'||input.operation==='verify-owned')return {allowed:false,decision:1};if(input.operation==='prepare')return {anchor:'aa',controller:'bb',device:'cc',proof:'dd',platform:'windows'};return {allowed:true,decision:0,expires:Math.floor(Date.now()/1000)+3600};},
    fetchImpl:async(url,opts)=>{requests.push({url,body:JSON.parse(opts.body)});return new Response(JSON.stringify(url.endsWith('/challenge')?{grant,challenge}:{grant,deed:'aa',signing_credential:'bb',lease:'cc',lease_signing_credential:'dd'}));}});
  assert.equal(await activation.startup(),false);
  assert.equal(await activation.activate(code),true);
  assert.equal(activation.authorized(),true);
  const status=activation.authorizationDetails();assert.equal(status.kind,'beta-invitation');assert.equal(status.active,true);assert.ok(status.expiresAt>Date.now());assert.ok(status.verifiedAt>0);assert.deepEqual(Object.keys(status).sort(),['active','asset','expiresAt','kind','verifiedAt']);
  assert.deepEqual(requests[0].body,{asset:'us.pajic.chomp',code});
  assert.equal(requests[1].body.grant,grant);
  assert.equal(operations.at(-1).operation,'install');
  assert.ok(!JSON.stringify(operations).includes(code));
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(home,'deeds-beta','grant.json'),'utf8')),{grant});
 }finally{await fs.rm(tmp,{recursive:true,force:true});}
});

test('ID browser authorization uses PKCE, state and exact callback',()=>{
 const {authorizationRequest,callbackCode,REDIRECT}=require('../electron/deeds-id.cjs');
 const request=authorizationRequest('public-client');const url=new URL(request.url);
 assert.equal(url.origin,'https://id.pajic.it');assert.equal(url.searchParams.get('redirect_uri'),REDIRECT);
 assert.equal(url.searchParams.get('code_challenge_method'),'S256');assert.equal(url.searchParams.get('scope'),'openid');
 assert.notEqual(url.searchParams.get('code_challenge'),request.verifier);
 const code='a'.repeat(64);assert.equal(callbackCode('/id/callback?code='+code+'&state='+request.state,request.state),code);
 assert.equal(callbackCode('/id/callback?code='+code+'&state=bad',request.state),null);
 assert.equal(callbackCode('/id/callback?code='+code+'&state='+request.state+'&state='+request.state,request.state),null);
});

test('ID account activation uses only the issuer and does not persist the ID access token',async()=>{
 const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
 const {createDeedsActivation}=require('../electron/deeds-activation.cjs');
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-id-test-'));
 try{
  const root=path.join(tmp,'resources'),home=path.join(tmp,'profile');await fs.mkdir(path.join(root,'deeds'),{recursive:true});
  const {publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  await fs.writeFile(path.join(root,'deeds','config.json'),JSON.stringify({issuer:issuerPin(publicKey),root:Buffer.from(publicKey.export({type:'spki',format:'pem'}),'utf8').toString('hex'),endpoint:'https://issuer.example.org/',id_client_id:'chomp-desktop-v1'}));
  const grant='b'.repeat(32),challenge='d'.repeat(64),requests=[];
  const activation=createDeedsActivation({app:{getPath:()=>home},resourceRoot:root,openExternal:async()=>{},authenticate:async()=> 'test-access-token',
    runHelper:async(exe,input)=>input.operation==='prepare'?{anchor:'aa',controller:'bb',device:'cc',proof:'dd',platform:'windows'}:{allowed:true,decision:0,expires:Math.floor(Date.now()/1000)+3600},
    fetchImpl:async(url,opts)=>{requests.push({url,body:JSON.parse(opts.body),headers:opts.headers});return new Response(JSON.stringify(url.endsWith('/challenge')?{grant,challenge}:{grant,deed:'aa',signing_credential:'bb',lease:'cc',lease_signing_credential:'dd'}));}});
  assert.equal(await activation.activateID(),true);assert.equal(requests.length,2);
  assert.equal(requests[0].url,'https://issuer.example.org/v1/account/challenge');assert.equal(requests[1].url,'https://issuer.example.org/v1/account/activate');
  assert.equal(requests[0].headers.authorization,'Bearer test-access-token');assert.deepEqual(requests[0].body,{asset:'us.pajic.chomp'});
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(home,'deeds-beta','grant.json'),'utf8')),{grant});
 }finally{await fs.rm(tmp,{recursive:true,force:true});}
});

test('activation distinguishes server, device setup and local verification failures without persisting a key',async()=>{
 const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
 const {createDeedsActivation}=require('../electron/deeds-activation.cjs');
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-deeds-errors-'));
 try{
  const root=path.join(tmp,'resources'),home=path.join(tmp,'profile');
  await fs.mkdir(path.join(root,'deeds'),{recursive:true});
  const {publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  await fs.writeFile(path.join(root,'deeds','config.json'),JSON.stringify({issuer:issuerPin(publicKey),root:Buffer.from(publicKey.export({type:'spki',format:'pem'})).toString('hex'),endpoint:'https://issuer.example.org/'}));
  const grant='b'.repeat(32),code=Buffer.alloc(32,9).toString('base64url'),challenge='d'.repeat(64);
  let mode='network',operations=[];
  const activation=createDeedsActivation({app:{getPath:()=>home},resourceRoot:root,
    runHelper:async(exe,input)=>{operations.push(input);if(input.operation==='prepare'){if(mode==='native'){const e=Error('macOS could not create the secure device key. [enrollment-failed]');e.activationReason='enrollment-failed';throw e;}return {anchor:'aa',controller:'bb',device:'cc',proof:'dd',platform:'macos'};}return {allowed:false,decision:7};},
    fetchImpl:async(url)=>{if(mode==='network')throw Error(code);if(mode==='challenge')return new Response('{}',{status:400});return Response.json(url.endsWith('/challenge')?{grant,challenge}:{grant,deed:'aa',signing_credential:'bb',lease:'cc',lease_signing_credential:'dd'});}});
  await assert.rejects(activation.activate(code),e=>/\[network\]/.test(e.message)&&!e.message.includes(code));
  mode='challenge';await assert.rejects(activation.activate(code),/challenge-400/);
  assert.equal(operations.length,0);
  mode='native';await assert.rejects(activation.activate(code),/Device setup:.*enrollment-failed/);
  await assert.rejects(fs.readFile(path.join(home,'deeds-beta','grant.json')),e=>e.code==='ENOENT');
  mode='local';await assert.rejects(activation.activate(code),/local-decision-7/);
  assert.equal(activation.authorized(),false);
  assert.ok(!JSON.stringify(operations).includes(code));
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(home,'deeds-beta','grant.json'),'utf8')),{grant});
 }finally{await fs.rm(tmp,{recursive:true,force:true});}
});

test('ID handoff renders branded offline HTML without reflecting callback secrets',()=>{const {callbackPage,CSP}=require('../electron/id-callback-page.cjs');for(const state of ['received','cancelled','invalid']){const html=callbackPage(state);assert.match(html,/<!doctype html>/);assert.match(html,/data:image\/svg\+xml;base64,/);assert.match(html,/history.replaceState/);assert.doesNotMatch(html,/https?:\/\//);assert.match(CSP,/default-src 'none'/);assert.match(CSP,/frame-ancestors 'none'/);}assert.match(callbackPage('received'),/Continue in Chomp/);assert.match(callbackPage('received'),/finish connecting/);assert.match(callbackPage('cancelled'),/Sign-in not completed/);});

test('production activation never grants access based on ID or deed files alone; requires native owned decision',async()=>{
 const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
 const {createDeedsActivation}=require('../electron/deeds-activation.cjs');
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'chomp-production-gate-'));
 try{
  const resource=path.join(tmp,'resources'),home=path.join(tmp,'profile');
  await fs.mkdir(path.join(resource,'deeds'),{recursive:true});
  const {publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  await fs.writeFile(path.join(resource,'deeds','config.json'),JSON.stringify({issuer:issuerPin(publicKey),root:Buffer.from(publicKey.export({type:'spki',format:'pem'}),'utf8').toString('hex'),endpoint:'https://issuer.example.org/',id_client_id:'chomp-desktop-v1'}));
  let owns=false, requests=0;
  const activation=createDeedsActivation({app:{getPath:()=>home},resourceRoot:resource,openExternal:async()=>{},authenticate:async()=>'valid-id-no-entitlement',
   runHelper:async(exe,input)=>{assert.equal(input.asset,'us.pajic.chomp');if(input.operation==='verify-owned'||input.operation==='import-owned'){assert.equal(input.home,path.join(home,'deeds-owned'));return {allowed:owns,decision:owns?0:4,permanent:owns};}return {allowed:false,decision:1};},
   fetchImpl:async()=>{requests++;return new Response('{}',{status:400});}});
  assert.equal(await activation.startup(),false);
  assert.equal(activation.authorized(),false);
  assert.deepEqual(activation.authorizationDetails(),{active:false,kind:'none',expiresAt:null,verifiedAt:null,asset:'us.pajic.chomp'});
  await assert.rejects(activation.activateID(),/challenge-400/);
  await assert.rejects(activation.importOwned({deed:'aa',signing_credential:'bb'}),/not authorized/);
  assert.equal(activation.authorized(),false);
  owns=true;
  assert.equal(await activation.importOwned({deed:'aa',signing_credential:'bb'}),true);
  assert.equal(activation.authorized(),true);
  const status=activation.authorizationDetails();assert.equal(status.kind,'permanent-deed');assert.equal(status.expiresAt,null);assert.ok(status.verifiedAt>0);assert.equal(status.active,true);
  const before=requests;
  assert.equal(await activation.startup(),true);
  assert.equal(requests,before,'local owned verification must not call issuer');
 }finally{await fs.rm(tmp,{recursive:true,force:true});}
});
