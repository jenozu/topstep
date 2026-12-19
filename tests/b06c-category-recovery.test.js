'use strict';
const test=require('node:test');
const a=require('node:assert/strict');
const {cats}=require('../p04/mock-sync');
const {createSyntheticLifecycle}=require('../p04/b06c/lifecycle');
const {T,publication,setup,preserved}=require('./fixtures/p04-fixtures');

const owned=f=>[...f.m.keys()].filter(id=>!f.user.includes(id)).sort();
const plan=p=>({meta:p.meta,payload:p.payload,unavailable:p.unavailable,unsupported_zones:p.unsupported_zones,states:p.states,response:p.response});
const event=(p,n)=>({instance_id:'instance:1',event_seq:n,invalidated:false,snapshot_id:p.meta.snapshot_id});

async function inspect(lifecycle){a.equal((await lifecycle.inspect()).status,'READY');}

test('B06 lifecycle routes scoped category hide and restore through existing controller primitives',async()=>{
  const f=setup(),lifecycle=createSyntheticLifecycle({controller:f.controller});
  const p=publication();await inspect(lifecycle);
  let out=await lifecycle.hide({plan:plan(p),categories:['prior-day','overnight','premarket','support','resistance','liquidity'],event:event(p,1)});
  a.equal(out.status,'SYNCED');a.equal(out.counts.created,9);a.equal(out.counts.removed,0);a.equal(owned(f).length,9);preserved(f);
  const all=plan(p);out=await lifecycle.apply({plan:all,categories:cats,event:event(p,1)});
  a.equal(out.status,'SYNCED');a.equal(out.counts.created,2);a.equal(out.counts.removed,0);a.equal(owned(f).length,11);preserved(f);
});

test('B06 lifecycle Restore is explicit and only succeeds on a new verified chart generation',async()=>{
  const f=setup(),first=createSyntheticLifecycle({controller:f.controller});
  const p=publication();await inspect(first);
  await first.apply({plan:plan(p),categories:cats,event:event(p,1)});
  f.reload();f.setNow(T+1000);const next=publication({time:T+1000,sequence:2});
  const recovery=createSyntheticLifecycle({controller:f.create()});
  a.equal((await recovery.inspect()).status,'RESTORE_REQUIRED');
  const out=await recovery.restore({plan:plan(next),categories:cats,event:event(next,2)});
  a.equal(out.status,'SYNCED');a.equal(out.counts.created,11);a.equal(f.journal().pending,false);preserved(f);
});

test('B06 owned-remove fault leaves pending journal and stops after the first removal',async()=>{
  const f=setup(),lifecycle=createSyntheticLifecycle({controller:f.controller}),p=publication();await inspect(lifecycle);
  a.equal((await lifecycle.apply({plan:plan(p),categories:cats,event:event(p,1)})).status,'SYNCED');
  f.setFailure('removeAfter');f.calls.length=0;
  const narrowed=plan(p);
  const out=await lifecycle.hide({plan:narrowed,categories:['prior-day','overnight','premarket','support','resistance','liquidity'],event:event(p,1)});
  a.equal(out.status,'STOPPED');a.deepEqual(f.calls,['remove']);a.equal(f.journal().pending,true);a.equal(owned(f).length,10);preserved(f);
});
