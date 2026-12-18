'use strict';
/* B06 integration: pinned contract v2 + B06-C manual Sync wired to the B06-B lifecycle.
 * Synthetic only: in-process producer, mock chart, in-memory journal. No transport. */
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createConsumer,validateHeader,validateCurrent}=require('../p04/publication-envelope');
const {createManualSync}=require('../p04/b06c/protocol');
const {T,clone,publication,setup,preserved}=require('./fixtures/p04-fixtures');
const {producer,nonceFactory,PRODUCER}=require('./fixtures/b06-envelopes');
// Loaded lazily so each regression reports its own failure before these modules exist.
const wire=()=>require('../p04/b06c/wire');
const lifecycleFor=c=>require('../p04/b06c/lifecycle').createSyntheticLifecycle({controller:c});

const gate=()=>{let open;const promise=new Promise(r=>open=r);return {promise,open};};
const tick=()=>new Promise(r=>setImmediate(r));
// Synchronize timeout tests with observable milestones rather than fixed event-loop turns.
const reached=async(predicate,label)=>{
  for(let i=0;i<2000;i++){
    if(predicate())return;
    await tick();
  }
  a.fail('lifecycle did not reach '+label);
};
const settle=async()=>{for(let i=0;i<20;i++)await tick();};

/* Full wiring rig. `hooks.respond(ctx)` may replace a producer reply; `hooks.port(x, real)` may
 * replace the lifecycle apply; `hooks.during(n)` runs while request n is in flight. */
function rig(hooks={}){
  const pub=publication({structural:false});
  const f=setup(pub,{afterRemove:hooks.afterRemove});let now=T,identity=pub.meta,generation='generation-1',n=0,timer=null;
  const producers={};
  const make=instance=>producers[instance]??=producer({...PRODUCER,instance_id:instance});
  let instance=PRODUCER.instance_id;
  const prod=make(instance);
  const requests=[];
  const state={pub,event:1};
  const reply=(p,publicationValue,q,event)=>{
    const body=clone(publicationValue);
    body.response={at:now,expiresAt:Math.min(now+1000,body.meta.originalExpiresAt)};
    return p.current(body,{nonce:q.request_nonce,event});
  };
  const lifecycle=()=>{
    const real=lifecycleFor(f.controller);
    return hooks.port?{...real,apply:x=>hooks.port(x,real)}:real;
  };
  const build=()=>createManualSync({clock:()=>now,
    openMockPair:async()=>{const p=make(instance);return {mockOnly:true,expected:p.identity,verify:p.verify,exchange:async q=>{
      const mine=++n;requests.push(clone(q));
      await hooks.during?.(mine);
      const custom=hooks.respond?.({p,q,n:mine,now,state,reply});
      return custom??reply(p,state.pub,q,state.event);
    }};},
    inspectChart:async()=>({status:'READY',verified:true,identity,generation,chartId:'chart-1'}),
    readJournal:async()=>f.journal(),lifecycle:lifecycle(),applyTimeoutMs:5000,
    setTimer:(fn)=>{timer=fn;return 1;},clearTimer:()=>{timer=null;}});
  const service=build();
  return {f,service,prod,state,requests,reply,
    setNow(t){now=t;f.setNow(t);},setGeneration(g){generation=g;},setInstance(i){instance=i;},
    fire(){a.ok(timer,'no apply timer armed');timer();},count:()=>n};
}
async function ready(r){a.equal((await r.service.pair()).status,'PAIRED');const i=await r.service.inspect();a.equal(i.status,'READY',JSON.stringify(i));}
async function synced(r){await ready(r);const s=await r.service.sync();a.equal(s.status,'SYNCED',JSON.stringify(s));return s;}

test('wired manual Sync creates only the owned context lines, one authenticated recheck per mutation, then explicit Clear',async()=>{
  const r=rig();await synced(r);
  a.equal(r.f.calls.filter(c=>c==='create').length,8);a.equal(r.count(),1+8+1,'projection, one per create, one before declaring current');
  a.equal(r.requests[0].operation,'projection');a.equal(r.requests[0].target,null);
  a.ok(r.requests.slice(1).every(q=>q.operation==='currentness'&&q.target.event===1&&q.target.snapshot_id===r.state.pub.meta.snapshot_id));
  a.deepEqual(Object.keys(r.requests[0].identity).sort(),require('../p04/publication-envelope').IDENTITY.slice().sort());
  a.equal(r.service.view().freshness,'fresh');a.equal(r.f.journal().registry.entries.length,8);
  a.equal((await r.service.clear()).status,'CLEARED');a.equal(r.f.journal().registry.entries.length,0);preserved(r.f);
});

