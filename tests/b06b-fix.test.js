'use strict';
/* B06-B verification follow-up: SR-01, SR-02, SR-04 regressions. Synthetic, mock chart only. */
const test=require('node:test'),a=require('node:assert/strict');
const {createConsumer}=require('../p04/publication-envelope');
const {T,publication,setup,preserved}=require('./fixtures/p04-fixtures');
const {producer,nonceFactory}=require('./fixtures/b06-envelopes');

function rig(){
  const f=setup(),prod=producer();let now=T,identity=publication().meta,ctrl=f.controller,gate=null;
  const make=()=>createConsumer({controller:ctrl,clock:()=>now,verify:prod.verify,expectedProducer:prod.identity,
    expectedIdentity:()=>identity,randomNonce:nonceFactory(),
    readJournal:async()=>{const j=f.journal();if(gate){const g=gate;gate=null;await g;}return j;}});
  let c=make();
  const r={f,get c(){return c;},get ctrl(){return ctrl;},
    setNow(t){now=t;f.setNow(t);},setIdentity(m){identity=m;f.setExpected({meta:m});},
    restart(){ctrl=f.create();c=make();},
    holdJournal(){let release;gate=new Promise(x=>{release=x;});return release;},
    envelope(p=publication(),event=1){return prod.current(p,{nonce:c.requestNonce(),event});},
    sync(p,event,opts={}){return c.sync(r.envelope(p,event),{ownerInitiated:true,...opts});},
    invalidate(event){return c.sync(prod.noncurrent({nonce:c.requestNonce(),event,at:T,expiresAt:T+5000}),{ownerInitiated:true});}};
  return r;
}
const inspect=async r=>a.equal((await r.ctrl.inspect()).status,'READY');
const synced=async r=>{await inspect(r);a.equal((await r.sync()).status,'SYNCED');};
/* Run `fire` once, synchronously inside the first store operation that matches. */
function during(f,op,match,fire){
  const real=f.store[op];let done=false,result;
  f.store[op]=async x=>{if(!done&&match(x)){done=true;f.store[op]=real;result=fire();await new Promise(setImmediate);}return real(x);};
  return ()=>result;
}
/* Run `fire` once, synchronously inside the first owned chart create. */
function duringCreate(f,fire){
  const set=f.m.set.bind(f.m);let done=false,result;
  f.m.set=(k,v)=>{const out=set(k,v);if(!done&&!f.user.includes(k)){done=true;f.m.set=set;result=fire();}return out;};
  return ()=>result;
}
function latched(f,seq){
  const j=f.journal();
  a.deepEqual(j.event&&{seq:j.event.event_seq,invalidated:j.event.invalidated},{seq,invalidated:true});
  a.equal(j.blocked,true);
}
async function olderStaysBlocked(r){
  const calls=r.f.calls.length;r.restart();await r.ctrl.inspect();
  for(const recovery of [false,true]){
    const out=await r.sync(publication(),1,{recovery});
    a.equal(out.status,'STOPPED');a.equal(out.error,'EVENT_SEQ_REGRESSION');a.equal(out.current,false);
  }
  a.equal(r.f.calls.length,calls);preserved(r.f);
}

