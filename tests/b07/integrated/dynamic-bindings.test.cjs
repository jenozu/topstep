'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {dynamicRig}=require('./dynamic-rig.cjs');
const {protectedDrawings}=require('../oracle/scenarios.json');
test('F10.concurrent_sync_loser: actual manual service rejects overlapping gesture',async()=>{
 const r=await dynamicRig();
 let release,entered;
 const gate=new Promise(resolve=>release=resolve);
 const started=new Promise(resolve=>entered=resolve);
 let owner;
 try{
  await r.ready();
  r.hook(async req=>{if(req.operation==='projection'){entered();await gate;}});
  owner=r.action();
  await Promise.race([started,owner.then(()=>{throw Error('OWNER_FINISHED_BEFORE_GATE');})]);
  const before=r.events.length;
  const loser=await r.service.sync();
  a.deepEqual(loser,{status:'STOPPED',error:'ANOTHER_ACTION',current:false});
  a.equal(r.events.length,before);
  a.equal(r.chart.ownedList().length,0);
  release();
  const result=await owner;
  const t=await r.trace(result);
  a.equal(result.status,'SYNCED');
  a.equal(t.ownedCount,8);
  a.deepEqual(t.protectedAfter,protectedDrawings);
  a.deepEqual(t.forbidden,[]);
  a.equal(t.networkAttempts,0);a.equal(t.producer.net,0);a.equal(t.sensitiveWrites,0);
  a.equal(t.pending,false);
  for(const e of t.events.filter(e=>e.type==='mutation')){a.equal(e.pending,true);a.equal(e.gesture,true);}
  console.log('B07_F10_TRACE '+JSON.stringify({loser,loserEventDelta:0,owner:result,ownedCount:t.ownedCount}));
 }finally{release();if(owner)await owner.catch(()=>{});r.close();}
});

test('F10 gated distinct services',async()=>{
 const t=await require('./dynamic-f10-adapter.cjs').runF10();
 a.equal(t.classification,'RAW_OBSERVED_NOT_ACCEPTED');
 a.deepEqual(t.issues,[]);
 a.equal(t.trace.loserMutations.length,0);
 console.log('B07_F10_GATED '+JSON.stringify({classification:t.classification,loser:t.trace.loser,owner:t.trace.result,loserMutations:0}));
});

test('P05 category hide removes only owned lines outside the selected category',async()=>{
 const r=await dynamicRig();try{
  await r.ready();a.equal((await r.action()).status,'SYNCED');
  const before=r.chart.ownedList().map(x=>x.id);const out=await r.action({categories:['london']});
  const t=await r.trace(out);
  a.equal(out.status,'SYNCED');a.equal(t.ownedCount,2);a.equal(t.pending,false);
  a.deepEqual(t.protectedAfter,protectedDrawings);a.deepEqual(t.forbidden,[]);a.equal(t.networkAttempts,0);
  a.equal(t.events.filter(e=>e.type==='mutation'&&e.kind==='remove').length,6);
  a.deepEqual(r.chart.ownedList().map(x=>x.id).sort(),before.filter(id=>r.chart.owned(id)).sort());
  console.log('B07_P05_TRACE '+JSON.stringify({result:out,ownedCount:t.ownedCount,removed:6}));
 }finally{r.close();}
});

test('P08 category restore creates only the previously hidden owned lines',async()=>{
 const r=await dynamicRig();try{
  await r.ready();a.equal((await r.action()).status,'SYNCED');
  a.equal((await r.action({categories:['london']})).status,'SYNCED');
  const before=r.chart.ownedList().map(x=>x.id),eventMark=r.events.length;const out=await r.action();const t=await r.trace(out);
  a.equal(out.status,'SYNCED');a.equal(t.ownedCount,8);a.equal(t.pending,false);
  a.deepEqual(t.protectedAfter,protectedDrawings);a.equal(t.networkAttempts,0);
  a.equal(t.events.slice(eventMark).filter(e=>e.type==='mutation'&&e.kind==='create').length,6);
  a.equal(before.length,2);console.log('B07_P08_TRACE '+JSON.stringify({result:out,ownedCount:t.ownedCount,created:6}));
 }finally{r.close();}
});

test('F04 first owned remove fault leaves pending journal and stops later removals',async()=>{
 const r=await dynamicRig();try{
  await r.ready();a.equal((await r.action()).status,'SYNCED');
  r.armInject([{kind:'remove',nth:1,throwAfter:true}]);
  const out=await r.action({categories:['london']});const t=await r.trace(out);
  a.equal(out.status,'STOPPED');a.equal(t.ownedCount,7);a.equal(t.pending,true);
  a.equal(t.events.filter(e=>e.type==='mutation'&&e.kind==='remove').length,1);
  a.deepEqual(t.protectedAfter,protectedDrawings);a.deepEqual(t.forbidden,[]);a.equal(t.networkAttempts,0);
  console.log('B07_F04_TRACE '+JSON.stringify({result:out,ownedCount:t.ownedCount,removeMutations:1,pending:t.pending}));
 }finally{r.close();}
});

test('F09 explicit recovery after reload creates fresh IDs and proves final state',async()=>{
 const r=await dynamicRig();try{
  await r.ready();a.equal((await r.action()).status,'SYNCED');
  const oldIds=r.chart.ownedList().map(x=>x.id).sort();r.reload();
  a.equal((await r.service.inspect()).status,'READY');const eventMark=r.events.length;
  const out=await r.action({recovery:true});const t=await r.trace(out);
  const freshIds=r.chart.ownedList().map(x=>x.id).sort();
  a.equal(out.status,'SYNCED');a.equal(t.ownedCount,8);a.equal(t.pending,false);
  a.equal(freshIds.some((id,i)=>id!==oldIds[i]),true);a.deepEqual(t.protectedAfter,protectedDrawings);
  a.equal(t.events.slice(eventMark).filter(e=>e.type==='mutation'&&e.kind==='create').length,8);a.equal(t.networkAttempts,0);
  console.log('B07_F09_TRACE '+JSON.stringify({result:out,oldIds,freshIds,ownedCount:t.ownedCount}));
 }finally{r.close();}
});
