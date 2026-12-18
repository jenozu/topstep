'use strict';
const test=require('node:test');
const a=require('node:assert/strict');
const {createManualSync}=require('../p04/b06c/protocol');
const {mount,explanation}=require('../p04/b06c/panel');
const {producer,publication}=require('./fixtures/b06-envelopes');
const {T}=require('./fixtures/p04-fixtures');
function rig(options={}){
  const p=producer(),pub=publication({structural:false});
  let now=T,chart={status:'READY',verified:true,identity:pub.meta,generation:'generation-1',chartId:'chart-1'},paired=0,request=0,applies=0,hides=0,restores=0,clears=0;
  const exchange=async req=>{
    request++;a.equal(req.audience,p.identity.audience);a.equal(req.instance_id,p.identity.instance_id);
    return options.response?options.response(p,pub,req,request):p.current(pub,{nonce:req.request_nonce});
  };
  const service=createManualSync({...options.timers,clock:()=>now,openMockPair:async()=>{paired++;return {mockOnly:true,expected:p.identity,verify:p.verify,exchange};},
    inspectChart:async()=>{const seen=chart;await options.inspect?.();return seen;},readJournal:async()=>{await options.journal?.();return null;},lifecycle:{
      apply:async x=>{if(options.apply)return options.apply(x,()=>applies++);await x.recheck();applies++;return {status:'SYNCED',current:true};},
      hide:async x=>{await x.recheck();hides++;return {status:'SYNCED',current:true};},
      restore:async x=>{await x.recheck();restores++;return {status:'SYNCED',current:true};},
      clear:async x=>{if(options.clear)return options.clear(x,()=>clears++);clears++;return {status:'CLEARED',ownershipVerified:true};}
    }});
  return {service,p,pub,setNow:v=>now=v,setChart:v=>chart=v,counts:()=>({paired,request,applies,hides,restores,clears})};
}
async function ready(r){a.equal((await r.service.pair()).status,'PAIRED');a.equal((await r.service.inspect()).status,'READY');}
const noMutation=r=>{a.equal(r.counts().applies,0);a.equal(r.counts().clears,0);};
test('explicit pair, inspect, sync; validated partial session context with final and developing labels',async()=>{
  const r=rig();a.equal(r.service.view().freshness,'unavailable');noMutation(r);await ready(r);noMutation(r);a.equal(r.counts().request,0);
  a.equal((await r.service.sync()).status,'SYNCED');a.equal(r.counts().request,2);a.equal(r.counts().applies,1);
  const v=r.service.view();a.equal(v.freshness,'fresh');a.equal(v.snapshot.partialContext,true);a.equal(v.snapshot.levels.length,8);
  a.ok(v.snapshot.levels.some(x=>x.state==='final'));a.ok(v.snapshot.levels.some(x=>x.state==='developing'));
  a.ok(v.snapshot.levels.every(x=>!Object.hasOwn(x,'price')));a.equal(v.chart.contract,'MNQH27');
});
test('explicit category and recovery options route to dedicated lifecycle ports',async()=>{
  const r=rig();await ready(r);
  a.equal((await r.service.sync({categories:['london']})).status,'SYNCED');
  a.equal(r.counts().hides,1);a.equal(r.counts().applies,0);a.equal(r.counts().restores,0);
  a.equal((await r.service.sync({recovery:true})).status,'SYNCED');
  a.equal(r.counts().restores,1);a.equal(r.counts().applies,0);
});
test('unpaired and uninspected stop, no requests or writes',async()=>{const r=rig();a.equal((await r.service.sync()).error,'PAIRING_REQUIRED');await r.service.pair();a.equal((await r.service.sync()).error,'INSPECT_REQUIRED');a.equal(r.counts().request,0);noMutation(r);});
test('expiry and disconnect only mark stale; explicit Clear is independent',async()=>{const r=rig();await ready(r);await r.service.sync();r.setNow(T+10000);a.equal(r.service.view().freshness,'stale');r.service.disconnect();a.equal(r.counts().clears,0);a.equal((await r.service.clear()).status,'CLEARED');a.equal(r.counts().clears,1);});
test('wrong contract or scope rejects before transport',async()=>{const r=rig();await ready(r);r.setChart({status:'READY',verified:true,identity:{...r.pub.meta,contract:'MNQU27'},generation:'generation-1',chartId:'chart-1'});a.equal((await r.service.sync()).error,'CHART_SCOPE_CHANGED');a.equal(r.counts().request,0);noMutation(r);});
for(const [name,code,response] of [
 ['invalid signature','SIGNATURE_INVALID',(p,pub,q)=>({...p.current(pub,{nonce:q.request_nonce}),signature:'a'.repeat(64)})],
 ['wrong nonce','NONCE_MISMATCH',(p,pub,q)=>p.current(pub,{nonce:'x'.repeat(32)})],
 ['historical report','UNKNOWN_SCHEMA_OR_PURPOSE',(p,pub,q)=>p.current(pub,{nonce:q.request_nonce,over:{purpose:'historical_report'}})],
 ['noncurrent','PRODUCER_INVALIDATED',(p,pub,q)=>p.noncurrent({nonce:q.request_nonce,event:2,at:T,expiresAt:T+1000})],
 ['superseded near mutation','PUBLICATION_SUPERSEDED',(p,pub,q,n)=>p.current(pub,{nonce:q.request_nonce,event:n})],
 ['transport failure','UNEXPECTED_FAILURE',()=>{throw Error('offline mock transport error');}]
])test(name+' rejects without mutation or automatic Clear',async()=>{const r=rig({response});await ready(r);a.equal((await r.service.sync()).error,code);noMutation(r);});
test('exact original deadline rejects at equality',async()=>{const r=rig();await ready(r);r.setNow(T+10000);a.equal((await r.service.sync()).error,'EXPIRED_RESPONSE');noMutation(r);});
test('different signed identity rejects',async()=>{const r=rig({response:(p,pub,q)=>p.current(publication({contract:'MNQU27'}),{nonce:q.request_nonce})});await ready(r);a.equal((await r.service.sync()).error,'EXACT_IDENTITY_MISMATCH');noMutation(r);});
test('lifecycle must use currentness callback; uncertain Clear cannot claim success',async()=>{const r=rig({apply:async()=>({status:'SYNCED',current:true}),clear:async()=>({status:'CLEARED',ownershipVerified:false})});await ready(r);a.equal((await r.service.sync()).error,'CURRENTNESS_CHECK_REQUIRED');a.equal((await r.service.clear()).error,'CLEAR_NOT_VERIFIED');noMutation(r);});
test('second currentness check rejects producer invalidation and does not auto-clear',async()=>{const r=rig({response:(p,pub,q,n)=>n===1?p.current(pub,{nonce:q.request_nonce}):p.noncurrent({nonce:q.request_nonce,event:2,at:T,expiresAt:T+1000})});await ready(r);a.equal((await r.service.sync()).error,'PRODUCER_INVALIDATED');noMutation(r);});
test('popup click wiring uses text only and never invokes actions on render',async()=>{
 const r=rig(),nodes=new Map();
 function node(){return {textContent:'',disabled:false,children:[],handlers:{},replaceChildren(){this.children=[];},append(n){this.children.push(n);},addEventListener(k,f){this.handlers[k]=f;}};}
 const doc={getElementById(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);},createElement:node};
 const panel=mount(doc,r.service);panel.render();a.equal(r.counts().paired,0);a.equal(nodes.get('sync').disabled,true);
 await nodes.get('pair').handlers.click();await nodes.get('inspect').handlers.click();await nodes.get('sync').handlers.click();
 a.match(nodes.get('freshness').textContent,/fresh/);a.match(nodes.get('partial').textContent,/Partial validated/);
 a.ok(nodes.get('levels').children.some(n=>n.textContent.includes('finalized')));
 r.setNow(T+10000);panel.render();a.match(nodes.get('freshness').textContent,/stale/);a.equal(r.counts().clears,0);
 await nodes.get('clear').handlers.click();a.equal(r.counts().clears,1);a.match(explanation('SIGNATURE_INVALID'),/signature/);
});
test('chart change during exchange stops before mutation',async()=>{
  let r;r=rig({response:(p,pub,q,n)=>{if(n===2)r.setChart({status:'READY',verified:true,identity:pub.meta,generation:'generation-2',chartId:'chart-1'});return p.current(pub,{nonce:q.request_nonce});}});
  await ready(r);a.equal((await r.service.sync()).error,'CHART_SCOPE_CHANGED');noMutation(r);
});
test('re-pair requires a new explicit Inspect before Sync',async()=>{
  const r=rig();await ready(r);r.service.disconnect();await r.service.pair();
  a.equal((await r.service.sync()).error,'INSPECT_REQUIRED');a.equal(r.counts().request,0);noMutation(r);
});
test('disconnect during Inspect binds nothing',async()=>{
  const r=rig();await r.service.pair();const pending=r.service.inspect();r.service.disconnect();
  a.equal((await pending).error,'PAIRING_LOST');a.equal(r.service.view().canClear,false);noMutation(r);
});
test('expired label stays stale after a clock rollback',async()=>{
  const r=rig();await ready(r);await r.service.sync();r.setNow(T+10000);a.equal(r.service.view().freshness,'stale');
  r.setNow(T);a.equal(r.service.view().freshness,'stale');
});
const gate=()=>{let open;const promise=new Promise(r=>open=r);return {promise,open};};
const tick=()=>new Promise(r=>setImmediate(r));
const outcome=p=>p.then(()=>'permitted',e=>e.message);
for(const [name,newer,olderCode] of [
 ['same event invalidated',(p,pub,q)=>p.noncurrent({nonce:q.request_nonce,event:1,at:T,expiresAt:T+1000}),'INVALIDATED_EVENT'],
 ['later event invalidated',(p,pub,q)=>p.noncurrent({nonce:q.request_nonce,event:2,at:T,expiresAt:T+1000}),'EVENT_SEQ_REGRESSION'],
 ['later event current',(p,pub,q)=>p.current(pub,{nonce:q.request_nonce,event:2}),'EVENT_SEQ_REGRESSION']
])test('older parallel recheck cannot move the watermark back: '+name,async()=>{
  const held=gate();let journals=0,replay=false,got;
  const r=rig({response:(p,pub,q,n)=>n===3?newer(p,pub,q):p.current(pub,{nonce:q.request_nonce}),
    journal:()=>++journals===2?held.promise:undefined,
    apply:async(x,mutate)=>{
      if(replay){await x.recheck();mutate();return {status:'SYNCED',current:true};}
      const older=outcome(x.recheck());await tick();const later=outcome(x.recheck());await tick();held.open();
      got=await Promise.all([older,later]);return {status:'STOPPED'};
    }});
  await ready(r);await r.service.sync();a.equal(got[0],olderCode);a.notEqual(got[1],'permitted');
  replay=true;a.equal((await r.service.sync()).error,olderCode);noMutation(r);
});
test('recheck grants no permit once a parallel recheck has failed',async()=>{
  const held=gate();let inspects=0,got;
  const r=rig({response:(p,pub,q,n)=>n===3?p.noncurrent({nonce:q.request_nonce,event:2,at:T,expiresAt:T+1000}):p.current(pub,{nonce:q.request_nonce}),
    // Holds the older recheck's final chart read (Inspect, pre-check, recheck pre, recheck post).
    inspect:()=>++inspects===4?held.promise:undefined,
    apply:async(x,mutate)=>{
      const older=x.recheck().then(()=>{mutate();return 'permitted';},e=>e.message);await tick();
      const later=outcome(x.recheck());await tick();held.open();
      got=await Promise.all([older,later]);return {status:'SYNCED',current:true};
    }});
  await ready(r);a.equal((await r.service.sync()).status,'STOPPED');a.deepEqual(got,['PERMIT_CLOSED','PRODUCER_INVALIDATED']);noMutation(r);
});
test('un-awaited recheck grants no permit after Sync has returned',async()=>{
  const held=gate();let journals=0,late;
  const r=rig({journal:()=>++journals===3?held.promise:undefined,
    apply:async x=>{await x.recheck();late=outcome(x.recheck());await tick();return {status:'SYNCED',current:true};}});
  await ready(r);a.equal((await r.service.sync()).status,'SYNCED');held.open();a.equal(await late,'PERMIT_CLOSED');
});

