'use strict';
/* B02/B06-A runtime-derived Python golden vectors at Trade Alerts PR59
 * b168f8b11acda99a13641e0ae7e3483b4008bd64. Public TEST-ONLY key.
 * No network, provider, listener or installed permission; no new consumer. */
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash,createPublicKey,verify}=require('node:crypto');
const {canonical,validateHeader,validateCurrent}=require('../p04/publication-envelope');
const {createManualSync}=require('../p04/b06c/protocol');
const {createSyntheticLifecycle}=require('../p04/b06c/lifecycle');
const {setup,preserved}=require('./fixtures/p04-fixtures');
const v=require('./fixtures/b06-runtime-vectors.json');
const all=v.positive_and_signed_negative;
const first=all[0];
const publicDer=Buffer.from(v.public_key,'base64');
const publicKey=createPublicKey({key:publicDer,format:'der',type:'spki'});
const expected={issuer:'synthetic-assistant',key_id:v.key_id,
  instance_id:first.response.instance_id,audience:first.response.audience};
const verifier=(bytes,signature,keyId)=>keyId===v.key_id&&verify('sha256',bytes,
  {key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(signature,'base64'));
const clone=x=>JSON.parse(JSON.stringify(x));

test('PR59 runtime-derived vectors match pinned Git object, canonical signed schema v2 and exact MNQ identity',()=>{
  const raw=fs.readFileSync(path.join(__dirname,'fixtures','b06-runtime-vectors.json'));
  const gitBlob=createHash('sha1').update(Buffer.from('blob '+raw.length,'ascii'))
    .update(Buffer.from([0])).update(raw).digest('hex');
  a.equal(gitBlob,'2c3c3caf8c5bb18277eefcaa29ede962b2ce8836');
  a.equal(v.schema_version,2);a.equal(v.purpose,'current_contextual_projection');
  a.equal(v.origin.runtime,'663ac523c49615f391dcf15cf71307d51e0a98a2');
  a.equal(v.origin.standalone_producer,'e8d8a266d093abe76b4a20da5f263b404dd74edb');
  a.equal(createHash('sha256').update(publicDer).digest('hex'),v.key_id);
  a.equal(v.identity.symbol,'MNQ');a.equal(v.identity.contract,'MNQZ26');
  a.equal(v.identity.contract_id,'SYNTH:MNQ:2026-12');
  a.equal(v.identity.namespace,'synthetic');a.equal(v.identity.metadata_verified,false);
  for(const item of all){
    const q=JSON.parse(item.request_wire),env=item.response;
    a.equal(item.request_wire,canonical(q),item.name);
    a.equal(q.nonce,env.request_nonce,item.name);
    a.deepEqual(q.identity,v.identity,item.name);
    a.equal(q.instance_id,expected.instance_id,item.name);
    a.equal(q.audience,expected.audience,item.name);
    a.match(q.auth,/^[0-9a-f]{64}$/);
    a.equal(validateHeader(env,{now:item.now,expected,nonce:q.nonce,verify:verifier,watermark:null}),
      env.context_current,item.name);
    if(env.context_current){
      const p=validateCurrent(env,{now:item.now},v.identity,null);
      a.equal(p.payload.expiresAt,env.meta.originalExpiresAt);
      a.equal(env.meta.originalExpiresAt,Math.min(env.meta.serverLeaseExpiresAt,
        env.meta.providerExpiresAt,env.meta.completedExpiresAt));
      a.equal(p.payload.lines.length,8);
      a.equal(env.readiness,'context_ready_analysis_pending');
      a.ok(['support','resistance','liquidity'].every(x=>env.unavailable.includes(x)));
    }else{
      a.equal(Object.hasOwn(env,'payload'),false);
      a.equal(Object.hasOwn(env,'meta'),false);
    }
    const forged={...env,publication_event_seq:env.publication_event_seq+1};
    a.throws(()=>validateHeader(forged,{now:item.now,expected,nonce:q.nonce,
      verify:verifier,watermark:null}),/SIGNATURE_INVALID/);
  }
  a.deepEqual(v.negative_projection,{expired:'EXPIRED',historical:'NOT_CURRENT_CONTEXT',
    stale:'STALE_CONTEXT',wrong_stage:'CONTEXT_REVISION'});
});

test('existing manual Sync and mock lifecycle obey runtime-signed permit then stop on supersession',async()=>{
  const f=setup();f.setSymbol(v.identity.contract);f.setExpected({meta:v.identity});
  let now=first.now,n=0;f.setNow(now);
  const scope={status:'READY',verified:true,identity:v.identity,
    generation:'generation-1',chartId:'chart-1'};
  const service=createManualSync({clock:()=>now,
    openMockPair:async()=>({mockOnly:true,expected,verify:verifier,
      exchange:async req=>{
        const item=all[n++];
        a.ok(item,'unexpected request after signed supersession');
        const wire=JSON.parse(item.request_wire);
        a.equal(req.request_nonce,wire.nonce);
        a.equal(req.instance_id,wire.instance_id);
        a.deepEqual(req.identity,v.identity);
        a.equal(req.operation,wire.operation);
        // The Python supersession vector was generated for an intentionally wrong
        // digest. Here the same authentic signed refusal is injected while the
        // consumer correctly requests its original target; it must fail closed.
        if(item.name==='superseded'){
          a.notDeepEqual(req.target,wire.target);
          a.equal(req.target.digest,first.response.meta.digest);
        }else a.deepEqual(req.target,wire.target);
        now=item.now;f.setNow(now);
        return clone(item.response);
      }}),
    inspectChart:async()=>scope,readJournal:async()=>f.journal(),
    lifecycle:createSyntheticLifecycle({controller:f.controller}),
    nonceFactory:()=>all[n]?.response.request_nonce||'request-runtime-exhausted0000000'});
  a.equal((await service.pair()).status,'PAIRED');
  a.equal((await service.inspect()).status,'READY');
  const out=await service.sync();
  a.equal(out.status,'STOPPED');a.equal(out.error,'PRODUCER_SUPERSEDED');
  a.equal(n,3,'one projection, one authenticated mutation permit, then signed supersession');
  a.equal(f.calls.filter(x=>x==='create').length,1);
  a.equal(f.calls.filter(x=>x==='remove').length,0);
  a.ok(f.journal().pending,'partial operation retains recovery journal');
  preserved(f);
  a.notEqual(service.view().freshness,'fresh');
});
