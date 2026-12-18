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

test('F10 distinct services share writer lock; losing actor never mutates',async()=>{
 const r=await dynamicRig();
 let release,entered,owner;
 const gate=new Promise(resolve=>release=resolve);
 const started=new Promise(resolve=>entered=resolve);
 try{
  await r.ready();
  const other=r.makeService('loser');
  a.equal((await other.pair()).status,'PAIRED');
  a.equal((await other.inspect()).status,'READY');
  r.chart.armInject([{kind:'create',nth:1,before:async()=>{entered();await gate;}}]);
  owner=r.action();
  await Promise.race([started,owner.then(()=>{throw Error('OWNER_FINISHED_BEFORE_GATE');})]);
  const loser=await other.sync();
  a.equal(loser.status,'STOPPED');
  a.equal(r.chart.S.raw.filter(e=>e.actor==='loser').length,0);
  release();
  const result=await owner,t=await r.trace(result);
  a.equal(result.status,'SYNCED');
  a.equal(t.ownedCount,8);a.equal(t.pending,false);
  a.deepEqual(t.protectedAfter,protectedDrawings);a.deepEqual(t.forbidden,[]);
  a.equal(t.networkAttempts,0);a.equal(t.producer.net,0);a.equal(t.sensitiveWrites,0);
  a.equal(r.chart.S.raw.filter(e=>e.actor==='loser').length,0);
  console.log('B07_F10_DISTINCT '+JSON.stringify({loser,owner:result,loserMutations:0}));
 }finally{release();if(owner)await owner.catch(()=>{});r.close();}
});