test('Clear after disconnect rejects changed chart scope without removal',async()=>{
  const r=rig();await ready(r);await r.service.sync();r.service.disconnect();
  r.setChart({status:'READY',verified:true,identity:r.pub.meta,generation:'generation-2',chartId:'chart-1'});
  a.equal((await r.service.clear()).error,'CHART_SCOPE_CHANGED');a.equal(r.counts().clears,0);
});
test('disconnect during Clear scope verification revokes that operation',async()=>{
  const held=gate(),entered=gate();let block=false;
  const r=rig({inspect:()=>{if(block){entered.open();return held.promise;}}});
  await ready(r);block=true;const pending=r.service.clear();await entered.promise;
  r.service.disconnect();held.open();a.equal((await pending).error,'PAIRING_LOST');noMutation(r);
});

test('Clear timeout closes its permit before abandoned port resumes',async()=>{
  const entered=gate(),release=gate(),done=gate();let fire,late;
  const r=rig({timers:{setTimer:f=>{fire=f;return 1;},clearTimer:()=>{}},clear:async(x,mutate)=>{
    entered.open();await release.promise;try{x.assert();mutate();}catch(e){late=e.message;}finally{done.open();}
    return {status:'CLEARED',ownershipVerified:true};
  }});
  await ready(r);const pending=r.service.clear();await entered.promise;fire();
  a.equal((await pending).error,'LIFECYCLE_TIMEOUT');a.equal(r.service.view().canClear,false);
  release.open();await done.promise;a.equal(late,'PERMIT_CLOSED');noMutation(r);
});

