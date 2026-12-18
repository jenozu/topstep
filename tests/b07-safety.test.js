'use strict';
/* B07 / P05 synthetic integrated chart-safety tests (Trade Brain PR11 scenario IDs in brackets).
 * Synthetic only: in-process ECDSA producer, mock TopstepX/TradingView chart, in-memory journal.
 * No transport, pairing, permissions, real chart, ProjectX or browser activation. */
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createConsumer}=require('../p04/publication-envelope');
const {cats}=require('../p04/mock-sync');
const {T,clone,setup,preserved}=require('./fixtures/p04-fixtures');
const {producer,nonceFactory,publication}=require('./fixtures/b06-envelopes');

/* Rig: one fake chart + journal; consumers can be re-created to simulate an extension restart. */
function rig(first=publication(),prod=producer()){
  const f=setup(first);let now=first.meta.issuedAt,identity=first.meta;
  const make=(ctrl=f.controller)=>createConsumer({controller:ctrl,clock:()=>now,verify:prod.verify,expectedProducer:prod.identity,
    expectedIdentity:()=>identity,randomNonce:nonceFactory(),readJournal:async()=>f.journal()});
  const r={f,prod,consumer:make(),
    setNow:x=>{now=x;f.setNow(x);},
    setIdentity:p=>{identity=p.meta;f.setExpected(p);},
    restart:()=>{const ctrl=f.create();r.controller=ctrl;r.consumer=make(ctrl);return r.consumer;}};
  r.controller=f.controller;return r;
}
const ready=async r=>a.equal((await r.controller.inspect()).status,'READY');
const owned=r=>[...r.f.m.keys()].filter(k=>!r.f.user.includes(k)).sort();
const registryIds=r=>r.f.journal().registry.entries.map(e=>e.entity).sort();
/* Original user ID set is exactly preserved and every non-user drawing is registry-owned. */
function idSet(r){a.deepEqual(r.f.user.filter(x=>r.f.m.has(x)),r.f.user);preserved(r.f);a.deepEqual(owned(r),registryIds(r));}
async function sync(r,pub,{event=1,over={},nonce,owner=true,categories}={}){
  const n=r.consumer.requestNonce();
  return r.consumer.sync(r.prod.current(pub,{nonce:nonce??n,event,over}),{ownerInitiated:owner,categories});
}
async function ok(r,pub,opts){const res=await sync(r,pub,opts);a.equal(res.status,'SYNCED',JSON.stringify(res));return res;}
/* A rejection never mutates: no raw chart call and identical drawing set. */
async function refused(r,res,code){
  const before=r.f.calls.length,keys=[...r.f.m.keys()].sort();
  const out=await res;a.notEqual(out.status,'SYNCED');a.equal(out.current,false);
  if(code)a.equal(out.error??out.rejection,code,JSON.stringify(out));
  a.equal(r.f.calls.length,before);a.deepEqual([...r.f.m.keys()].sort(),keys);idSet(r);return out;
}
/* Deterministic fault hook: fire `fn` once, immediately after the first owned shape is created. */
function afterFirstCreate(r,fn){const set=r.f.m.set.bind(r.f.m);let fired=false;
  r.f.m.set=(k,v)=>{const out=set(k,v);if(!fired&&!r.f.user.includes(k)){fired=true;fn();}return out;};}

// ---- Exact drawing ownership / user-drawing preservation / original ID-set preservation ----
test('[P01] owner sync creates exactly 11 owned lines; original user IDs untouched and never read',async()=>{
  const r=rig();await ready(r);const before=[...r.f.m.keys()];
  const res=await ok(r,publication());a.equal(res.counts.created,11);a.equal(r.f.calls.length,11);
  a.equal(owned(r).length,11);idSet(r);a.deepEqual(before,r.f.user);
});

test('[P02][duplicate sync] identical publication re-synced with fresh nonce is a zero-mutation no-op',async()=>{
  const r=rig();await ready(r);await ok(r,publication());const ids=owned(r),entries=r.f.journal().registry.entries;
  for(let i=0;i<3;i++){const res=await ok(r,publication());a.equal(res.counts.unchanged,11);}
  a.equal(r.f.calls.length,11);a.deepEqual(owned(r),ids);a.deepEqual(r.f.journal().registry.entries,entries);a.equal(r.f.journal().expiresAt,T+10000);idSet(r);
});

