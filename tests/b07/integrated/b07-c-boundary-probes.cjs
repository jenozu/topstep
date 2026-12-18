'use strict';
const a=require('node:assert/strict');
const {createConsumer}=require('../../../p04/publication-envelope');
const {T,clone,setup,publication}=require('../../fixtures/p04-fixtures');
const {producer,nonceFactory}=require('../../fixtures/b06-envelopes');

async function t14RestartProvenance(){
  const first=publication();
  const f=setup(first);
  const prod=producer();
  let now=T;
  const make=controller=>createConsumer({controller,clock:()=>now,verify:prod.verify,expectedProducer:prod.identity,expectedIdentity:()=>first.meta,randomNonce:nonceFactory(),readJournal:async()=>f.journal()});
  const consumer=make(f.controller);
  a.equal((await f.controller.inspect()).status,'READY');
  let n=consumer.requestNonce();
  a.equal((await consumer.sync(prod.current(first,{nonce:n}),{ownerInitiated:true})).status,'SYNCED');
  const before=f.calls.length;
  f.reload();
  const restartedController=f.create();
  const restarted=make(restartedController);
  a.equal((await restartedController.inspect()).status,'RESTORE_REQUIRED');
  now=T+1000;f.setNow(now);
  const changed=publication({time:now,sequence:2});
  changed.payload.lines[0].price+=0.25;
  n=restarted.requestNonce();
  const out=await restarted.sync(prod.current(changed,{nonce:n,event:2}),{ownerInitiated:true});
  a.notEqual(out.status,'SYNCED');
  a.equal(f.calls.length,before);
  return {scenario:'T14.changed_final_value_after_restart',status:out.status,error:out.error??out.rejection,callsDelta:f.calls.length-before,pending:f.journal().pending};
}

module.exports={t14RestartProvenance};
