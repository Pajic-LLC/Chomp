const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
test('public pin provisioning is idempotent, rejects private material and refuses silent publisher replacement',async()=>{
 const {addPublicKey}=await import('../scripts/pin-editor-update-key.mjs');
 const pair=crypto.generateKeyPairSync('ed25519'),pem=pair.publicKey.export({type:'spki',format:'pem'});
 const empty={keys:[],macTeamId:null,windowsSignerThumbprints:[]};
 const first=addPublicKey(empty,pem);assert.equal(first.trust.keys.length,1);assert.equal(first.trust.macTeamId,null);
 assert.deepEqual(addPublicKey(first.trust,pem),first);
 assert.throws(()=>addPublicKey(empty,pair.privateKey.export({type:'pkcs8',format:'pem'})));
 assert.throws(()=>addPublicKey(empty,crypto.generateKeyPairSync('rsa',{modulusLength:2048}).publicKey.export({type:'spki',format:'pem'})));
 const next=addPublicKey(first.trust,pem,'ABCDEFGHIJ');assert.equal(next.trust.macTeamId,'ABCDEFGHIJ');
 assert.throws(()=>addPublicKey(next.trust,pem,'ZYXWVUTSRQ'));
});
