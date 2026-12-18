'use strict';
/* B06: bounded, in-process, authenticated producer wire integration using the existing
 * createManualSync and createSyntheticLifecycle only. No network, permissions or live data. */
const test=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {createManualSync}=require('../p04/b06c/protocol');
const {createSyntheticLifecycle}=require('../p04/b06c/lifecycle');
const {authenticatedMockPairPort,requestBody,createPairing}=require('../p04/b06c/wire');
const {validateHeader,validateCurrent}=require('../p04/publication-envelope');
const {setup,preserved}=require('./fixtures/p04-fixtures');
const v=require('./fixtures/b06-contract-vectors.json');
const T=1800000000000;
const envelopes=new Map(v.envelopes.map(x=>[x.name,x.value]));
const clone=x=>JSON.parse(JSON.stringify(x));
const identity=v.identity;
const scope={status:'READY',verified:true,identity,generation:'generation-1',chartId:'chart-1'};
function open(port){
  return authenticatedMockPairPort({offer:v.pairing.offer,secret:Buffer.from(v.pairing.secret_hex,'hex'),
    pinnedKeyId:v.pairing.offer.key_id,clientNonce:v.pairing.client_nonce,
    signedTranscript:v.pairing.signed_transcript,exchangeWire:port});
}
function rig(respond){
  const f=setup();let now=T,n=0;
  const calls=[];
  const service=createManualSync({clock:()=>now,openMockPair:async()=>open(async bytes=>{
    const q=JSON.parse(bytes.toString('ascii'));calls.push(q);
    return respond(q,++n);
  }),inspectChart:async()=>scope,readJournal:async()=>f.journal(),
  lifecycle:createSyntheticLifecycle({controller:f.controller}),
  nonceFactory:()=>[...v.requests.map(x=>x.port.request_nonce),'request-nonce-extra-00000000000'][n]||'request-nonce-extra-00000000000'});
  return {f,service,calls,setNow:x=>{now=x;f.setNow(x);}};
}
test('published Python and consumer vectors have exact shared Git blob and signed request bytes',()=>{
  const key=createPairing({offer:v.pairing.offer,secret:Buffer.from(v.pairing.secret_hex,'hex'),
    pinnedKeyId:v.pairing.offer.key_id,clientNonce:v.pairing.client_nonce}).accept(v.pairing.signed_transcript);
  for(const q of v.requests)a.equal(requestBody(q.port,key.authKey).toString('ascii'),q.wire,q.name);
  for(const e of v.envelopes){
    const env=e.value;
    a.equal(validateHeader(env,{now:e.now,expected:key.expected,nonce:env.request_nonce,verify:key.verify,watermark:null}),env.context_current);
    if(env.context_current&&!env.meta.revision)
      a.equal(validateCurrent(env,{now:e.now},identity,null).payload.expiresAt,env.meta.originalExpiresAt);
    a.throws(()=>validateHeader({...env,publication_event_seq:env.publication_event_seq+1},
      {now:e.now,expected:key.expected,nonce:env.request_nonce,verify:key.verify,watermark:null}),/SIGNATURE_INVALID/);
  }
  const raw=fs.readFileSync(path.join(__dirname,'fixtures','b06-contract-vectors.json'));
  // Git's blob hash includes the length-prefixed object header, not raw SHA-1.
  a.equal(crypto.createHash('sha1').update(Buffer.from('blob '+raw.length+'\\0')).update(raw).digest('hex'),
    'e0d9df192a4bc4db7d1f52fdc1d3ab63226a1f45');
});
test('authenticated fixture pair verifies signed provenance and refuses forged transcript',()=>{
  a.equal(open(async()=>envelopes.get('context')).expected.key_id,v.pairing.offer.key_id);
  a.throws(()=>authenticatedMockPairPort({offer:v.pairing.offer,secret:Buffer.from(v.pairing.secret_hex,'hex'),
    pinnedKeyId:v.pairing.offer.key_id,clientNonce:v.pairing.client_nonce,
    signedTranscript:{...v.pairing.signed_transcript,audience:'chrome-extension://'+'b'.repeat(32)},
    exchangeWire:async()=>envelopes.get('context')}),/PAIRING_AUTH/);
});
test('signed Python projection authorizes one checked mutation; signed supersession blocks subsequent writes',async()=>{
  const r=rig((q,n)=>{
    if(n===2)r.setNow(T+10);
    const name=['context','currentness','superseded'][n-1];
    a.ok(name,'unexpected extra authenticated request');
    const signed=clone(envelopes.get(name));
    // The Python vector was signed over its original request nonce, not a
    // forged or re-signed JS envelope. Exact auth bytes are checked separately.
    a.equal(q.nonce,signed.request_nonce);
    return signed;
  });
  a.equal((await r.service.pair()).status,'PAIRED');
  a.equal((await r.service.inspect()).status,'READY');
  const out=await r.service.sync();
  a.equal(out.status,'STOPPED');a.equal(out.error,'PRODUCER_SUPERSEDED');
  a.equal(r.calls.length,3,'projection, one permit, then superseded recheck');
  a.equal(r.f.calls.filter(x=>x==='create').length,1,'only the authenticated first mutation');
  a.equal(r.f.calls.filter(x=>x==='remove').length,0,'no automatic Clear');
  a.equal(r.f.journal().pending!==null,true,'partial mutation requires explicit recovery');
  preserved(r.f);
});
test('in-process wire errors and historical/report responses never authorize drawing',async()=>{
  for(const response of [v.error.value,{schema_version:2,purpose:'historical_report'},
    {schema_version:2,purpose:'current_contextual_projection',context_current:true}]){
    const r=rig(()=>response);await r.service.pair();await r.service.inspect();
    const out=await r.service.sync();a.equal(out.status,'STOPPED');a.equal(r.f.calls.length,0);preserved(r.f);
  }
});