test('M3/M4 per-response expiry is a permit bound only: unchanged publication re-syncs after it, original expiry persisted',async()=>{
  let ticking=true;
  const r=rig({during:n=>{if(ticking&&n>1)r.setNow(T+n);}});await synced(r);ticking=false;
  const original=r.state.pub.meta.originalExpiresAt;
  a.equal(r.f.journal().expiresAt,original);
  r.setNow(T+3000);a.equal(r.service.view().freshness,'stale','label never outlives the response bound');
  const again=await r.service.sync();a.equal(again.status,'SYNCED',JSON.stringify(again));
  a.equal(r.f.journal().expiresAt,original);
  r.setNow(original);a.equal((await r.service.sync()).status,'STOPPED');
});

test('M4 a permit older than its response bound stops the mutation',async()=>{
  const r=rig({port:async(x,real)=>real.apply({...x,recheck:async()=>{const p=await x.recheck();r.setNow(T+1000);return p;}})});
  await ready(r);a.equal((await r.service.sync()).status,'STOPPED');a.equal(r.f.calls.length,0);preserved(r.f);
});

for(const [label,via] of [['manual Sync',false],['B06-B consumer',true]])test('M5 a superseded reply never poisons the live event watermark ('+label+')',async()=>{
  const superseded=(p,nonce)=>p.noncurrent({nonce,event:1,reason:'superseded',at:T,expiresAt:T+1000});
  if(!via){
    let once=true;
    const r=rig({respond:({p,q,n})=>{if(n===2&&once){once=false;return superseded(p,q.request_nonce);}}});
    await ready(r);a.equal((await r.service.sync()).status,'STOPPED');a.equal(r.f.calls.length,0);
    a.equal(r.f.journal().event?.invalidated??false,false);
    const s=await r.service.sync();a.equal(s.status,'SYNCED',JSON.stringify(s));
  }else{
    const pub=publication(),f=setup(pub),prod=producer();
    const c=createConsumer({controller:f.controller,clock:()=>T,verify:prod.verify,expectedProducer:prod.identity,
      expectedIdentity:()=>pub.meta,randomNonce:nonceFactory(),readJournal:async()=>f.journal()});
    await f.controller.inspect();
    const out=await c.sync(superseded(prod,c.requestNonce()),{ownerInitiated:true});
    a.equal(out.current,false);a.equal(out.reason,'superseded');a.equal(f.calls.length,0);
    const s=await c.sync(prod.current(pub,{nonce:c.requestNonce(),event:1}),{ownerInitiated:true});
    a.equal(s.status,'SYNCED',JSON.stringify(s));
  }
});

