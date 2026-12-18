'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs');
const {webcrypto,createHash}=require('node:crypto');
const {controller,cats}=require('../p04/mock-sync');
const {runP04Mock}=require('../p04/mock-adapter');
const {T,clone,digest,publication,setup,init,preserved}=require('./fixtures/p04-fixtures');

test('P04 all eight plus structural, duplicate prevention, stable update and finalization',async()=>{
  const p=publication(),f=setup(p),r=await init(f,p);
  a.equal(r.counts.created,11);
  const old=f.journal().registry.entries;
  const dupe=await f.controller.apply(p);a.equal(dupe.counts.unchanged,11);a.equal(f.calls.length,11);
  const q=publication({time:T+2000,sequence:2,step:0.25});f.setNow(T+2000);
  const u=await f.controller.apply(q);a.equal(u.counts.updated,2);a.equal(u.counts.unchanged,9);
  a.deepEqual(f.journal().registry.entries,old);
  const z=publication({time:T+4000,sequence:3,step:0.25,final:true});f.setNow(T+4000);
  const v=await f.controller.apply(z);a.equal(v.counts.updated,4);a.deepEqual(f.journal().registry.entries,old);
  preserved(f);
});
test('visibility and explicit unavailable categories remove only assistant drawings',async()=>{
  const p=publication(),f=setup(p);await init(f,p);
  let r=await f.controller.apply(p,['prior-day']);a.equal(r.counts.removed,9);a.equal(r.counts.unchanged,2);
  r=await f.controller.apply(p,cats);a.equal(r.counts.created,9);
  const q=publication({time:T+1000,sequence:2,missing:['london'],structural:false});f.setNow(T+1000);
  r=await f.controller.apply(q);a.equal(r.counts.removed,5);a.equal(r.counts.unchanged,6);
  a.ok(r.unavailable.includes('london'));preserved(f);
});
test('exact expiry, repeated response cannot renew accepted lease, no historical resurrection',async()=>{
  const p=publication();p.meta.providerExpiresAt=p.meta.originalExpiresAt=T+15000;const f=setup(p);await init(f,p);
  const duplicate=clone(p);duplicate.payload.expiresAt=T+14000;duplicate.response.expiresAt=T+14000;
  f.setNow(T+9000);a.equal((await f.controller.apply(duplicate)).status,'SYNCED');a.equal(f.journal().expiresAt,T+10000);
  f.setNow(T+10000);a.equal(f.controller.view().current,false);
  a.equal((await f.controller.expire()).status,'EXPIRED_RETAINED');a.equal(f.m.size,13);
  const before=f.calls.length;
  a.equal((await f.controller.apply(duplicate)).rejection,'INVALIDATED_SNAPSHOT');
  a.equal(f.calls.length,before);
});
test('disconnect/invalid publication fails closed and requires new publication',async()=>{
  const p=publication(),f=setup(p);await init(f,p);
  a.equal((await f.controller.invalidate()).status,'INVALIDATED_RETAINED');
  a.equal((await f.controller.apply(p)).rejection,'INVALIDATED_SNAPSHOT');
  const q=publication({time:T+1000,sequence:2});f.setNow(T+1000);
  a.equal((await f.controller.apply(q)).counts.unchanged,11);preserved(f);
});
test('out-of-order and conflicting duplicate rejected before new mutation',async()=>{
  const p=publication(),f=setup(p);await init(f,p);
  const q=publication({time:T+1000,sequence:2});f.setNow(T+1000);await f.controller.apply(q);
  let r=await f.controller.apply(p);a.equal(r.rejection,'OUT_OF_ORDER');a.equal(f.calls.length,11);
  const z=publication({time:T+2000,sequence:3});f.setNow(T+2000);await f.controller.apply(z);
  const conflict=clone(z);conflict.meta.digest='0'.repeat(64);r=await f.controller.apply(conflict);
  a.equal(r.rejection,'CONFLICTING_DUPLICATE');preserved(f);
});
test('completed session values cannot regress or change in the same in-memory scope',async()=>{
  const p=publication(),f=setup(p);await init(f,p);
  const q=publication({time:T+1000,sequence:2});q.payload.lines[0].price+=0.25;f.setNow(T+1000);
  const r=await f.controller.apply(q);a.equal(r.rejection,'COMPLETED_LEVEL_CHANGED');preserved(f);
});
test('wrong contract identity rejects and never reads or mutates the new chart',async()=>{
  const p=publication(),f=setup(p);await init(f,p);
  const q=publication({time:T+1000,sequence:2,contract:'MNQM27',roll:'roll:2'});f.setNow(T+1000);
  f.setSymbol('MNQM27');const n=f.calls.length;
  const r=await f.controller.apply(q);a.equal(r.rejection,'EXACT_IDENTITY_MISMATCH');
  a.equal(r.status,'STOPPED');a.equal(f.calls.length,n);a.equal(f.controller.view().current,false);preserved(f);
});
test('session replacement and quarterly rollover require explicit verified reload',async()=>{
  const p=publication(),f=setup(p);await init(f,p);const old=f.journal().registry.entries;
  const q=publication({time:T+1000,session:'session:2',date:'2027-01-16'});f.setExpected(q);f.setNow(T+1000);
  const r=await f.controller.apply(q);a.equal(r.counts.removed,11);a.equal(r.counts.created,11);
  a.ok(f.journal().registry.entries.every(e=>!old.some(o=>o.id===e.id)));
  const z=publication({time:T+2000,session:'session:3',contract:'MNQM27',roll:'roll:2',date:'2027-01-17'});
  f.setNow(T+2000);f.setExpected(z);f.setSymbol('MNQM27');
  const blocked=await f.controller.apply(z);a.equal(blocked.status,'STOPPED');a.equal(blocked.error,'RELOAD_OWNED_ID_SURVIVED');
  f.reload();const restored=await f.controller.restore(z);a.equal(restored.status,'SYNCED');a.equal(restored.counts.created,11);
  preserved(f);
});
test('interrupted transaction, durable pending and exact-baseline reload recovery',async()=>{
  const p=publication(),f=setup(p);a.equal((await f.controller.inspect()).status,'READY');
  f.setFailure('createAfter');let r=await f.controller.apply(p);
  a.equal(r.status,'STOPPED');a.equal(f.journal().pending,true);
  const n=f.calls.length;
  r=await f.controller.restore(p);a.equal(r.error,'UNCERTAIN_TRANSACTION_RELOAD_REQUIRED');a.equal(f.calls.length,n);
  f.reload();f.setFailure('');const second=f.create();
  r=await second.restore(p);a.equal(r.status,'SYNCED');a.equal(r.counts.created,11);
  a.equal(f.journal().pending,false);preserved(f);
});
test('response storage failure retains pending and cannot retry against same chart',async()=>{
  const p=publication(),f=setup(p);await f.controller.inspect();
  f.setFailWrite();const r=await f.controller.apply(p);a.equal(r.status,'STOPPED');a.equal(f.journal().pending,true);
  const n=f.calls.length;const next=f.create();a.equal((await next.restore(p)).error,'UNCERTAIN_TRANSACTION_RELOAD_REQUIRED');
  a.equal(f.calls.length,n);f.reload();a.equal((await next.restore(p)).status,'SYNCED');preserved(f);
});
test('ownership uncertainty and user baseline drift never trigger guessed deletion',async()=>{
  for(const mode of ['marker','missing','baseline']){
    const p=publication(),f=setup(p);await init(f,p);const e=f.journal().registry.entries[0];
    if(mode==='marker')f.m.get(e.entity).tamper();
    if(mode==='missing')f.m.delete(e.entity);
    if(mode==='baseline')f.m.set('new-user',null);
    const n=f.calls.length,r=await f.controller.clear({ownerInitiated:true});
    a.equal(r.status,'STOPPED');a.equal(f.calls.length,n);a.equal(f.controller.view().current,false);preserved(f);
  }
});
test('single writer and journal metadata only',async()=>{
  const p=publication(),f=setup(p);
  await f.controller.inspect();const results=await Promise.all([f.controller.apply(p),f.create().apply(p)]);
  a.equal(results.filter(r=>r.status==='SYNCED').length,1);
  a.equal(results.filter(r=>r.error==='ANOTHER_WRITER').length,1);
  const j=f.journal();a.equal(j.pending,false);a.equal(j.registry.entries.length,11);
  a.ok(!JSON.stringify(j).includes('"price"'));a.ok(!JSON.stringify(j).includes('"label"'));preserved(f);
});
test('malformed projected plans and unavailable contradiction rejected',async()=>{
  for(const mutate of [p=>p.payload.lines.push(p.payload.lines[0]),p=>p.payload.lines[0].price=20000.1,
    p=>p.payload.lines[0].id='invented',p=>p.unavailable.push('prior-day'),p=>delete p.states[p.payload.lines[0].id],
    p=>p.payload.source='live',p=>p.meta.symbol='NQ',p=>p.payload.expiresAt=p.meta.originalExpiresAt+1]){
    const p=publication(),f=setup(p);await f.controller.inspect();mutate(p);
    const r=await f.controller.apply(p);a.equal(r.status,'STOPPED');a.deepEqual(f.calls,[]);preserved(f);
  }
});
test('derived adapter preserves exact pinned P03 implementation except enumerated mock identity and safety seams',async()=>{
  const original=fs.readFileSync(require.resolve('../p03/adapter'),'utf8');
  let derived=fs.readFileSync(require.resolve('../p04/mock-adapter'),'utf8');
  derived=derived.replace('/* P04 MOCK ONLY: mechanically derived from pinned P03 adapter; no extension entry point. */','/* P03: self-contained MAIN drawing transaction. P02 identity, marker, exact ID-set and readback safeguards. */')
    .replace("async function runP04Mock(wire, winArg, clock, guard) {\n  if (!winArg || typeof clock !== 'function') return {status:'STOPPED',error:'MOCK_ONLY',attempted:false};\n  const w=winArg, now=clock;","async function runP03(wire, winArg, clock) {\n  const w=winArg||window, now=clock||(()=>Date.now());")
    .replace("chart.symbol()===req.expectedContract","chart.symbol()==='MNQH27'")
    .replace("p.contract===req.expectedContract","p.contract==='MNQH27'")
    .replace("check(typeof req.expectedContract==='string'&&/^MNQ[HMUZ]\\d{2}$/.test(req.expectedContract),'INVALID_EXPECTED_CONTRACT');\n    ","")
    .replace("ctx.src,req.expectedContract,0","ctx.src,'MNQH27',0")
    .replace("    // Restart proof is an in-memory projection of already verified owned final IDs.\n    // Validate it within this same chart transaction before any mutation.\n    if(req.finalProof!==undefined){\n      check(Array.isArray(req.finalProof)&&req.finalProof.length<=100,'INVALID_FINAL_PROOF');\n      for(const f of req.finalProof){\n        const e=entries.find(x=>x.id===f.id);\n        check(keys(f,'id price')&&e&&price(f.price)&&read(e).price===f.price,'FINAL_CONSISTENCY_UNPROVEN');\n      }\n    }\n",'')
    .replace("const tick=()=>{exact();check(guard===undefined||guard()===true,'AUTHORITY_CHANGED');if(req.mode!=='clear')fresh(req.payload);};","const tick=()=>{exact();if(req.mode!=='clear')fresh(req.payload);};")
    .replace("tick();read(e);const target=locate().chart;tick();attempted=true;\n      await target.removeEntity(e.entity);","tick();read(e);attempted=true;\n      await locate().chart.removeEntity(e.entity);")
    .replace("module.exports={runP04Mock}","module.exports={runP03}");
  a.equal(derived,original);
  a.equal((await runP04Mock('{}')).error,'MOCK_ONLY');
  a.equal(fs.existsSync(require('node:path').resolve(__dirname,'../p04/manifest.json')),false);
});
test('Python adapter projection drives the P03-derived mock transaction',async()=>{
  const projection=process.env.P04_PROJECTION_FILE;
  if(!projection)return; // CI invokes a separate explicit cross-language run.
  const p=JSON.parse(fs.readFileSync(projection,'utf8')),f=setup(p);
  const r=await init(f,p);a.equal(r.counts.created,11);a.equal(r.unsupported_zones.length,1);
  a.equal((await f.controller.apply(p,cats)).counts.unchanged,11);preserved(f);
});
