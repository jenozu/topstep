'use strict';
/* B06 offline publication-envelope validation + consumer adapter. Synthetic, mock chart only. */
const test=require('node:test'),a=require('node:assert/strict');
const {createConsumer,canonical,effectiveDeadline}=require('../p04/publication-envelope');
const {T,setup,preserved}=require('./fixtures/p04-fixtures');
const {producer,nonceFactory,publication}=require('./fixtures/b06-envelopes');

function rig(first=publication()){
  const f=setup(first),prod=producer();
  let currentIdentity=first.meta;
  let now=first.meta.issuedAt;
  const clock=()=>now;
  f.setNow(now);
  const consumer=createConsumer({controller:f.controller,clock,verify:prod.verify,expectedProducer:prod.identity,
    expectedIdentity:()=>currentIdentity,randomNonce:nonceFactory(),readJournal:async()=>f.journal()});
  return {f,prod,consumer,now:()=>now,identity:()=>currentIdentity,setNow:x=>{now=x;f.setNow(x);},setIdentity:p=>{currentIdentity=p.meta;f.setExpected(p);}};
}
async function ready(r){a.equal((await r.f.controller.inspect()).status,'READY');}
async function syncOk(r,pub,event=1,over={}){
  const n=r.consumer.requestNonce();
  const res=await r.consumer.sync(r.prod.current(pub,{nonce:n,event,over}),{ownerInitiated:true});
  a.equal(res.status,'SYNCED',JSON.stringify(res));return res;
}
async function reject(r,env,code){
  const res=await r.consumer.sync(env,{ownerInitiated:true});
  a.equal(res.status,'STOPPED');a.equal(res.error,code);return res;
}

test('valid signed envelope syncs all eight session lines plus structural via mock chart',async()=>{
  const r=rig();await ready(r);
  const res=await syncOk(r,publication());a.equal(res.counts.created,11);preserved(r.f);
  a.equal(r.consumer.view().watermark.event_seq,1);
});

test('owner-initiated only: no owner flag, no nonce, or reused nonce is refused without mutation',async()=>{
  const r=rig();await ready(r);
  const n=r.consumer.requestNonce(),env=r.prod.current(publication(),{nonce:n});
  a.equal((await r.consumer.sync(env)).error,'OWNER_ACTION_REQUIRED');
  a.equal((await r.consumer.sync(env,{ownerInitiated:true})).status,'SYNCED');
  a.equal((await r.consumer.sync(env,{ownerInitiated:true})).error,'NONCE_REQUIRED');
  a.equal(r.f.calls.length,11);
});

test('provenance: missing/forged signature, wrong key, issuer, instance, audience, nonce all fail closed',async()=>{
  const p=publication();
  const cases=[
    [(r,n)=>({...r.prod.current(p,{nonce:n}),signature:'AAAAAAAAAAAAAAAAAAAAAAAA'}),'SIGNATURE_INVALID'],
    [(r,n)=>{const e=r.prod.current(p,{nonce:n});e.payload.lines[0].price+=0.25;return e;},'SIGNATURE_INVALID'],
    [(r,n)=>producer().current(p,{nonce:n}),'SIGNATURE_INVALID'],
    [(r,n)=>r.prod.current(p,{nonce:n,over:{issuer:'other'}}),'PROVENANCE_MISMATCH'],
    [(r,n)=>r.prod.current(p,{nonce:n,over:{key_id:'other'}}),'PROVENANCE_MISMATCH'],
    [(r,n)=>r.prod.current(p,{nonce:n,over:{instance_id:'instance:other'}}),'INSTANCE_MISMATCH'],
    [(r,n)=>r.prod.current(p,{nonce:n,over:{audience:'extension:other'}}),'AUDIENCE_MISMATCH'],
    [(r,n)=>r.prod.current(p,{nonce:n+'x'}),'NONCE_MISMATCH'],
    [(r,n)=>{const e=r.prod.current(p,{nonce:n});delete e.signature;return e;},'INVALID_ENVELOPE_FIELDS'],
    [(r,n)=>r.prod.current(p,{nonce:n,over:{schema_version:1}}),'UNKNOWN_SCHEMA_OR_PURPOSE'],
    [(r,n)=>r.prod.current(p,{nonce:n,over:{schema_version:3}}),'UNKNOWN_SCHEMA_OR_PURPOSE'],
    [(r,n)=>r.prod.current(p,{nonce:n,over:{purpose:'historical'}}),'UNKNOWN_SCHEMA_OR_PURPOSE'],
    [(r,n)=>r.prod.current(p,{nonce:n,over:{extra:1}}),'INVALID_ENVELOPE_FIELDS'],
  ];
  for(const [make,code] of cases){
    const r=rig();await ready(r);const n=r.consumer.requestNonce();
    await reject(r,make(r,n),code);a.equal(r.f.calls.length,0,code);
  }
});