test('SR-01 disconnect while consumer sync awaits the journal stops all mutation',async()=>{
  const r=rig();await inspect(r);
  const env=r.envelope(),release=r.holdJournal();
  const pending=r.c.sync(env,{ownerInitiated:true});
  await r.c.disconnect();const journal=r.f.journal();release();
  const out=await pending;
  a.equal(out.current,false);a.equal(out.status,'STOPPED');a.equal(out.error,'PAIRING_REQUIRED');
  a.equal(r.f.calls.length,0);a.deepEqual(r.f.journal(),journal);a.equal(r.c.view().current,false);preserved(r.f);
});
for(const [name,revoke] of [['disconnect',r=>r.c.disconnect()],['local invalidation',r=>r.ctrl.invalidate()],['markStale',r=>r.ctrl.markStale()]]){
  test('SR-01 '+name+' while the controller reads the journal stops all mutation',async()=>{
    const r=rig();await inspect(r);
    const revoked=during(r.f,'read',()=>true,()=>revoke(r));
    const out=await r.sync();await revoked();
    a.equal(out.status,'STOPPED');a.equal(out.current,false);
    a.equal(r.f.calls.length,0);a.equal(r.ctrl.view().current,false);preserved(r.f);
  });
}
test('SR-01 disconnect during the final journal write never yields a current result',async()=>{
  const r=rig();await inspect(r);
  const revoked=during(r.f,'write',x=>x.pending===false&&x.last!==null,()=>r.c.disconnect());
  const out=await r.sync();await revoked();
  a.equal(out.current,false);a.equal(r.c.view().current,false);a.equal(r.f.journal().blocked,true);preserved(r.f);
});

test('SR-02 signed invalidation during a chart write is durable and blocks the older publication after reload and restart',async()=>{
  const r=rig();await inspect(r);
  const inv=duringCreate(r.f,()=>r.invalidate(2));
  const out=await r.sync();
  a.equal(out.status,'STOPPED');a.equal(out.current,false);
  a.equal((await inv()).status,'INVALIDATED_RETAINED');
  latched(r.f,2);a.equal(r.f.journal().pending,true);a.deepEqual(r.f.calls,['create']);
  r.f.reload();await olderStaysBlocked(r);
});
for(const [name,match,calls] of [
  ['candidate',x=>x.pending===true,0],
  ['final',x=>x.pending===false&&x.last!==null,11],
]){
  test('SR-02 signed invalidation during the '+name+' journal write is not overwritten',async()=>{
    const r=rig();await inspect(r);
    const inv=during(r.f,'write',match,()=>r.invalidate(2));
    const out=await r.sync();
    a.equal(out.current,false);
    a.equal((await inv()).status,'INVALIDATED_RETAINED');
    latched(r.f,2);a.equal(r.f.calls.length,calls);a.equal(r.c.view().current,false);
    r.f.reload();await olderStaysBlocked(r);
  });
}
test('SR-02 invalidation from a second controller while the writer holds the lock survives the writer',async()=>{
  const r=rig();await inspect(r);const other=r.f.create();
  const event={instance_id:'instance:synthetic:1',event_seq:2,invalidated:true,snapshot_id:null};
  const inv=duringCreate(r.f,()=>other.invalidate(event));
  const out=await r.sync();
  a.equal((await inv()).status,'INVALIDATED_RETAINED');
  a.equal(out.current,false);latched(r.f,2);a.equal(r.c.view().current,false);
});
test('SR-02 a failed invalidation write is reported and recorded again by the stopping writer',async()=>{
  const r=rig();await inspect(r);
  const inv=duringCreate(r.f,()=>{
    const real=r.f.store.write;
    r.f.store.write=async()=>{r.f.store.write=real;throw Error('interrupted');};
    return r.invalidate(2);
  });
  const out=await r.sync();
  a.equal((await inv()).status,'STOPPED');a.equal(out.current,false);
  latched(r.f,2);
});
test('SR-02 a failed idle invalidation write still refuses the older publication in this session',async()=>{
  const r=rig();await synced(r);const calls=r.f.calls.length;
  const real=r.f.store.write;r.f.store.write=async()=>{r.f.store.write=real;throw Error('interrupted');};
  a.equal((await r.invalidate(2)).status,'STOPPED');
  const out=await r.sync();a.equal(out.error,'EVENT_SEQ_REGRESSION');
  const raw=await r.ctrl.apply(publication(),undefined,{ownerInitiated:true,
    event:{instance_id:'instance:synthetic:1',event_seq:1,invalidated:false,snapshot_id:publication().meta.snapshot_id}});
  a.equal(raw.rejection,'EVENT_SEQ_REGRESSION');a.equal(r.f.calls.length,calls);
});
test('SR-02 signed invalidation during the first Inspect is written with the initial journal',async()=>{
  const r=rig();
  const inv=during(r.f,'write',()=>true,()=>r.invalidate(2));
  await r.ctrl.inspect();await inv();
  latched(r.f,2);await olderStaysBlocked(r);
});
test('SR-02 signed invalidation during explicit Clear is retained',async()=>{
  const r=rig();await synced(r);
  const inv=during(r.f,'write',x=>x.pending===false,()=>r.invalidate(2));
  a.equal((await r.c.clear({ownerInitiated:true})).status,'CLEARED');await inv();
  latched(r.f,2);await olderStaysBlocked(r);
});
test('SR-02 a newer publication after the invalidation is still accepted',async()=>{
  const r=rig();await synced(r);
  a.equal((await r.invalidate(2)).status,'INVALIDATED_RETAINED');
  r.setNow(T+1000);
  a.equal((await r.sync(publication({time:T+1000,sequence:2}),3)).status,'SYNCED');
  a.equal(r.f.journal().blocked,false);a.equal(r.f.journal().event.event_seq,3);a.equal(r.c.view().current,true);
});

