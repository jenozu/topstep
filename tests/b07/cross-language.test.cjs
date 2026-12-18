'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {rig}=require('./lib/rig');
test('actual Python producer pairs with pinned JS consumer and syncs fake chart',async()=>{
 const r=await rig();try{
  const c=await r.commit();a.equal(c.ok,true,JSON.stringify(c));
  await r.ready();const t=await r.action(()=>r.service.sync());
  console.log('B07_ACTUAL '+JSON.stringify(t));
  a.equal(t.result.status,'SYNCED');a.equal(t.owned.length,11);a.deepEqual(t.before,t.after);a.equal(t.networkAttempts,0);a.equal(t.producerStats.net,0);
 }finally{r.close();}
});