test('missing or expired original deadlines fail closed with strict equality rejection',async()=>{
  const mk=(f)=>{const p=publication();f(p);return p;};
  const cases=[
    [mk(p=>delete p.meta.serverLeaseExpiresAt),0,'MISSING_SERVERLEASEEXPIRESAT'],
    [mk(p=>p.meta.providerExpiresAt=null),0,'MISSING_PROVIDEREXPIRESAT'],
    [mk(p=>delete p.meta.completedExpiresAt),0,'MISSING_COMPLETEDEXPIRESAT'],
    [mk(p=>{p.meta.serverLeaseExpiresAt=T+5000;}),5000,'SERVER_LEASE_EXPIRED'],
    [mk(p=>{p.meta.providerExpiresAt=T+4000;p.meta.originalExpiresAt=T+4000;}),4000,'PROVIDER_EXPIRED'],
    [mk(p=>{p.meta.completedExpiresAt=T+3000;p.meta.originalExpiresAt=T+3000;}),3000,'COMPLETED_CANDLE_EXPIRED'],
    [mk(p=>{p.meta.originalExpiresAt=T+20000;}),0,'ORIGINAL_EXPIRY_MISMATCH'],
    [mk(p=>{p.response.expiresAt=T+16000;}),0,'RESPONSE_EXTENDS_ORIGINAL'],
    [mk(p=>{p.response.at=T+1;}),0,'FUTURE_RESPONSE'],
    [mk(()=>{}),10000,'EXPIRED_RESPONSE'],
    [mk(p=>{p.meta.issuedAt=T+1;}),0,'FUTURE_PUBLICATION'],
  ];
  for(const [p,dt,code] of cases){
    const r=rig();await ready(r);r.setNow(T+dt);const n=r.consumer.requestNonce();
    await reject(r,r.prod.current(p,{nonce:n}),code);a.equal(r.f.calls.length,0,code);
  }
});

test('effective deadline is the minimum of all original bounds and never extends',()=>{
  const p=publication();
  a.equal(effectiveDeadline(p.meta,p.response,p.payload),T+10000);
  a.equal(effectiveDeadline({...p.meta,completedExpiresAt:T+1},p.response,p.payload),T+1);
});

test('exact contract/rollover/session identity mismatch and namespace spoof fail closed',async()=>{
  for(const [patch,code] of [[{contract:'MNQM27',contract_id:'SYNTH:MNQ:MNQM27'},'EXACT_IDENTITY_MISMATCH'],[{rollover_id:'roll:2'},'EXACT_IDENTITY_MISMATCH'],
    [{session_id:'session:2'},'EXACT_IDENTITY_MISMATCH'],[{trading_date:'2027-01-16'},'EXACT_IDENTITY_MISMATCH'],[{namespace:'projectx'},'EXACT_IDENTITY_MISMATCH']]){
    const r=rig();await ready(r);const p=publication();Object.assign(p.meta,patch);
    const n=r.consumer.requestNonce();await reject(r,r.prod.current(p,{nonce:n}),code);a.equal(r.f.calls.length,0);
  }
});

test('sequence/event replay and regression rejected; revision supersession accepted in chain',async()=>{
  const r=rig();await ready(r);
  await syncOk(r,publication(),5);
  // Replay of an older event sequence.
  let n=r.consumer.requestNonce();
  await reject(r,r.prod.current(publication(),{nonce:n,event:4}),'EVENT_SEQ_REGRESSION');
  // Same event, different snapshot: event reuse.
  r.setNow(T+1000);n=r.consumer.requestNonce();
  await reject(r,r.prod.current(publication({time:T+1000,sequence:2}),{nonce:n,event:5}),'EVENT_SEQ_REUSED');
  // Canonical sequence regression with newer event.
  n=r.consumer.requestNonce();const older=publication({sequence:0});
  const res=await r.consumer.sync(r.prod.current(older,{nonce:n,event:6}),{ownerInitiated:true});a.equal(res.status,'STOPPED');
  // Revision 1 superseding the accepted snapshot at same cutoff.
  r.f.setNow(T+1000);
  const base=publication();const rev=publication({sequence:2});
  rev.meta.revision=1;rev.meta.supersedes_id=base.meta.snapshot_id;rev.meta.snapshot_id='snapshot:rev1';
  const r2=rig(base);await ready(r2);await syncOk(r2,base,1);
  await syncOk(r2,rev,2);
  // Broken revision chain.
  const bad=publication({sequence:3});bad.meta.revision=2;bad.meta.supersedes_id='snapshot:unknown';bad.meta.snapshot_id='snapshot:rev2';
  n=r2.consumer.requestNonce();const b=await r2.consumer.sync(r2.prod.current(bad,{nonce:n,event:3}),{ownerInitiated:true});
  a.equal(b.status,'STOPPED');preserved(r2.f);
});

