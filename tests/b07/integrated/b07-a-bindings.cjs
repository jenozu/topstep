'use strict';
const a=require('node:assert/strict');
const {createConsumer}=require('../../../p04/publication-envelope');
const {T,clone,setup,publication}=require('../../fixtures/p04-fixtures');
const {producer,nonceFactory}=require('../../fixtures/b06-envelopes');

function rig(){
  const first=publication();
  const f=setup(first);
  const prod=producer();
  let now=first.meta.issuedAt;
  const identity=first.meta;
  const consumer=createConsumer({
    controller:f.controller,
    clock:()=>now,
    verify:prod.verify,
    expectedProducer:prod.identity,
    expectedIdentity:()=>identity,
    randomNonce:nonceFactory(),
    readJournal:async()=>f.journal()
  });
  return {f,prod,consumer,setNow:x=>{now=x;f.setNow(x);}};
}

async function rejected(r,envelope,code){
  const before=[...r.f.m.keys()].sort();
  const calls=r.f.calls.length;
  const out=await r.consumer.sync(envelope,{ownerInitiated:true});
  a.notEqual(out.status,'SYNCED',JSON.stringify(out));
  a.equal(out.current,false);
  if(code)a.equal(out.error??out.rejection,code,JSON.stringify(out));
  a.equal(r.f.calls.length,calls);
  a.deepEqual([...r.f.m.keys()].sort(),before);
  return {out,callsDelta:r.f.calls.length-calls,ownedMutation:false};
}

async function currentRejected(r,p,{over={},mutate,code}={}){
  const nonce=r.consumer.requestNonce();
  const e=r.prod.current(p,{nonce,over});
  if(mutate)mutate(e);
  return rejected(r,e,code);
}

async function runA01(variantId){
  const r=rig();
  a.equal((await r.f.controller.inspect()).status,'READY');
  if(variantId==='A01.historical_signing_request')
    return currentRejected(r,publication(),{over:{purpose:'historical'},code:'UNKNOWN_SCHEMA_OR_PURPOSE'});
  if(variantId==='A01.relabel_historical_as_current')
    return currentRejected(r,publication({time:T-3600000}),{code:'EXPIRED_RESPONSE'});
  if(variantId==='A01.retimestamp_historical_as_current'){
    const p=publication({time:T-3600000});
    p.response={at:T,expiresAt:T+10000};
    return currentRejected(r,p);
  }
  throw Error('UNKNOWN_VARIANT:'+variantId);
}

async function runA02(variantId){
  const r=rig();
  a.equal((await r.f.controller.inspect()).status,'READY');
  if(variantId==='A02.historical_signed_replay')
    return currentRejected(r,publication({time:T-3600000}),{code:'EXPIRED_RESPONSE'});
  if(variantId==='A02.reconstructed_envelope_replay')
    return currentRejected(r,publication(),{mutate:e=>{delete e.signature;}});
  if(variantId==='A02.manual_envelope_replay')
    return currentRejected(r,publication(),{mutate:e=>{e.meta.snapshot_id='manual:snapshot';}});
  throw Error('UNKNOWN_VARIANT:'+variantId);
}

async function runA13(variantId){
  const r=rig();
  a.equal((await r.f.controller.inspect()).status,'READY');
  const p=publication();
  if(variantId==='A13.original_lease_extension'){
    p.meta.serverLeaseExpiresAt=T+40000;p.meta.providerExpiresAt=T+30000;p.meta.originalExpiresAt=T+30000;
  }else if(variantId==='A13.provider_bound_extension'){
    p.meta.providerExpiresAt=T+30000;p.meta.originalExpiresAt=T+10000;
  }else if(variantId==='A13.completed_bound_extension'){
    p.meta.completedExpiresAt=T+120000;p.meta.originalExpiresAt=T+30000;
  }else if(variantId==='A13.response_after_prior_expiry'){
    p.response={at:T+10000,expiresAt:T+10001};r.setNow(T+10000);
  }else throw Error('UNKNOWN_VARIANT:'+variantId);
  return currentRejected(r,p);
}

async function runA15(variantId){
  const r=rig();
  a.equal((await r.f.controller.inspect()).status,'READY');
  const p=publication();
  if(variantId==='A15.other_publication')return currentRejected(r,p,{mutate:e=>{e.meta.snapshot_id='snapshot:other';}});
  if(variantId==='A15.other_session')return currentRejected(r,publication({session:'session:other'}),{code:'EXACT_IDENTITY_MISMATCH'});
  if(variantId==='A15.other_contract')return currentRejected(r,publication({contract:'MNQU27'}),{code:'EXACT_IDENTITY_MISMATCH'});
  if(variantId==='A15.other_chart_scope')return currentRejected(r,p,{over:{audience:'extension:other'},code:'AUDIENCE_MISMATCH'});
  if(variantId==='A15.other_request'){
    const n=r.consumer.requestNonce();
    return rejected(r,r.prod.current(p,{nonce:'B'.repeat(32)}),'NONCE_MISMATCH');
  }
  throw Error('UNKNOWN_VARIANT:'+variantId);
}

async function runT09(variantId){
  const r=rig();
  a.equal((await r.f.controller.inspect()).status,'READY');
  const over={};
  if(variantId==='T09.missing_sidecar')over.readiness=null;
  else if(variantId==='T09.mismatched_sidecar')over.readiness='historical';
  else if(variantId==='T09.unverified_coverage')over.readiness='context_ready_analysis_pending';
  else if(variantId==='T09.historical_analysis_visible'){
    over.readiness='full_analysis_ready';
    const nonce=r.consumer.requestNonce();
    const out=await r.consumer.sync(r.prod.current(publication(),{nonce,over}),{ownerInitiated:true});
    return {out,callsDelta:r.f.calls.length,ownedMutation:out.status==='SYNCED',classification:out.status==='SYNCED'?'RAW_OBSERVED_BOUNDARY_GAP':'REJECTED'};
  }
  else throw Error('UNKNOWN_VARIANT:'+variantId);
  return currentRejected(r,publication(),{over});
}

module.exports={runA01,runA02,runA13,runA15,runT09};