function revisionOf(base,published,patch={}){
  const rev=clone(base);
  Object.assign(rev.meta,{snapshot_id:'snapshot:rev1',sequence:base.meta.sequence+1,revision:1,supersedes_id:base.meta.snapshot_id,
    analysisAt:published,publishedAt:published},patch);
  rev.response={at:published,expiresAt:published+500};
  return rev;
}
async function consumerRig(patch){
  const pub=publication();if(patch)Object.assign(pub.meta,patch);const f=setup(pub),prod=producer();let now=T;
  const c=createConsumer({controller:f.controller,clock:()=>now,verify:prod.verify,expectedProducer:prod.identity,
    expectedIdentity:()=>pub.meta,randomNonce:nonceFactory(),readJournal:async()=>f.journal()});
  await f.controller.inspect();
  const send=(p,event)=>c.sync(prod.current(p,{nonce:c.requestNonce(),event}),{ownerInitiated:true});
  a.equal((await send(pub,1)).status,'SYNCED');
  return {f,pub,send,setNow(t){now=t;f.setNow(t);}};
}
test('M6 a same-cutoff revision keeps the original issue time and carries its own publishedAt',async()=>{
  const r=await consumerRig();r.setNow(T+200);
  const out=await r.send(revisionOf(r.pub,T+100),2);a.equal(out.status,'SYNCED',JSON.stringify(out));
  a.equal(r.f.journal().last.issuedAt,T);a.equal(r.f.journal().last.publishedAt,T+100);
});
for(const [name,patch] of [
  ['issue time',{issuedAt:T+50}],
  ['server lease',{serverLeaseExpiresAt:T+30000}],
  ['provider bound',{providerExpiresAt:T+12000,originalExpiresAt:T+12000}],
  ['completed bound',{completedExpiresAt:T+100000}],
])test('M6 a revision that changes the original '+name+' is rejected with zero calls',async()=>{
  const r=await consumerRig();r.setNow(T+200);const calls=r.f.calls.length;
  const rev=revisionOf(r.pub,T+100,patch);rev.payload.issuedAt=rev.meta.issuedAt;rev.payload.expiresAt=rev.meta.originalExpiresAt;
  const out=await r.send(rev,2);a.equal(out.status,'STOPPED');a.equal(out.error,'REVISION_RENEWS_LEASE',JSON.stringify(out));a.equal(r.f.calls.length,calls);
});
test('contract v2: version 1, missing publishedAt and a non-original payload expiry are rejected',async()=>{
  for(const [mutate,over,code] of [
    [()=>{},{schema_version:1},'UNKNOWN_SCHEMA_OR_PURPOSE'],
    [p=>{p.meta.publishedAt=null;},{},'MISSING_PUBLISHEDAT'],
    [p=>{p.payload.expiresAt=p.meta.originalExpiresAt-1;},{},'PAYLOAD_EXPIRY_NOT_ORIGINAL'],
  ]){
    const prod=producer(),p=publication();mutate(p);
    const env=prod.current(p,{nonce:'n'.repeat(32),over});
    a.throws(()=>{validateHeader(env,{now:T,expected:prod.identity,nonce:'n'.repeat(32),verify:prod.verify,watermark:null});validateCurrent(env,{now:T},p.meta,null);},new RegExp(code));
  }
});

test('M7/M9 shared Python golden vectors: provenance, request auth, envelopes and error form',()=>{
  const v=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','b06-contract-vectors.json'),'utf8'));
  const {createPairing,requestBody}=wire();
  const pairing=createPairing({offer:v.pairing.offer,secret:Buffer.from(v.pairing.secret_hex,'hex'),
    pinnedKeyId:v.pairing.offer.key_id,clientNonce:v.pairing.client_nonce});
  a.equal(pairing.proof,v.pairing.proof);
  const session=pairing.accept(v.pairing.signed_transcript);
  for(const q of v.requests)a.equal(requestBody(q.port,session.authKey).toString('ascii'),q.wire,q.name);
  a.throws(()=>createPairing({offer:v.pairing.offer,secret:Buffer.alloc(32,1),pinnedKeyId:'0'.repeat(64),clientNonce:v.pairing.client_nonce}),/PAIRING_PIN/);
  let journal=null;
  for(const e of v.envelopes){
    const env=e.value,ctx={now:e.now,expected:session.expected,nonce:env.request_nonce,verify:session.verify,watermark:null};
    a.equal(validateHeader(env,ctx),env.context_current,e.name);
    a.throws(()=>validateHeader({...env,publication_event_seq:env.publication_event_seq+1},ctx),/SIGNATURE_INVALID/);
    if(!env.context_current)continue;
    const plan=validateCurrent(env,{now:e.now},v.identity,env.meta.revision?journal:null);
    a.equal(plan.payload.expiresAt,env.meta.originalExpiresAt);
    if(env.meta.revision)a.equal(env.meta.issuedAt,journal.last.issuedAt);
    else journal={last:plan.meta,expiresAt:plan.payload.expiresAt,blocked:false,projectionDigest:'0'.repeat(64)};
  }
  a.ok(v.envelopes.some(e=>e.value.meta?.revision===1));
  a.deepEqual(Object.keys(v.error.value).sort(),['error','purpose','schema_version']);
});

