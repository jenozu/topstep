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