test('disconnect after first Clear mutation prevents subsequent in-flight removal',async()=>{
  const entered=gate(),release=gate();let late;
  const r=rig({clear:async(x,mutate)=>{
    x.assert();mutate();entered.open();await release.promise;
    try{x.assert();mutate();}catch(e){late=e.message;return {status:'STOPPED'};}
    return {status:'CLEARED',ownershipVerified:true};
  }});
  await ready(r);const pending=r.service.clear();await entered.promise;
  a.equal(r.counts().clears,1);r.service.disconnect();release.open();
  a.equal((await pending).error,'PAIRING_LOST');a.equal(late,'PAIRING_LOST');
  a.equal(r.counts().clears,1);a.equal(r.counts().applies,0);
});
test('completed Clear cannot authorize a retained callback',async()=>{
  let retained;
  const r=rig({clear:async(x,mutate)=>{x.assert();mutate();retained=x.assert;return {status:'CLEARED',ownershipVerified:true};}});
  await ready(r);a.equal((await r.service.clear()).status,'CLEARED');
  a.throws(retained,/PERMIT_CLOSED/);a.equal(r.counts().clears,1);
});

for(const stage of ['inspect','exchange'])test('pre-apply hung '+stage+' times out and late completion cannot authorize mutation',async()=>{
  const entered=gate(),release=gate();let fire,armed=false;
  const hold=()=>{if(armed){entered.open();return release.promise;}};
  const r=rig({timers:{setTimer:f=>{fire=f;return 1;},clearTimer:()=>{}},
    inspect:stage==='inspect'?hold:undefined,
    response:stage==='exchange'?async(p,pub,q)=>{await hold();return p.current(pub,{nonce:q.request_nonce});}:undefined});
  await ready(r);armed=true;fire=null;
  const pending=stage==='inspect'?r.service.inspect():r.service.sync();
  await entered.promise;
  a.equal(typeof fire,'function','pre-apply port must have a deadline');
  fire();a.equal((await pending).error,'LIFECYCLE_TIMEOUT');
  a.equal(r.service.view().canSync,false);a.equal(r.service.view().canClear,false);
  release.open();await tick();await tick();noMutation(r);
  a.equal(r.service.view().canSync,false);a.equal(r.service.view().canClear,false);
});
