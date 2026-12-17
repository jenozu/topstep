'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {createConsumer}=require('../p04/publication-envelope');
const {T,publication,setup,clone,preserved}=require('./fixtures/p04-fixtures');
const {producer,nonceFactory}=require('./fixtures/b06-envelopes');
function rig(){
  const f=setup(),prod=producer();let now=T,ctrl=f.controller;
  const make=()=>createConsumer({controller:ctrl,clock:()=>now,verify:prod.verify,expectedProducer:prod.identity,expectedIdentity:()=>publication().meta,randomNonce:nonceFactory(),readJournal:async()=>f.journal()});
  let c=make();
  return {f,prod,get c(){return c;},get ctrl(){return ctrl;},async inspect(){return ctrl.inspect();},setNow(t){now=t;f.setNow(t);},restart(){ctrl=f.create();c=make();},async sync(p=publication(),event=1,over={},opts={}){const nonce=c.requestNonce();return c.sync(prod.current(p,{nonce,event,over}),{ownerInitiated:true,...opts});}};
}
async function init(r){a.equal((await r.inspect()).status,'READY');a.equal((await r.sync()).status,'SYNCED');}
const ids=r=>[...r.f.m.keys()].sort();
async function zero(r,fn){const before=ids(r),calls=r.f.calls.length;const result=await fn();a.equal(result.current,false);a.equal(r.f.calls.length,calls);a.deepEqual(ids(r),before);preserved(r.f);return result;}
test('D01/D04 no cached refresh, expiry, rejection, disconnection, or ownerless Clear mutates',async()=>{
  const r=rig();await init(r);
  await zero(r,()=>r.c.refresh());
  await zero(r,()=>r.ctrl.clear());
  const bad=publication();bad.payload.lines[0].price+=0.25;
  await zero(r,()=>r.sync(bad,2));
  a.equal(r.c.view().current,false);
  r.setNow(T+10000);await zero(r,()=>r.ctrl.expire());
  await zero(r,()=>r.c.disconnect());
  a.throws(()=>r.c.requestNonce(),/PAIRING_REQUIRED/);
  const cleared=await r.c.clear({ownerInitiated:true});a.equal(cleared.status,'CLEARED');a.equal(cleared.counts.removed,11);a.deepEqual(ids(r),[...r.f.user].sort());
});
test('D01 raw mock seam refuses ownerless apply, restore and clear; consumer restart requires Inspect',async()=>{
  const r=rig(),raw=r.f.createRaw();await raw.inspect();
  for(const fn of [()=>raw.apply(publication()),()=>raw.restore(publication()),()=>raw.clear()])a.equal((await zero(r,fn)).error,'OWNER_ACTION_REQUIRED');
  await init(r);r.restart();r.setNow(T+1000);
  const next=publication({time:T+1000,sequence:2});
  a.equal((await zero(r,()=>r.sync(next,2))).rejection,'PREFLIGHT_REQUIRED');
  a.equal((await r.inspect()).status,'READY');a.equal((await r.sync(next,2)).status,'SYNCED');
});
test('D05 journal serializes no raw prices, no payload/secret and only bounded final IDs; legacy migration retains ownership',async()=>{
  const r=rig();await init(r);const j=r.f.journal(),p=publication();
  a.deepEqual(Object.keys(j.finals).sort(),['ids','scope']);a.equal(j.finals.ids.length,4);
  const serialized=JSON.stringify(j);
  for(const l of p.payload.lines)a.ok(!serialized.includes(':'+String(l.price)+',')&&!serialized.includes(':'+String(l.price)+'}'));
  for(const k of ['price','levels','payload','signature','request_nonce','key_id','privateKey','label','candles'])a.ok(!serialized.includes('"'+k+'"'));
  const entries=clone(j.registry.entries);
  j.finals={scope:j.finals.scope,levels:Object.fromEntries(p.payload.lines.filter(l=>p.states[l.id]==='final').map(l=>[l.id,l.price]))};
  r.f.setJournal(j);r.restart();
  await zero(r,()=>r.inspect());
  a.deepEqual(r.f.journal().registry.entries,entries);
  a.deepEqual(Object.keys(r.f.journal().finals).sort(),['ids','scope']);
  r.setNow(T+1000);a.equal((await r.sync(publication({time:T+1000,sequence:2}),2)).status,'SYNCED');
});
test('D05 restart with changed chart readback, missing final evidence or altered metadata fails closed',async()=>{
  for(const variant of ['tampered-price','hidden-final','empty-final-ids','missing-final-record']){
    const r=rig();await init(r);
    if(variant==='tampered-price'){
      const e=r.f.journal().registry.entries[0],shape=r.f.m.get(e.entity),point=shape.getPoints()[0];
      await shape.setPoints([{...point,price:point.price+0.25}]);
    }else if(variant==='hidden-final'){
      a.equal((await r.sync(publication(),1,{}, {categories:['overnight','premarket','support','resistance','liquidity']})).status,'SYNCED');
    }else{
      const j=r.f.journal();if(variant==='empty-final-ids')j.finals.ids=[];else delete j.finals;r.f.setJournal(j);
    }
    r.restart();await r.inspect();r.setNow(T+1000);
    const out=await zero(r,()=>r.sync(publication({time:T+1000,sequence:2}),2));
    a.equal(out.status,'STOPPED',variant);
  }
});
test('D04 signed invalidation watermark survives restart; stale drawings remain until explicit Clear',async()=>{
  const r=rig();await init(r);const nonce=r.c.requestNonce();
  const inv=await zero(r,()=>r.c.sync(r.prod.noncurrent({nonce,event:2,at:T,expiresAt:T+5000}),{ownerInitiated:true}));
  a.equal(inv.status,'INVALIDATED_RETAINED');r.restart();await r.inspect();
  a.equal((await zero(r,()=>r.sync(publication(),2))).error,'INVALIDATED_EVENT');
  a.equal((await zero(r,()=>r.sync(publication(),1))).error,'EVENT_SEQ_REGRESSION');
  a.equal((await r.c.clear({ownerInitiated:true})).status,'CLEARED');a.deepEqual(ids(r),[...r.f.user].sort());
});
test('D04 pending partial operation cannot Clear or auto-recover; clean reload explicit signed recovery only',async()=>{
  const r=rig();await r.inspect();r.f.setFailure('createAfter');
  a.equal((await r.sync()).status,'STOPPED');a.equal(r.f.journal().pending,true);a.deepEqual(r.f.calls,['create']);
  a.equal((await zero(r,()=>r.c.clear({ownerInitiated:true}))).error,'UNCERTAIN_TRANSACTION_RELOAD_REQUIRED');
  r.f.setFailure('');r.f.reload();r.restart();a.equal((await r.inspect()).status,'RESTORE_REQUIRED');
  await zero(r,()=>r.sync());a.equal((await r.sync(publication(),1,{}, {recovery:true})).status,'SYNCED');
  a.equal(r.f.journal().pending,false);preserved(r.f);
});
test('D06 current independent context without structural analysis is eligible; malformed pair and historical report denied',async()=>{
  const r=rig();await r.inspect();const partial=publication({missing:['london'],structural:false});
  const out=await r.sync(partial);a.equal(out.status,'SYNCED');a.equal(out.counts.created,6);
  const q=publication({time:T+1000,sequence:2,structural:false});r.setNow(T+1000);const removed=q.payload.lines.shift();delete q.states[removed.id];
  a.equal((await zero(r,()=>r.sync(q,2))).error,'INVALID_CONTEXT_PAIR');
  a.equal((await zero(r,()=>r.sync(partial,2,{purpose:'historical_report'}))).error,'UNKNOWN_SCHEMA_OR_PURPOSE');
  a.equal((await zero(r,()=>r.sync(partial,2,{readiness:'report_only'}))).error,'CONTEXT_NOT_ELIGIBLE');
});
test('D04 local disconnect while first create awaits stops subsequent mutation; pending remains',async()=>{
  const r=rig();await r.inspect();
  const set=r.f.m.set.bind(r.f.m);let fired=false,disconnected;
  r.f.m.set=(k,v)=>{const out=set(k,v);if(!fired&&!r.f.user.includes(k)){fired=true;disconnected=r.c.disconnect();}return out;};
  const result=await r.sync();await disconnected;
  a.equal(result.status,'STOPPED');a.deepEqual(r.f.calls,['create']);a.equal(r.f.journal().pending,true);preserved(r.f);
});