const identityChanges={symbol:'NQ',namespace:'projectx',data_source:'other',metadata_verified:true,contract:'MNQM27',
  contract_id:'SYNTH:MNQ:MNQM27',rollover_id:'roll:2',session_id:'session:2',trading_date:'2027-01-16'};
test('SR-04 identity change while Inspect is awaiting does not bind the new identity',async()=>{
  for(const [op,match] of [['read',()=>true],['write',()=>true]]){
    const r=rig(),next=publication({session:'session:2'});
    during(r.f,op,match,()=>r.setIdentity(next.meta));
    const out=await r.ctrl.inspect();
    a.equal(out.status,'STOPPED',op);a.equal(out.error,'EXACT_IDENTITY_MISMATCH',op);
    const applied=await r.ctrl.apply(next,undefined,{ownerInitiated:true,requireInspect:true});
    a.equal(applied.status,'STOPPED',op);a.equal(r.f.calls.length,0,op);
    await inspect(r);
    a.equal((await r.ctrl.apply(next,undefined,{ownerInitiated:true,requireInspect:true})).status,'SYNCED',op);
  }
});
test('SR-04 view() is no longer current after an observed clock rollback',async()=>{
  const r=rig();await synced(r);
  r.setNow(T+5000);a.equal(r.ctrl.view().current,true);
  r.setNow(T+1000);a.equal(r.ctrl.view().current,false);
  r.setNow(T+6000);a.equal(r.ctrl.view().current,false);
  a.equal(r.f.journal().expiresAt,T+10000);
});
test('SR-04 view() and expire() are not current after any identity component changes',async()=>{
  for(const [key,value] of Object.entries(identityChanges)){
    const r=rig();await synced(r);const base=publication().meta;
    r.setIdentity({...base,[key]:value});a.equal(r.ctrl.view().current,false,key);
    r.setIdentity(base);a.equal(r.ctrl.view().current,false,key);
    const q=rig();await synced(q);q.setIdentity({...base,[key]:value});
    a.equal((await q.ctrl.expire()).status,'EXPIRED_RETAINED',key);preserved(q.f);
  }
});
test('SR-02 an invalidation stored by another controller before the chart is touched stops the writer',async()=>{
  const r=rig();await inspect(r);const other=r.f.create();
  const event={instance_id:'instance:synthetic:1',event_seq:2,invalidated:true,snapshot_id:null};
  // Land it between the writer's preflight read and its candidate write.
  const real=r.f.store.read;let reads=0;
  r.f.store.read=async()=>{
    if(++reads===2){r.f.store.read=real;a.equal((await other.invalidate(event)).status,'INVALIDATED_RETAINED');}
    return real();
  };
  const out=await r.sync();
  a.equal(out.current,false);a.equal(r.f.calls.length,0);latched(r.f,2);a.equal(r.f.journal().pending,false);
});
test('SR-02 a stale invalidation after a newer commit never moves the stored watermark backwards',async()=>{
  const r=rig();await synced(r);r.setNow(T+1000);
  const older={instance_id:'instance:synthetic:1',event_seq:2,invalidated:true,snapshot_id:null};
  const inv=during(r.f,'write',x=>x.pending===false,()=>r.ctrl.invalidate(older));
  const out=await r.sync(publication({time:T+1000,sequence:2,step:0.25}),5);
  a.equal(out.current,false);a.equal((await inv()).error,'EVENT_SEQ_REGRESSION');
  a.equal(r.f.journal().event.event_seq,5);
});

