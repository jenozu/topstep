'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs');
const {webcrypto,createHash}=require('node:crypto');
const {controller,cats}=require('../p04/mock-sync');
const {runP04Mock}=require('../p04/mock-adapter');
const T=1800000000000, clone=x=>JSON.parse(JSON.stringify(x));
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function publication({time=T,sequence=1,session='session:1',contract='MNQH27',roll='roll:1',date='2027-01-15',
  final=false,step=0,missing=[],structural=true}={}){
  const contract_id='SYNTH:MNQ:'+contract;
  const meta={snapshot_id:'snapshot:'+session+':'+sequence,session_id:session,contract_id,contract,symbol:'MNQ',
    namespace:'synthetic',data_source:'synthetic',metadata_verified:false,rollover_id:roll,trading_date:date,asOf:time,
    analysisAt:time,sequence,revision:0,supersedes_id:null,issuedAt:time,providerObservedAt:time,completedAt:time,providerExpiresAt:time+15000,serverLeaseExpiresAt:time+20000,completedExpiresAt:time+90000,originalExpiresAt:time+15000};
  const lines=[],states={};
  const add=(category,label,price,state,levelId)=>{
    const id='drawing:'+digest([['MNQ',contract_id,roll,'synthetic'],session,levelId,'horizontal_line']).slice(0,24);
    if(missing.includes(category))return;
    lines.push({id,category,label:label+(state==='developing'?' developing':''),price,color:'#00aaff',width:2,style:state==='developing'?2:0});
    states[id]=state;
  };
  for(const [i,[cat,hi,lo]] of [['prior-day','pdh','pdl'],['london','london_high','london_low'],['overnight','overnight_high','overnight_low'],['premarket','pmh','pml']].entries()){
    const state=i<2||final?'final':'developing';
    add(cat,hi,20005+i*10+(i>=2?step:0),state,'session:'+hi);
    add(cat,lo,20000+i*10,state,'session:'+lo);
  }
  if(structural)for(const [cat,price] of [['support',19990],['resistance',20100],['liquidity',20200]])add(cat,cat,price,'active','struct:'+cat);
  meta.digest=digest([meta,lines,states]);
  return {meta,payload:{version:1,source:'synthetic',contract,issuedAt:time,expiresAt:time+10000,lines},
    unavailable:[...missing,...(!structural?['support','resistance','liquidity']:[])],unsupported_zones:[],states,response:{at:time,expiresAt:time+10000}};
}
function setup(first=publication()){
  const user=['manual-a','manual-b'],m=new Map(user.map(id=>[id,null])),calls=[];
  let symbol=first.meta.contract,expected=first.meta,current=first.meta.issuedAt,serial=0,failure='',saved=null,held=false,failWrite=false;
  const chart={symbol:()=>symbol,getAllShapes:()=>[...m.keys()].map(id=>({id})),
    getShapeById:id=>{a.ok(!user.includes(id),'user shape read forbidden');return m.get(id);},
    createShape:async(point,o)=>{
      calls.push('create');if(failure==='collision')return user[0];
      const id='owned-'+(++serial);let p={...point},props={...o.overrides};
      m.set(id,{getPoints:()=>[{...p}],getProperties:()=>({...props}),
        setPoints:async v=>{calls.push('points');p={...v[0]};if(failure==='switch')symbol='MNQU27';},
        setProperties:async v=>{calls.push('style');Object.assign(props,v);},
        tamper:()=>{props.text='USER';}});
      if(failure==='createAfter')throw Error('partial');
      return id;
    },
    removeEntity:async id=>{a.ok(!user.includes(id),'user removal forbidden');calls.push('remove');m.delete(id);if(failure==='removeAfter')throw Error('partial');}};
  const api={chartsCount:()=>1,activeChartIndex:()=>0,activeChart:()=>chart};
  const frame={id:'tradingview_mock',src:'blob:https://topstepx.com/mock',contentWindow:{document:{},tradingViewApi:api}};
  const w={location:{origin:'https://topstepx.com'},document:{querySelectorAll:()=>[frame]},crypto:webcrypto};w.top=w;
  const store={read:async()=>clone(saved),write:async x=>{if(failWrite&&!x.pending){failWrite=false;throw Error('write interrupted');}saved=clone(x);}};
  const locks={request:async(name,opts,fn)=>{a.equal(name,'p04-mock-single-writer');a.equal(opts.ifAvailable,true);if(held)return fn(null);held=true;try{return await fn({});}finally{held=false;}}};
  const create=()=>controller({mockWindow:w,clock:()=>current,store,locks,expectedIdentity:()=>expected});
  return {user,m,calls,create,controller:create(),journal:()=>clone(saved),setNow:x=>current=x,
    setExpected:p=>expected=p.meta,setSymbol:x=>symbol=x,setFailure:x=>failure=x,setFailWrite:()=>failWrite=true,
    reload:(keep=false)=>{frame.id+='r';frame.src+='r';frame.contentWindow.document={};if(!keep)for(const k of m.keys())if(!user.includes(k))m.delete(k);}};
}
async function init(f,p){a.equal((await f.controller.inspect()).status,'READY');const r=await f.controller.apply(p);a.equal(r.status,'SYNCED',JSON.stringify(r));return r;}
const preserved=f=>a.ok(f.user.every(x=>f.m.has(x)));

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
  let r=await f.controller.refresh(['prior-day']);a.equal(r.counts.removed,9);a.equal(r.counts.unchanged,2);
  r=await f.controller.refresh(cats);a.equal(r.counts.created,9);
  const q=publication({time:T+1000,sequence:2,missing:['london'],structural:false});f.setNow(T+1000);
  r=await f.controller.apply(q);a.equal(r.counts.removed,5);a.equal(r.counts.unchanged,6);
  a.ok(r.unavailable.includes('london'));preserved(f);
});
test('exact expiry, repeated response cannot renew accepted lease, no historical resurrection',async()=>{
  const p=publication(),f=setup(p);await init(f,p);
  const duplicate=clone(p);duplicate.payload.expiresAt=T+14000;duplicate.response.expiresAt=T+14000;
  f.setNow(T+9000);a.equal((await f.controller.apply(duplicate)).status,'SYNCED');a.equal(f.journal().expiresAt,T+10000);
  f.setNow(T+10000);a.equal(f.controller.view().current,false);
  a.equal((await f.controller.expire()).status,'EXPIRED_CLEARED');a.deepEqual([...f.m.keys()],f.user);
  const before=f.calls.length;
  a.equal((await f.controller.apply(duplicate)).rejection,'INVALIDATED_SNAPSHOT');
  a.equal(f.calls.length,before);
});
test('disconnect/invalid publication fails closed and requires new publication',async()=>{
  const p=publication(),f=setup(p);await init(f,p);
  a.equal((await f.controller.invalidate()).status,'INVALIDATED_CLEARED');
  a.equal((await f.controller.apply(p)).rejection,'INVALIDATED_SNAPSHOT');
  const q=publication({time:T+1000,sequence:2});f.setNow(T+1000);
  a.equal((await f.controller.apply(q)).counts.created,11);preserved(f);
});
test('out-of-order and conflicting duplicate rejected before new mutation',async()=>{
  const p=publication(),f=setup(p);await init(f,p);
  const q=publication({time:T+1000,sequence:2});f.setNow(T+1000);await f.controller.apply(q);
  let r=await f.controller.apply(p);a.equal(r.rejection,'OUT_OF_ORDER');a.equal(r.counts.removed,11);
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
    const n=f.calls.length,r=await f.controller.invalidate();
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
    const r=await f.controller.apply(p);a.equal(r.status,'REJECTED_CLEARED');a.deepEqual(f.calls,[]);preserved(f);
  }
});
test('derived adapter preserves exact pinned P03 implementation except mock identity seam',async()=>{
  const original=fs.readFileSync(require.resolve('../p03/adapter'),'utf8');
  let derived=fs.readFileSync(require.resolve('../p04/mock-adapter'),'utf8');
  derived=derived.replace('/* P04 MOCK ONLY: mechanically derived from pinned P03 adapter; no extension entry point. */','/* P03: self-contained MAIN drawing transaction. P02 identity, marker, exact ID-set and readback safeguards. */')
    .replace("async function runP04Mock(wire, winArg, clock) {\n  if (!winArg || typeof clock !== 'function') return {status:'STOPPED',error:'MOCK_ONLY',attempted:false};\n  const w=winArg, now=clock;","async function runP03(wire, winArg, clock) {\n  const w=winArg||window, now=clock||(()=>Date.now());")
    .replace("chart.symbol()===req.expectedContract","chart.symbol()==='MNQH27'")
    .replace("p.contract===req.expectedContract","p.contract==='MNQH27'")
    .replace("check(typeof req.expectedContract==='string'&&/^MNQ[HMUZ]\\d{2}$/.test(req.expectedContract),'INVALID_EXPECTED_CONTRACT');\n    ","")
    .replace("ctx.src,req.expectedContract,0","ctx.src,'MNQH27',0")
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
  a.equal((await f.controller.refresh(cats)).counts.unchanged,11);preserved(f);
});