test('M9 a producer error body is never authority and leaves the watermark alone',async()=>{
  let once=true;
  const r=rig({respond:()=>{if(once){once=false;return {schema_version:2,purpose:'projection_error',error:'RATE_LIMIT'};}}});
  await ready(r);const out=await r.service.sync();a.equal(out.error,'PRODUCER_ERROR_RATE_LIMIT');a.equal(r.f.calls.length,0);
  a.equal((await r.service.sync()).status,'SYNCED');
});

test('view() is not fresh once the watermark is invalidated at or above the last synced event',async()=>{
  for(const event of [1,2]){
    const held=gate();let late;
    // The invalidation arrives through a recheck the port started and never awaited.
    const r2=rig({
      during:n=>n===2?held.promise:undefined,
      respond:({p,q,n,now})=>n===2?p.noncurrent({nonce:q.request_nonce,event,at:now,expiresAt:now+1000}):undefined,
      port:async(x,real)=>{late=x.recheck().catch(e=>e.message);await tick();return real.apply(x);}});
    await synced(r2);a.equal(r2.service.view().freshness,'fresh');
    held.open();a.equal(await late,'PRODUCER_INVALIDATED');
    a.equal(r2.service.view().freshness,'stale','event '+event);
    await settle();a.equal(r2.f.journal().event.invalidated,true,'invalidation is durable');
  }
});

for(const [name,change] of [
  ['chart symbol',r=>r.f.setSymbol('MNQU27')],
  ['chart identity',r=>r.f.setExpected({meta:{...r.state.pub.meta,session_id:'session:2'}})],
  ['user drawing set',r=>r.f.m.set('manual-c',null)],
  ['inspected generation',r=>r.setGeneration('generation-2')],
])test('per-mutation guard: '+name+' changes during the third recheck, so only two lines are created',async()=>{
  const r=rig({during:n=>{if(n===4)change(r);}});
  await ready(r);const out=await r.service.sync();a.equal(out.status,'STOPPED',JSON.stringify(out));
  a.equal(r.f.calls.filter(c=>c==='create').length,2);a.equal(r.service.view().freshness==='fresh',false);
  a.equal(r.f.journal().pending,true,'partial result needs explicit recovery');
});

test('per-mutation guard: a change before the first mutation leaves the journal as it was',async()=>{
  const r=rig({during:n=>{if(n===2)r.f.setSymbol('MNQU27');}});
  await ready(r);const before=r.f.journal();a.equal((await r.service.sync()).status,'STOPPED');
  a.equal(r.f.calls.length,0);a.deepEqual(r.f.journal().registry,before.registry);a.equal(r.f.journal().pending,false);
});

async function changed(r){
  await synced(r);r.setNow(T+1);r.state.event=2;
  r.state.pub=publication({time:T+1,sequence:2,structural:false,step:0.25,missing:['london']});
  return r.count();
}
test('updates and removals are each rechecked',async()=>{
  const r=rig(),before=await changed(r);
  const out=await r.service.sync();a.equal(out.status,'SYNCED',JSON.stringify(out));
  a.equal(r.f.calls.filter(c=>c==='points').length,2);a.equal(r.f.calls.filter(c=>c==='remove').length,2);
  a.equal(r.count()-before,1+2+2+1);preserved(r.f);
});
test('per-mutation guard: an owned line edited during its recheck is not touched',async()=>{
  let at=0;
  const r=rig({during:n=>{if(n===at)for(const e of r.f.journal().registry.entries)r.f.m.get(e.entity).tamper();}});
  const before=await changed(r);at=before+2;// the first recheck, after the projection request
  const calls=r.f.calls.length,q=r.service.sync();
  a.equal((await q).status,'STOPPED');a.equal(r.f.calls.length,calls);preserved(r.f);
});

test('a chart change after the port finished is never reported as SYNCED or fresh',async()=>{
  const r=rig({port:async x=>{await x.recheck();r.setGeneration('generation-2');return {status:'SYNCED',current:true};}});
  await ready(r);const out=await r.service.sync();a.equal(out.status,'STOPPED');a.equal(out.error,'CHART_SCOPE_CHANGED');
  a.notEqual(r.service.view().freshness,'fresh');
});