/* Independent review follow-up: L1-L4. */
for(const [name,seed] of [['nothing synced',false],['an earlier publication synced',true]]){
  test('L1 a signed invalidation whose write failed can be redelivered and persisted: '+name,async()=>{
    const r=rig();await inspect(r);if(seed)a.equal((await r.sync()).status,'SYNCED');
    const real=r.f.store.write;r.f.store.write=async()=>{r.f.store.write=real;throw Error('interrupted');};
    a.equal((await r.invalidate(3)).status,'STOPPED');
    a.equal((await r.invalidate(3)).status,'INVALIDATED_RETAINED');
    latched(r.f,3);
    // Redelivery of an already stored invalidation is harmless, and it stays latched.
    a.equal((await r.invalidate(3)).status,'INVALIDATED_RETAINED');latched(r.f,3);
    a.equal((await r.sync(publication(),3)).error,'INVALIDATED_EVENT');
    await olderStaysBlocked(r);
  });
}
const otherConsumer=c=>createConsumer({controller:c,clock:()=>T,verify:()=>false,expectedProducer:producer().identity,
  expectedIdentity:()=>publication().meta,randomNonce:nonceFactory()});
for(const [name,fire] of [['invalidate()',c=>c.invalidate()],['consumer disconnect()',c=>otherConsumer(c).disconnect()]]){
  for(const previouslyBlocked of [false,true]){
    test('L2 '+name+' from a second controller during a chart write is retained'+(previouslyBlocked?' over an earlier block':''),async()=>{
      const r=rig();await inspect(r);if(previouslyBlocked)await r.ctrl.invalidate();
      const other=r.f.create(),revoked=duringCreate(r.f,()=>fire(other));
      const out=await r.sync();
      a.equal((await revoked()).status,'INVALIDATED_RETAINED');
      a.equal(out.current,false);a.equal(r.f.journal().blocked,true);a.equal(r.ctrl.view().current,false);preserved(r.f);
    });
  }
}
test('L2 a second controller block stored before the chart is touched stops the writer',async()=>{
  const r=rig();await inspect(r);const other=r.f.create();
  const real=r.f.store.read;let reads=0;
  r.f.store.read=async()=>{
    if(++reads===2){r.f.store.read=real;a.equal((await other.invalidate()).status,'INVALIDATED_RETAINED');}
    return real();
  };
  const out=await r.sync();
  a.equal(out.current,false);a.equal(r.f.calls.length,0);a.equal(r.f.journal().blocked,true);a.equal(r.f.journal().pending,false);
});
for(const [name,revoke] of [
  ['controller invalidate()',r=>r.ctrl.invalidate()],
  ['controller markStale()',r=>r.ctrl.markStale()],
  ['a second sync failing its signature',r=>{const env=r.envelope();env.signature='A'.repeat(88);return r.c.sync(env,{ownerInitiated:true});}],
  ['a second sync without a nonce',r=>r.c.sync({}, {ownerInitiated:true})],
]){
  test('L3 '+name+' while the consumer reads the journal stops all mutation',async()=>{
    const r=rig();await inspect(r);
    const env=r.envelope(),release=r.holdJournal();
    const pending=r.c.sync(env,{ownerInitiated:true});
    await revoke(r);release();
    const out=await pending;
    a.equal(out.status,'STOPPED');a.equal(out.current,false);a.equal(r.f.calls.length,0);preserved(r.f);
    // A fresh owner request afterwards is unaffected.
    await inspect(r);a.equal((await r.sync()).status,'SYNCED');
  });
}
test('L4 an already-expired view() observation is still a clock floor',async()=>{
  const r=rig();await synced(r);const calls=r.f.calls.length;
  r.setNow(T+20000);a.equal(r.ctrl.view().current,false);
  r.setNow(T+1000);
  const out=await r.sync();
  a.equal(out.current,false);a.notEqual(out.status,'SYNCED');a.equal(r.ctrl.view().current,false);
  a.equal(r.f.calls.length,calls);a.equal(r.f.journal().expiresAt,T+10000);
});

