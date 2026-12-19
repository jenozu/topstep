'use strict';
const a=require('node:assert/strict');
const {dynamicRig}=require('./dynamic-rig.cjs');
const {bind}=require('./gated-candidate.cjs');
async function observeF10(r){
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
  const loserState=other.view();
  a.equal(loser.status,'STOPPED');
  a.ok(['SYNC_ANOTHER_WRITER','CURRENTNESS_CHECK_REQUIRED'].includes(loser.error));
  a.notEqual(loserState.freshness,'fresh');
  a.equal(r.chart.S.raw.filter(e=>e.actor==='loser').length,0);
  release();
  const result=await owner,t=await r.trace(result),ownerState=r.service.view();
  a.equal(result.status,'SYNCED');a.equal(t.ownedCount,8);a.equal(t.pending,false);
  a.ok(t.lockEvents.some(e=>e.actor==='loser'&&e.granted===false));
  a.equal(r.chart.S.raw.filter(e=>e.actor==='loser').length,0);
  return {...t,before:t.protectedBefore,after:t.protectedAfter,producerStats:t.producer,loser,loserState:{...loserState,current:loserState.freshness==='fresh',pending:t.pending},ownerState:{...ownerState,current:ownerState.freshness==='fresh',pending:t.pending},loserMutations:r.chart.S.raw.filter(e=>e.actor==='loser')};
 }finally{release();if(owner)await owner.catch(()=>{});}
}
async function runF10(){
 const r=await dynamicRig();
 try{
  const adapter={syntheticOnly:true,prepareVariant:async({caseId})=>{a.equal(caseId,'F10');},
   executeVariant:async({caseId})=>{a.equal(caseId,'F10');return observeF10(r);}};
  // The gated runner owns the action callback; the actual manual gestures are issued by observeF10.
  return await bind(adapter).F10({chart:r.chart,action:fn=>fn()},'F10.concurrent_sync_loser');
 }finally{r.close();}
}
module.exports={runF10};