test('re-pair A -> B -> A keeps the watermark of A',async()=>{
  let mode='current';
  const r=rig({respond:({p,q,now})=>mode==='invalid'?p.noncurrent({nonce:q.request_nonce,event:5,at:now,expiresAt:now+1000}):undefined});
  await ready(r);mode='invalid';a.equal((await r.service.sync()).error,'PRODUCER_INVALIDATED');mode='current';
  r.service.disconnect();await settle();
  r.setInstance('instance:synthetic:2');await ready(r);r.setNow(T+1);r.state.pub=publication({time:T+1,sequence:2,structural:false});
  const b=await r.service.sync();a.equal(b.status,'SYNCED',JSON.stringify(b));
  r.service.disconnect();await settle();
  r.setInstance(PRODUCER.instance_id);await ready(r);r.setNow(T+2);r.state.pub=publication({time:T+2,sequence:3,structural:false});
  r.state.event=4;const calls=r.f.calls.length;
  a.equal((await r.service.sync()).error,'EVENT_SEQ_REGRESSION');a.equal(r.f.calls.length,calls);
});

test('a hung lifecycle.apply times out, blocks further actions until it settles, then needs a new Inspect',async()=>{
  const hung=gate();let first=true;
  let entered=false;const completed=gate();
  const r=rig({port:async(x,real)=>{if(first){first=false;entered=true;await hung.promise;try{return await real.apply(x);}finally{completed.open();}}return real.apply(x);}});
  await ready(r);const pending=r.service.sync();await reached(()=>entered,'hung lifecycle entry');r.fire();
  const out=await pending;a.equal(out.error,'LIFECYCLE_TIMEOUT');a.equal(r.service.view().busy,false);
  a.equal((await r.service.sync()).error,'LIFECYCLE_UNSETTLED');
  a.equal((await r.service.clear()).error,'LIFECYCLE_UNSETTLED');
  a.equal((await r.service.inspect()).error,'LIFECYCLE_UNSETTLED');
  hung.open();await completed.promise;
  a.equal(r.f.calls.length,0,'the abandoned apply gets no permit');
  // The abandoned port is settled; the timeout latch clears in its own promise continuation.
  // Wait for the observable post-timeout state, but never accept an unsafe result.
  let recovered=false;
  for(let i=0;i<2000;i++){
    const result=await r.service.sync();
    if(result.error==='INSPECT_REQUIRED'){recovered=true;break;}
    a.equal(result.error,'LIFECYCLE_UNSETTLED');
    await tick();
  }
  a.equal(recovered,true,'settled lifecycle must require a new Inspect');
  a.equal((await r.service.inspect()).status,'READY');
  const s=await r.service.sync();a.equal(s.status,'SYNCED',JSON.stringify(s));
});

test('a timeout during a hung recheck mid-apply stops all later mutations',async()=>{
  const hung=gate(),completed=gate();let calls=null,entered=false;
  const q=rig({during:n=>{if(n===3){calls=q.f.calls.length;entered=true;return hung.promise;}},port:async(x,real)=>{try{return await real.apply(x);}finally{completed.open();}}});
  await ready(q);const pending=q.service.sync();
  await reached(()=>entered,'third request after first mutation');
  a.equal(calls,1,'first mutation precedes the hung second recheck');
  q.fire();a.equal((await pending).error,'LIFECYCLE_TIMEOUT');
  hung.open();await completed.promise;
  a.equal(q.f.calls.length,calls);a.notEqual(q.service.view().freshness,'fresh');
});

test('L6 a new consumer after disconnect needs a new Inspect before any mutation',async()=>{
  const pub=publication(),f=setup(pub),prod=producer();let now=T;
  const make=()=>createConsumer({controller:f.controller,clock:()=>now,verify:prod.verify,expectedProducer:prod.identity,
    expectedIdentity:()=>pub.meta,randomNonce:nonceFactory(),readJournal:async()=>f.journal()});
  const first=make();await f.controller.inspect();await first.disconnect();
  const next=publication({time:T+1,sequence:2});now=T+1;f.setNow(now);
  const c=make();
  const out=await c.sync(prod.current(next,{nonce:c.requestNonce(),event:2}),{ownerInitiated:true});
  a.equal(out.status,'STOPPED');a.equal(out.rejection,'PREFLIGHT_REQUIRED',JSON.stringify(out));a.equal(f.calls.length,0);
  await f.controller.inspect();
  a.equal((await c.sync(prod.current(next,{nonce:c.requestNonce(),event:2}),{ownerInitiated:true})).status,'SYNCED');
});