test('[P03][P04] stable canonical IDs across update and finalization; no re-creation',async()=>{
  const r=rig();await ready(r);await ok(r,publication());const ids=owned(r);
  r.setNow(T+1000);let res=await ok(r,publication({time:T+1000,sequence:2,step:0.25}),{event:2});a.equal(res.counts.updated,2);a.equal(res.counts.created,0);
  r.setNow(T+2000);res=await ok(r,publication({time:T+2000,sequence:3,step:0.25,final:true}),{event:3});a.equal(res.counts.created,0);
  a.deepEqual(owned(r),ids);idSet(r);
});

test('[P05][P06] category hide and unavailable pair remove only owned drawings',async()=>{
  const r=rig();await ready(r);await ok(r,publication());
  let res=await ok(r,publication(),{categories:cats.filter(c=>c!=='london')});a.equal(res.counts.removed,2);idSet(r);
  r.setNow(T+1000);res=await ok(r,publication({time:T+1000,sequence:2,missing:['overnight']}),{event:2,categories:cats.filter(c=>c!=='london')});
  a.equal(res.counts.removed,2);a.equal(owned(r).length,7);idSet(r);
});

test('[F11] user baseline drift (new manual drawing) stops before any mutation',async()=>{
  const r=rig();await ready(r);await ok(r,publication());
  r.f.m.set('manual-c',null);r.f.user.push('manual-c');
  const before=r.f.calls.length;r.setNow(T+1000);
  const res=await sync(r,publication({time:T+1000,sequence:2,step:0.25}),{event:2});
  a.equal(res.status,'STOPPED');a.equal(r.f.calls.length,before);a.ok(r.f.m.has('manual-c'));preserved(r.f);
});

test('[F11] tampered ownership marker on an owned line stops; no guessed removal',async()=>{
  const r=rig();await ready(r);await ok(r,publication());
  r.f.m.get(owned(r)[0]).tamper();const before=r.f.calls.length,keys=[...r.f.m.keys()];
  r.setNow(T+1000);const res=await sync(r,publication({time:T+1000,sequence:2,step:0.25}),{event:2});
  a.equal(res.status,'STOPPED');a.equal(r.f.calls.length,before);a.deepEqual([...r.f.m.keys()],keys);preserved(r.f);
});

test('[F12] create returning an existing user ID is not adopted and nothing is cleaned up',async()=>{
  const r=rig();await ready(r);r.f.setFailure('collision');
  const res=await sync(r,publication());a.equal(res.status,'STOPPED');a.equal(res.error,'CREATE_ID_UNVERIFIED');
  a.equal(r.f.calls.length,1);a.deepEqual([...r.f.m.keys()],r.f.user);a.equal(r.f.journal().registry.entries.length,0);a.equal(r.f.journal().pending,true);
});

// ---- Permission / provenance failures and historical-report rejection ----
test('[A01][A02] historical report: historical purpose, relabelled-as-current old report and fresh-time replay are rejected',async()=>{
  const r=rig();await ready(r);const hist=publication({time:T-3600000});
  await refused(r,sync(r,publication(),{over:{purpose:'historical'}}),'UNKNOWN_SCHEMA_OR_PURPOSE');
  await refused(r,sync(r,publication(),{over:{purpose:'historical_report'}}),'UNKNOWN_SCHEMA_OR_PURPOSE');
  await refused(r,sync(r,hist),'EXPIRED_RESPONSE');
  const restamped=clone(hist);restamped.response={at:T,expiresAt:T+10000};// fresh wall time, original deadlines kept
  await refused(r,sync(r,restamped));
  await refused(r,sync(r,publication(),{over:{context_current:false}}),'INVALID_ENVELOPE_FIELDS');
  a.equal(r.f.calls.length,0);
});