test('signed invalidation latches; same-event current replay is rejected afterwards',async()=>{
  const r=rig();await ready(r);await syncOk(r,publication(),1);
  let n=r.consumer.requestNonce();
  const inv=await r.consumer.sync(r.prod.noncurrent({nonce:n,event:2,at:T,expiresAt:T+5000}),{ownerInitiated:true});
  a.equal(inv.status,'INVALIDATED_RETAINED');a.equal(r.f.journal().registry.entries.length,11);a.equal(r.f.calls.length,11);preserved(r.f);
  n=r.consumer.requestNonce();
  await reject(r,r.prod.current(publication(),{nonce:n,event:2}),'INVALIDATED_EVENT');
  n=r.consumer.requestNonce();
  await reject(r,r.prod.current(publication(),{nonce:n,event:1}),'EVENT_SEQ_REGRESSION');
});

test('refresh never renews the lease: re-sent same snapshot with later response keeps original expiry',async()=>{
  const r=rig();await ready(r);await syncOk(r,publication(),1);
  const exp=r.f.journal().expiresAt;a.equal(exp,T+10000);
  r.setNow(T+9999);const rr=await r.consumer.refresh();a.equal(rr.error,'FRESH_OWNER_SYNC_REQUIRED');await syncOk(r,publication(),1);a.equal(r.f.journal().expiresAt,exp);
  r.setNow(T+10000);a.equal(r.consumer.view().current,false);
  const e=await r.consumer.refresh();a.notEqual(e.status,'SYNCED');
});

test('canonical encoding is key-order independent and rejects non-finite numbers',()=>{
  a.equal(canonical({b:1,a:[2,{d:null,c:'x'}]}),canonical({a:[2,{c:'x',d:null}],b:1}));
  a.throws(()=>canonical({x:NaN}),/CANONICAL_NUMBER/);
  a.throws(()=>canonical({x:new Date()}),/CANONICAL_TYPE/);
});

/* B07 T14 regression: final-level freeze must survive a controller/consumer restart. */
function restart(r){
  const c=r.f.create();
  const consumer=createConsumer({controller:c,clock:()=>r.now(),verify:r.prod.verify,expectedProducer:r.prod.identity,
    expectedIdentity:()=>r.identity(),randomNonce:nonceFactory(),readJournal:async()=>r.f.journal()});
  return {...r,consumer,controller:c};
}
async function finalised(){
  const r=rig();await ready(r);
  await syncOk(r,publication(),1);                       // london/prior-day already final
  const fin=publication({time:T+2000,sequence:2,final:true});r.setNow(T+2000);
  await syncOk(r,fin,2);                                 // all eight session lines final
  a.equal(r.f.journal().finals.ids.length,8);
  return r;
}
test('T14: after restart, a freshly signed publication changing a frozen final is rejected',async()=>{
  const r=restart(await finalised());a.equal((await r.controller.inspect()).status,'READY');const before=r.f.calls.length;
  const changed=publication({time:T+4000,sequence:3,final:true,step:0.25});r.setNow(T+4000);
  const n=r.consumer.requestNonce();
  const res=await r.consumer.sync(r.prod.current(changed,{nonce:n,event:3}),{ownerInitiated:true});
  a.equal(res.status,'STOPPED');a.equal(res.rejection,'FINAL_CONSISTENCY_UNPROVEN');a.equal(r.f.calls.length,before);
  a.equal(res.current,false);preserved(r.f);
  // Unchanged finals in same scope still sync after restart (record preserved through clear).
  const same=publication({time:T+5000,sequence:4,final:true});r.setNow(T+5000);
  const r2=restart(r);a.equal((await r2.controller.inspect()).status,'READY');
  await syncOk(r2,same,4);
});
test('T14: missing or corrupt persisted finals record fails closed when scope has earlier syncs',async()=>{
  for(const [mut,code] of [[j=>{delete j.finals;},'FINALS_RECORD_MISSING'],[j=>{j.finals=null;},'FINALS_RECORD_MISSING'],
    [j=>{j.finals.scope='other';},'FINALS_RECORD_MISSING']]){
    const r=await finalised();const j=r.f.journal();mut(j);r.f.setJournal(j);
    const q=restart(r);const next=publication({time:T+4000,sequence:3,final:true});q.setNow(T+4000);
    const n=q.consumer.requestNonce();
    const res=await q.consumer.sync(q.prod.current(next,{nonce:n,event:3}),{ownerInitiated:true});
    a.equal(res.status,'STOPPED',code);a.equal(res.rejection,code);
  }
  const r=await finalised();const j=r.f.journal();j.finals.ids=['bad id!'];r.f.setJournal(j);
  const q=restart(r);q.setNow(T+4000);const n=q.consumer.requestNonce();
  const res=await q.consumer.sync(q.prod.current(publication({time:T+4000,sequence:3,final:true}),{nonce:n,event:3}),{ownerInitiated:true});
  a.equal(res.status,'STOPPED');a.equal(res.error,'INVALID_FINALS_RECORD');
});