/* L5: a held invalidation from an earlier producer instance and a newer instance's watermark. */
const {PRODUCER}=require('./fixtures/b06-envelopes');
const NEW_INSTANCE='instance:synthetic:2';
function repaired(r){
  const prod=producer({...PRODUCER,instance_id:NEW_INSTANCE});let now=T;
  const c=createConsumer({controller:r.ctrl,clock:()=>now,verify:prod.verify,expectedProducer:prod.identity,
    expectedIdentity:()=>publication().meta,randomNonce:nonceFactory(),readJournal:async()=>r.f.journal()});
  const send=env=>c.sync(env,{ownerInitiated:true});
  return {c,setNow(t){now=t;r.setNow(t);},
    sync:(p,event)=>send(prod.current(p,{nonce:c.requestNonce(),event})),
    invalidate:event=>send(prod.noncurrent({nonce:c.requestNonce(),event,at:now,expiresAt:now+5000}))};
}
const watermark=f=>{const e=f.journal().event;return [e.instance_id,e.event_seq,e.invalidated];};
/* Old instance invalidated, new instance synced, then cleared so the next write creates lines. */
async function rePaired({invalidateOld}){
  const r=rig();await synced(r);
  if(invalidateOld)a.equal((await r.invalidate(2)).status,'INVALIDATED_RETAINED');
  const n=repaired(r);n.setNow(T+1000);
  a.equal((await n.sync(publication({time:T+1000,sequence:2}),5)).status,'SYNCED');
  a.equal((await r.ctrl.clear({ownerInitiated:true})).status,'CLEARED');
  n.setNow(T+2000);
  return {r,n};
}
for(const [name,revoke] of [['disconnect',x=>x.n.c.disconnect()],['local invalidate',x=>x.r.ctrl.invalidate()]]){
  test('L5 a held old-instance invalidation does not replace a newer watermark on '+name,async()=>{
    const x=await rePaired({invalidateOld:true}),revoked=duringCreate(x.r.f,()=>revoke(x));
    const out=await x.n.sync(publication({time:T+2000,sequence:3}),7);await revoked();
    a.equal(out.current,false);a.deepEqual(watermark(x.r.f),[NEW_INSTANCE,7,false]);
    a.equal(x.r.f.journal().blocked,true);preserved(x.r.f);
  });
}
test('L5 an old-instance invalidation arriving during a newer write keeps the newer watermark, blocked',async()=>{
  const x=await rePaired({invalidateOld:false}),revoked=duringCreate(x.r.f,()=>x.r.invalidate(2));
  const out=await x.n.sync(publication({time:T+2000,sequence:3}),7);await revoked();
  a.equal(out.current,false);a.deepEqual(watermark(x.r.f),[NEW_INSTANCE,7,false]);
  a.equal(x.r.f.journal().blocked,true);preserved(x.r.f);
});
test('L5 control: a new-instance invalidation survives the writer restoring an older record',async()=>{
  const r=rig();await synced(r);const n=repaired(r);n.setNow(T+1000);
  const inv=during(r.f,'write',x=>x.pending===true,()=>n.invalidate(6));
  const out=await n.sync(publication({time:T+1000,sequence:2,step:0.25}),5);await inv();
  a.equal(out.current,false);a.deepEqual(watermark(r.f),[NEW_INSTANCE,6,true]);a.equal(r.f.journal().blocked,true);
});