test('[A03][A04][A05] tampered price/readiness, impostor key, nonce replay and wrong audience all rejected',async()=>{
  const r=rig();await ready(r);
  let n=r.consumer.requestNonce();let e=r.prod.current(publication(),{nonce:n});e.payload.lines[0].price+=0.25;
  await refused(r,r.consumer.sync(e,{ownerInitiated:true}),'SIGNATURE_INVALID');
  n=r.consumer.requestNonce();e=r.prod.current(publication(),{nonce:n});e.states[e.payload.lines[6].id]='final';
  await refused(r,r.consumer.sync(e,{ownerInitiated:true}),'SIGNATURE_INVALID');
  n=r.consumer.requestNonce();await refused(r,r.consumer.sync(producer().current(publication(),{nonce:n}),{ownerInitiated:true}),'SIGNATURE_INVALID');
  await refused(r,sync(r,publication(),{over:{audience:'extension:other'}}),'AUDIENCE_MISMATCH');
  n=r.consumer.requestNonce();const good=r.prod.current(publication(),{nonce:n});
  a.equal((await r.consumer.sync(good,{ownerInitiated:true})).status,'SYNCED');
  r.consumer.requestNonce();await refused(r,r.consumer.sync(good,{ownerInitiated:true}),'NONCE_MISMATCH');
});

test('[A06] malformed envelopes each independently rejected (unknown version/field, non-finite price, depth)',async()=>{
  const p=publication();
  const variants=[
    [{over:{schema_version:1}},'UNKNOWN_SCHEMA_OR_PURPOSE'],[{over:{schema_version:3}},'UNKNOWN_SCHEMA_OR_PURPOSE'],[{over:{unknown:1}},'INVALID_ENVELOPE_FIELDS'],
    [{mut:e=>{e.payload.lines[0].price=Infinity;}},'SIGNATURE_INVALID'],[{mut:e=>{e.payload.lines[0].price=NaN;}},'SIGNATURE_INVALID'],
    [{mut:e=>{let o={};e.meta.deep=o;for(let i=0;i<12;i++){o.x={};o=o.x;}}},'SIGNATURE_INVALID'],
  ];
  for(const [v,code] of variants){
    const r=rig();await ready(r);const n=r.consumer.requestNonce();const e=r.prod.current(p,{nonce:n,over:v.over||{}});if(v.mut)v.mut(e);
    await refused(r,r.consumer.sync(e,{ownerInitiated:true}),code);
  }
  // Signed (validly) but internally malformed payload is still rejected by the plan validator.
  const r=rig();await ready(r);const bad=clone(p);bad.payload.lines.push(clone(bad.payload.lines[0]));
  const out=await sync(r,bad);a.notEqual(out.status,'SYNCED');a.equal(r.f.calls.length,0);idSet(r);
});