test('L6 an Inspect still running at disconnect binds nothing',async()=>{
  const pub=publication(),f=setup(pub),prod=producer();
  const c=createConsumer({controller:f.controller,clock:()=>T,verify:prod.verify,expectedProducer:prod.identity,
    expectedIdentity:()=>pub.meta,randomNonce:nonceFactory(),readJournal:async()=>f.journal()});
  const inspecting=f.controller.inspect();const leaving=c.disconnect();await Promise.all([inspecting,leaving]);
  const out=await f.controller.apply(pub,undefined,{ownerInitiated:true,requireInspect:true});a.equal(out.status,'STOPPED');a.equal(f.calls.length,0);
});

// ---- Review follow-up: F1, F2 and the surviving mutants ----
function accepts(p,over={}){
  const prod=producer(),env=prod.current(p,{nonce:'n'.repeat(32),over});
  validateHeader(env,{now:T,expected:prod.identity,nonce:'n'.repeat(32),verify:prod.verify,watermark:null});
  return validateCurrent(env,{now:T},p.meta,null);
}
test('F1 signed readiness must agree with the content it labels',()=>{
  a.ok(accepts(publication({structural:false})));
  a.ok(accepts(publication(),{readiness:'full_analysis_ready'}));
  a.throws(()=>accepts(publication(),{readiness:'context_ready_analysis_pending'}),/READINESS_INCONSISTENT/);
  const zones=publication({structural:false});zones.unsupported_zones=['zone:1'];
  a.throws(()=>accepts(zones),/READINESS_INCONSISTENT/);
  const missing=publication({structural:false});missing.unavailable=missing.unavailable.filter(c=>c!=='liquidity');
  a.throws(()=>accepts(missing),/READINESS_INCONSISTENT/);
});

const OLD={completedAt:T-60000,completedExpiresAt:T+30000};
async function cutoff(patch,event=2){
  const r=await consumerRig(OLD);r.setNow(T+1000);const calls=r.f.calls.length;
  const next=publication({time:T+1000,sequence:2,structural:true});
  Object.assign(next.meta,patch);next.payload.expiresAt=next.meta.originalExpiresAt=Math.min(next.meta.providerExpiresAt,next.meta.serverLeaseExpiresAt,next.meta.completedExpiresAt);
  next.response.expiresAt=Math.min(next.response.expiresAt,next.meta.originalExpiresAt);
  const out=await r.send(next,event);return {out,calls,r};
}
test('F2 a later cutoff with the same provider receipt and completed candle cannot mint a lease',async()=>{
  const {out,calls,r}=await cutoff({providerObservedAt:T,completedAt:T-60000,providerExpiresAt:T+10000,completedExpiresAt:T+30000,serverLeaseExpiresAt:T+21000});
  a.equal(out.status,'STOPPED');a.equal(out.error,'NO_NEW_CAUSAL_EVIDENCE');a.equal(r.f.calls.length,calls);a.equal(r.f.journal().expiresAt,T+10000);
});
test('F2 an unchanged observation cannot be given a later deadline',async()=>{
  let x=await cutoff({providerObservedAt:T,completedAt:T-30000,providerExpiresAt:T+11000,completedExpiresAt:T+30000,serverLeaseExpiresAt:T+21000});
  a.equal(x.out.error,'PROVIDER_RENEWAL');a.equal(x.r.f.calls.length,x.calls);
  x=await cutoff({providerObservedAt:T+500,completedAt:T-60000,providerExpiresAt:T+10500,completedExpiresAt:T+31000,serverLeaseExpiresAt:T+21000});
  a.equal(x.out.error,'COMPLETED_RENEWAL');a.equal(x.r.f.calls.length,x.calls);
});
test('F2 control: a new completed candle with its provider deadline unchanged is accepted',async()=>{
  const {out}=await cutoff({providerObservedAt:T,completedAt:T-30000,providerExpiresAt:T+10000,completedExpiresAt:T+30000,serverLeaseExpiresAt:T+21000});
  a.equal(out.status,'SYNCED',JSON.stringify(out));
});

