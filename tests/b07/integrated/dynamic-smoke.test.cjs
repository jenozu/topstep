'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {dynamicRig}=require('./dynamic-rig.cjs');
const {protectedDrawings}=require('../oracle/scenarios.json');
async function scenario(name,fn){
 const r=await dynamicRig();try{await r.ready();const result=await fn(r);const t=await r.trace(result);
 console.log('B07_DYNAMIC_TRACE '+JSON.stringify({name,...t}));
 a.deepEqual(t.protectedAfter,protectedDrawings);a.equal(t.networkAttempts,0);a.equal(t.producer.net,0);a.equal(t.sensitiveWrites,0);a.deepEqual(t.forbidden,[]);
 for(const e of t.events.filter(e=>e.type==='mutation')){a.equal(e.pending,true);a.equal(e.gesture,true);}
 return t;}finally{r.close();}
}
test('dynamic actual pairing, projection, explicit sync and per-mutation recheck',async()=>{
 const t=await scenario('current',r=>r.action());a.equal(t.result.status,'SYNCED');a.equal(t.ownedCount,8);
 const mutations=t.events.filter(e=>e.type==='mutation');a.equal(mutations.length,8);
 const permits=t.events.filter(e=>e.type==='response'&&e.operation==='currentness'&&e.current);a.ok(permits.length>=8);
 for(const m of mutations){const i=t.events.indexOf(m);a.ok(t.events.slice(0,i).some(e=>e.type==='response'&&e.operation==='currentness'&&e.current&&e.nonceMatches&&e.deadline>m.wall));}
 a.equal(t.pending,false);
});
test('dynamic original expiry equality refuses new sync',async()=>{
 const t=await scenario('expiry',async r=>{await r.clock(r.init.wall+19900);return r.action();});a.equal(t.result.status,'STOPPED');a.equal(t.ownedCount,0);a.ok(t.events.some(e=>e.reason==='expired'));
});
test('dynamic invalidation after first mutation stops later mutation',async()=>{
 const t=await scenario('invalidation',async r=>{r.chart.armInject([{kind:'create',nth:1,after:()=>r.invalidate()}]);return r.action();});a.equal(t.result.status,'STOPPED');a.equal(t.ownedCount,1);a.equal(t.pending,true);a.ok(t.events.some(e=>e.reason==='blocked'));
});
test('dynamic new canonical cutoff supersedes old target after first mutation',async()=>{
 const t=await scenario('supersession',async r=>{let advanced=false;r.hook(async req=>{if(!advanced&&req.operation==='currentness'&&r.events.filter(e=>e.type==='mutation').length===1){advanced=true;await r.supersede();}});return r.action();});a.equal(t.result.status,'STOPPED');a.equal(t.ownedCount,1);a.equal(t.pending,true);a.ok(t.events.some(e=>e.reason==='superseded'));
});