test('[A11][A12] verifier exceptions and non-true results fail closed; consumer module opens no transport',async()=>{
  for(const verify of [()=>{throw Error('boom');},()=>1,()=>'true',()=>undefined]){
    const r=rig();await ready(r);const n=r.consumer.requestNonce();
    const c=createConsumer({controller:r.controller,clock:()=>T,verify,expectedProducer:r.prod.identity,expectedIdentity:()=>publication().meta,randomNonce:()=>n,readJournal:async()=>r.f.journal()});
    c.requestNonce();await refused(r,c.sync(r.prod.current(publication(),{nonce:n}),{ownerInitiated:true}),'SIGNATURE_INVALID');
  }
  for(const file of ['p04/publication-envelope.js','p04/mock-sync.js','p04/mock-adapter.js']){
    const src=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
    for(const banned of [/\bfetch\s*\(/,/XMLHttpRequest/,/WebSocket/,/require\(['"](node:)?(http|https|net|tls|dgram|child_process)['"]\)/,/chrome\.(runtime|tabs|scripting|permissions)/,/\/api\/state/,/placeOrder|\/order|accountId|\/account/i])
      a.ok(!banned.test(src),file+' must not reference '+banned);
  }
});

test('[A14] no owner gesture: background/timer sync without owner flag is refused without mutation',async()=>{
  const r=rig();await ready(r);
  for(const opts of [undefined,{},{ownerInitiated:'true'},{ownerInitiated:1}]){
    const n=r.consumer.requestNonce();await refused(r,r.consumer.sync(r.prod.current(publication(),{nonce:n}),opts),'OWNER_ACTION_REQUIRED');
  }
  const r2=rig();await ready(r2);await refused(r2,r2.consumer.sync(r2.prod.current(publication(),{nonce:'A'.repeat(32)}),{ownerInitiated:true}),'NONCE_REQUIRED');
});

test('[A15] envelope bound to another nonce/request or instance is rejected',async()=>{
  const r=rig();await ready(r);
  await refused(r,sync(r,publication(),{nonce:'B'.repeat(32)}),'NONCE_MISMATCH');
  await refused(r,sync(r,publication(),{over:{instance_id:'instance:other'}}),'INSTANCE_MISMATCH');
  await refused(r,sync(r,publication(),{over:{issuer:'other'}}),'PROVENANCE_MISMATCH');
});

// ---- Stale or expired publication ----
test('[T01][T02][T03][T04] exact equality at each original deadline rejects; one ms earlier is accepted',async()=>{
  const shape=(field,at)=>{const p=publication();const m=p.meta;
    if(field!=='response'){m[field]=at;m.originalExpiresAt=Math.min(m.providerExpiresAt,m.serverLeaseExpiresAt,m.completedExpiresAt);}
    p.response.expiresAt=Math.min(p.response.expiresAt,m.originalExpiresAt,at);p.payload.expiresAt=m.originalExpiresAt;return p;};
  for(const [field,code] of [['serverLeaseExpiresAt','SERVER_LEASE_EXPIRED'],['providerExpiresAt','PROVIDER_EXPIRED'],['completedExpiresAt','COMPLETED_CANDLE_EXPIRED'],['response','EXPIRED_RESPONSE']]){
    const at=T+7000;
    let r=rig();await ready(r);r.setNow(at-1);a.equal((await sync(r,shape(field,at))).status,'SYNCED',field);
    r=rig();await ready(r);r.setNow(at);const out=await refused(r,sync(r,shape(field,at)));
    a.ok([code,'EXPIRED_RESPONSE'].includes(out.error),field+' '+out.error);
  }
});

test('[T05][A13] missing deadline, future issue and extended-lease restatement of same snapshot rejected',async()=>{
  let r=rig();await ready(r);const p=publication();delete p.meta.completedExpiresAt;
  await refused(r,sync(r,p),'MISSING_COMPLETEDEXPIRESAT');
  r=rig();await ready(r);const fut=publication();fut.meta.issuedAt=T+1;await refused(r,sync(r,fut),'FUTURE_PUBLICATION');
  r=rig();await ready(r);await ok(r,publication());
  const ext=publication();ext.meta.serverLeaseExpiresAt=T+40000;ext.meta.providerExpiresAt=T+30000;ext.meta.originalExpiresAt=T+30000;
  ext.response.expiresAt=T+25000;ext.payload.expiresAt=T+30000;
  r.setNow(T+9000);const out=await sync(r,ext,{event:2});a.notEqual(out.status,'SYNCED');a.equal(r.f.journal().expiresAt<=T+10000,true);
});

test('[T10] expired publication retained in memory: refresh/category toggle after expiry gives no current authority',async()=>{
  const r=rig();await ready(r);await ok(r,publication());const calls=r.f.calls.length;
  r.setNow(T+10000);a.equal(r.consumer.view().current,false);
  for(const c of [undefined,['prior-day']]){const out=await r.consumer.refresh(c);a.notEqual(out.status,'SYNCED');a.equal(out.current,false);}
  a.equal(r.consumer.view().current,false);
  // Re-submitting the same (now expired) envelope with a fresh nonce is rejected; no new create.
  const out=await sync(r,publication());a.notEqual(out.status,'SYNCED');
  a.equal(r.f.calls.length,calls,'post-expiry must not mutate');idSet(r);
});

// ---- Disconnect ----
test('[T07] disconnect: chart contract lost at sync time stops with zero calls; delayed old response rejected after reconnect',async()=>{
  const r=rig();await ready(r);const n=r.consumer.requestNonce();const delayed=r.prod.current(publication(),{nonce:n});
  r.f.setSymbol('');// chart disconnected / no symbol
  const out=await r.consumer.sync(delayed,{ownerInitiated:true});a.equal(out.status,'STOPPED');a.equal(r.f.calls.length,0);
  r.f.setSymbol('MNQH27');
  await refused(r,r.consumer.sync(delayed,{ownerInitiated:true}),'NONCE_REQUIRED');
  r.consumer.requestNonce();await refused(r,r.consumer.sync(delayed,{ownerInitiated:true}),'NONCE_MISMATCH');
});

test('[F01] disconnect immediately after first create: stop, pending retained, no further call, no auto cleanup',async()=>{
  const r=rig();await ready(r);afterFirstCreate(r,()=>r.f.setSymbol(''));
  const out=await sync(r,publication());a.equal(out.status,'STOPPED');
  a.deepEqual(r.f.calls,['create']);a.equal(r.f.journal().pending,true);a.equal(owned(r).length,1);preserved(r.f);
  r.f.setSymbol('MNQH27');const n=r.f.calls.length;
  const again=await sync(r,publication());a.equal(again.status,'STOPPED');a.equal(r.f.calls.length,n);a.equal(owned(r).length,1);
});

// ---- Partial mutation and recovery ----
test('[F02] first create takes effect but throws: one raw call, pending journal, residual line retained',async()=>{
  const r=rig();await ready(r);r.f.setFailure('createAfter');
  const out=await sync(r,publication());a.equal(out.status,'STOPPED');a.deepEqual(r.f.calls,['create']);
  a.equal(r.f.journal().pending,true);a.equal(owned(r).length,1);a.equal(r.f.journal().registry.entries.length,0);preserved(r.f);
});

test('[F03][F14] symbol switch after first price update: no style or other mutation on the new scope',async()=>{
  const r=rig();await ready(r);await ok(r,publication());r.f.setFailure('switch');r.f.calls.length=0;
  r.setNow(T+1000);const out=await sync(r,publication({time:T+1000,sequence:2,step:0.25}),{event:2});
  a.equal(out.status,'STOPPED');a.deepEqual(r.f.calls,['points']);a.equal(r.f.journal().pending,true);preserved(r.f);
});

test('[F04] first owned removal takes effect then throws: no later removal',async()=>{
  const r=rig();await ready(r);await ok(r,publication());r.f.setFailure('removeAfter');r.f.calls.length=0;
  const out=await sync(r,publication(),{categories:cats.filter(c=>c!=='london')});
  a.equal(out.status,'STOPPED');a.deepEqual(r.f.calls,['remove']);a.equal(r.f.journal().pending,true);a.equal(owned(r).length,10);preserved(r.f);
});

test('[F06] post-mutation journal commit fails: pending retained, prior registry kept',async()=>{
  const r=rig();await ready(r);await ok(r,publication());const prior=r.f.journal().registry;r.f.setFailWrite();
  r.setNow(T+1000);const out=await sync(r,publication({time:T+1000,sequence:2,step:0.25}),{event:2});
  a.equal(out.status,'STOPPED');a.equal(r.f.journal().pending,true);a.deepEqual(r.f.journal().registry,prior);preserved(r.f);
});

test('[F13] expiry reaches equality right after first awaited create: no next call',async()=>{
  const r=rig();await ready(r);afterFirstCreate(r,()=>r.setNow(T+10000));
  const out=await sync(r,publication());a.equal(out.status,'STOPPED');a.deepEqual(r.f.calls,['create']);
  a.equal(r.f.journal().pending,true);a.equal(r.consumer.view().current,false);preserved(r.f);
});

// ---- Restart ----
test('[F07][A09] restart with pending journal on same chart generation: signed sync stops with zero calls',async()=>{
  const r=rig();await ready(r);r.f.setFailure('createAfter');await sync(r,publication());r.f.setFailure('');
  const n=r.f.calls.length;r.restart();
  const out=await sync(r,publication());a.equal(out.status,'STOPPED');a.equal(r.f.calls.length,n);a.equal(r.f.journal().pending,true);
  // New instance has its own nonce space: old instance's envelope/nonce does not carry across.
  a.equal(r.consumer.view().watermark,null);preserved(r.f);
});

test('[F08][F09] reload after crash: signed sync requires explicit restore; restore with fresh publication does not adopt old IDs',async()=>{
  const r=rig();await ready(r);r.f.setFailure('createAfter');await sync(r,publication());r.f.setFailure('');
  // F08: reload where a previously owned ID survives must stop.
  r.f.reload(true);r.restart();let n=r.f.calls.length;
  let out=await r.controller.restore(publication());a.equal(out.status,'STOPPED');a.equal(r.f.calls.length,n);
  // Clean reload: B06 consumer apply path refuses (explicit restore required), zero calls.
  r.f.reload();r.restart();n=r.f.calls.length;
  out=await sync(r,publication());a.equal(out.status,'STOPPED');a.equal(r.f.calls.length,n);
  r.setNow(T+1000);const fresh=publication({time:T+1000,sequence:2});
  a.equal((await r.controller.inspect()).status,'RESTORE_REQUIRED');
  const nonce=r.consumer.requestNonce();out=await r.consumer.sync(r.prod.current(fresh,{nonce,event:2}),{ownerInitiated:true,recovery:true});a.equal(out.status,'SYNCED');a.equal(out.counts.created,11);a.equal(r.f.journal().pending,false);idSet(r);
});

test('[A09][A07] restart resets event watermark but canonical journal order still rejects older publications',async()=>{
  const r=rig();await ready(r);await ok(r,publication(),{event:5});
  r.setNow(T+1000);await ok(r,publication({time:T+1000,sequence:2}),{event:6});
  r.restart();const calls=r.f.calls.length;
  const out=await sync(r,publication(),{event:1});a.notEqual(out.status,'SYNCED');a.equal(out.current,false);
  a.equal(r.f.calls.length,calls);idSet(r);
});

test('[T14] final completed level changed after restart must not be accepted as current',async()=>{
  const r=rig();await ready(r);await ok(r,publication());
  r.restart();r.setNow(T+1000);const q=publication({time:T+1000,sequence:2});q.payload.lines[0].price+=0.25;
  const out=await sync(r,q,{event:2});a.notEqual(out.status,'SYNCED');
});

test('[T14] same-instance final-level change is rejected (in-memory guard positive control)',async()=>{
  const r=rig();await ready(r);await ok(r,publication());
  r.setNow(T+1000);const q=publication({time:T+1000,sequence:2});q.payload.lines[0].price+=0.25;
  const out=await sync(r,q,{event:2});a.notEqual(out.status,'SYNCED');a.equal(out.rejection,'COMPLETED_LEVEL_CHANGED');preserved(r.f);
});

// ---- Rollover ----
test('[T11][T13] old-contract publication after synthetic rollover is rejected with zero calls on the new chart',async()=>{
  const r=rig();await ready(r);await ok(r,publication());const ownedBefore=owned(r),calls=r.f.calls.length;
  const next=publication({time:T+1000,sequence:1,contract:'MNQM27',roll:'roll:2'});r.setIdentity(next);r.f.setSymbol('MNQM27');r.setNow(T+1000);
  const out=await sync(r,publication({time:T+1000,sequence:2}),{event:2});
  a.equal(out.status,'STOPPED');a.equal(out.error,'EXACT_IDENTITY_MISMATCH');a.equal(r.f.calls.length,calls);a.deepEqual(owned(r),ownedBefore);preserved(r.f);
  for(const patch of [{session_id:'session:9'},{trading_date:'2027-01-16'},{rollover_id:'roll:9'},{namespace:'projectx'}]){
    const p=publication({time:T+1000,sequence:3,contract:'MNQM27',roll:'roll:2'});Object.assign(p.meta,patch);
    const o=await sync(r,p,{event:3});a.equal(o.status,'STOPPED');a.equal(r.f.calls.length,calls);
  }
});

// ---- Replay and supersession ----
test('[A07][A08] replay of older event, reused event with new snapshot, unknown supersession parent all rejected',async()=>{
  const r=rig();await ready(r);await ok(r,publication(),{event:3});
  await refused(r,sync(r,publication(),{event:2}),'EVENT_SEQ_REGRESSION');
  r.setNow(T+1000);await refused(r,sync(r,publication({time:T+1000,sequence:2}),{event:3}),'EVENT_SEQ_REUSED');
  const orphan=publication({time:T+1000,sequence:2});orphan.meta.revision=1;orphan.meta.supersedes_id='snapshot:unknown';
  const out=await sync(r,orphan,{event:4});a.notEqual(out.status,'SYNCED');idSet(r);
});

test('[A07] signed invalidation latches: a previously valid current response arriving later is rejected',async()=>{
  const r=rig();await ready(r);await ok(r,publication(),{event:1});
  let n=r.consumer.requestNonce();const late=r.prod.current(publication(),{nonce:n,event:1});
  r.consumer.requestNonce();// owner moves on; the late response's nonce is now stale
  n=r.consumer.requestNonce();const inv=await r.consumer.sync(r.prod.noncurrent({nonce:n,event:2,at:T,expiresAt:T+5000}),{ownerInitiated:true});
  a.equal(inv.current,false);idSet(r);a.equal(owned(r).length,11);
  r.consumer.requestNonce();await refused(r,r.consumer.sync(late,{ownerInitiated:true}),'NONCE_MISMATCH');
  await refused(r,sync(r,publication(),{event:2}),'INVALIDATED_EVENT');
  await refused(r,sync(r,publication(),{event:1}),'EVENT_SEQ_REGRESSION');
});

test('[A08] valid revision chain supersedes in place with stable IDs',async()=>{
  const base=publication(),r=rig(base);await ready(r);await ok(r,base,{event:1});const ids=owned(r);
  const rev=publication({sequence:2});rev.meta.revision=1;rev.meta.supersedes_id=base.meta.snapshot_id;rev.meta.snapshot_id='snapshot:rev1';
  await ok(r,rev,{event:2});a.deepEqual(owned(r),ids);idSet(r);
});

// ---- Duplicate / concurrent sync ----
test('[F10] two concurrent owner syncs: exactly one writer mutates; loser never mutates',async()=>{
  const r=rig();await ready(r);const p=publication();
  const n1=r.consumer.requestNonce();const s1=r.consumer.sync(r.prod.current(p,{nonce:n1}),{ownerInitiated:true});
  const n2=r.consumer.requestNonce();const s2=r.consumer.sync(r.prod.current(p,{nonce:n2}),{ownerInitiated:true});
  const res=await Promise.all([s1,s2]);
  a.equal(res.filter(x=>x.status==='SYNCED').length,1);const loser=res.find(x=>x.status!=='SYNCED');a.equal(loser.current,false);
  a.equal(r.f.calls.filter(c=>c==='create').length,11);a.equal(owned(r).length,11);idSet(r);
});

// ---- Explicit clear ----
test('[P07][F16] explicit clear removes only owned lines; afterwards exact original user ID set remains',async()=>{
  const r=rig();await ready(r);await ok(r,publication());
  const out=await r.controller.clear({ownerInitiated:true});a.equal(out.status,'CLEARED');
  a.deepEqual([...r.f.m.keys()].sort(),[...r.f.user].sort());a.equal(r.f.journal().registry.entries.length,0);
  r.f.m.set('manual-c',null);r.f.user.push('manual-c');// user adds a drawing after clear
  const again=await r.controller.clear({ownerInitiated:true});a.notEqual(again.status,'SYNCED');a.ok(r.f.m.has('manual-c'));preserved(r.f);
});


/* Additional isolated B07 coverage. Legacy in-process consumer only, not B06 integration. */
test('[P08] explicit category restore creates only the two hidden London lines',async()=>{
 const r=rig();await ready(r);await ok(r,publication());
 await ok(r,publication(),{categories:cats.filter(c=>c!=='london')});
 const before=owned(r),n=r.f.calls.length;
 r.setNow(T+1000);const out=await ok(r,publication({time:T+1000,sequence:2}),{event:2});
 a.equal(out.counts.created,2);a.deepEqual(r.f.calls.slice(n),['create','create']);
 a.ok(before.every(id=>owned(r).includes(id)));a.equal(owned(r).length,11);idSet(r);
});
test('[T09] signed missing or inconsistent readiness cannot authorize drawing',async()=>{
 for(const over of [{readiness:null},{readiness:'historical'},{readiness:'context_ready_analysis_pending'}]){
  const r=rig();await ready(r);await refused(r,sync(r,publication(),{over}));
 }
 // This checks the consumer readiness boundary, not the producer sidecar or presentation.
});
test('[A02] unsigned reconstructed publication cannot authorize drawing',async()=>{
 const r=rig();await ready(r);const n=r.consumer.requestNonce();
 const e=r.prod.current(publication(),{nonce:n});delete e.signature;
 await refused(r,r.consumer.sync(e,{ownerInitiated:true}));
});
test('[A15] signed wrong exact session and contract cannot authorize drawing',async()=>{
 for(const p of [publication({session:'session:other'}),publication({contract:'MNQU27'})]){
  const r=rig();await ready(r);await refused(r,sync(r,p),'EXACT_IDENTITY_MISMATCH');
 }
});
test('[A13] response deadline cannot exceed original publication bound',async()=>{
 const r=rig();await ready(r);const p=publication();p.response.expiresAt=T+10001;
 await refused(r,sync(r,p),'RESPONSE_EXTENDS_ORIGINAL');
});