test('R5 a pairing transcript signed by another key, or altered after signing, is refused',()=>{
  const v=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures','b06-contract-vectors.json'),'utf8'));
  const {createPairing}=wire();
  const open=()=>createPairing({offer:v.pairing.offer,secret:Buffer.from(v.pairing.secret_hex,'hex'),pinnedKeyId:v.pairing.offer.key_id,clientNonce:v.pairing.client_nonce});
  const {signature,...echo}=v.pairing.signed_transcript;
  const {sign,generateKeyPairSync}=require('node:crypto');
  const other=generateKeyPairSync('ec',{namedCurve:'P-256'}).privateKey;
  const forged=sign('sha256',Buffer.from(require('../p04/publication-envelope').canonical(echo),'ascii'),{key:other,dsaEncoding:'ieee-p1363'}).toString('base64');
  a.ok(open().accept(v.pairing.signed_transcript));
  for(const bad of [{...echo,signature:forged},{...echo,signature:signature.slice(0,-4)+'AAAA'},{...echo,audience:'chrome-extension://'+'b'.repeat(32),signature},{...echo}])
    a.throws(()=>open().accept(bad),/PAIRING_AUTH/);
});

test('R11 the freshness label also follows the lifecycle, not only the watermark',async()=>{
  const r=rig();await synced(r);a.equal(r.service.view().freshness,'fresh');
  await r.f.controller.invalidate();// local block: no producer event, no watermark change
  a.equal(r.service.view().freshness,'stale');
});

test('S1 authority revoked in permit continuation cannot reach first mutation',async()=>{
  let armed=false;
  const r=rig({port:async(x,real)=>real.apply({...x,recheck:async()=>{
    const p=await x.recheck();
    return {...p,assert:()=>{
      p.assert();
      if(!armed){armed=true;queueMicrotask(()=>r.service.disconnect());}
    }};
  }})});
  await ready(r);const out=await r.service.sync();
  a.equal(armed,true);a.equal(out.status,'STOPPED');a.equal(r.f.calls.length,0);preserved(r.f);
});
test('S1 expiry in permit continuation cannot reach first mutation',async()=>{
  let armed=false;
  const r=rig({port:async(x,real)=>real.apply({...x,recheck:async()=>{
    const p=await x.recheck();
    return {...p,assert:()=>{
      p.assert();
      if(!armed){armed=true;queueMicrotask(()=>r.setNow(p.expiresAt));}
    }};
  }})});
  await ready(r);const out=await r.service.sync();
  a.equal(armed,true);a.equal(out.status,'STOPPED');a.equal(r.f.calls.length,0);preserved(r.f);
});

test('disconnect revokes Sync but permits independently verified explicit Clear',async()=>{
  const r=rig();await synced(r);const calls=r.f.calls.length;
  r.service.disconnect();await settle();
  a.equal(r.service.view().canSync,false);
  a.equal(r.f.calls.length,calls);
  a.equal(r.service.view().canClear,true);
  a.equal((await r.service.clear()).status,'CLEARED');
  a.equal(r.f.journal().registry.entries.length,0);preserved(r.f);
});

test('wired Clear disconnect during first actual mock removal preserves protected IDs and stops later removals',async()=>{
  const entered=gate(),release=gate();let count=0;
  const r=rig({afterRemove:async()=>{if(++count===1){entered.open();await release.promise;}}});
  await synced(r);const before=[...r.f.m.keys()].sort();
  const pending=r.service.clear();await entered.promise;
  r.service.disconnect();release.open();
  a.equal((await pending).status,'STOPPED');
  a.equal(count,1);a.equal(r.f.calls.filter(c=>c==='remove').length,1);
  a.deepEqual([...r.f.m.keys()].filter(id=>r.f.user.includes(id)).sort(),[...r.f.user].sort());
  a.equal(r.f.m.size,before.length-1);a.ok(r.f.journal().pending);preserved(r.f);
});
