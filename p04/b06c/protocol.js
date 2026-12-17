/* B06-C: offline UI/protocol seam. No network, browser APIs, storage writes or drawing engine. */
'use strict';
const {validateHeader,validateCurrent,canonical,IDENTITY}=require('../publication-envelope');
const {randomBytes}=require('node:crypto');
const safeCode=e=>/^[A-Z][A-Z0-9_]{1,79}$/.test(e?.message||'')?e.message:'UNEXPECTED_FAILURE';
const fail=code=>{throw Error(code);};
const need=(ok,code)=>{if(!ok)fail(code);};
const copy=x=>JSON.parse(JSON.stringify(x));
const sameIdentity=(a,b)=>!!a&&!!b&&IDENTITY.every(k=>a[k]!==undefined&&a[k]===b[k]);
const sameScope=(a,b)=>sameIdentity(a?.identity,b?.identity)&&a.generation===b.generation&&a.chartId===b.chartId;
const fingerprint=e=>canonical({meta:e.meta,payload:e.payload,states:e.states,unavailable:e.unavailable,unsupported_zones:e.unsupported_zones});
const sessionCats=['prior-day','london','overnight','premarket'];
// All ports are synthetic injections. The old PR4 createConsumer/controller must NOT be wired here.
// A successful mock lifecycle port must call recheck immediately before EACH mutation boundary.
function createManualSync({clock,openMockPair,inspectChart,lifecycle,readJournal,nonceFactory=()=>randomBytes(24).toString('base64url')}){
  need([clock,openMockPair,inspectChart,readJournal,nonceFactory,lifecycle?.apply,lifecycle?.clear].every(f=>typeof f==='function'),'MISSING_MOCK_PORT');
  let pair=null,scope=null,epoch=0,busy=false,last=null,watermark=null,error=null,phase='idle';
  const used=new Set();
  const stopped=code=>{error=code;phase='stopped';return {status:'STOPPED',error:code,current:false};};
  const guarded=async fn=>{
    if(busy)return {status:'STOPPED',error:'ANOTHER_ACTION',current:false};
    busy=true;error=null;try{return await fn();}catch(e){return stopped(safeCode(e));}finally{busy=false;}
  };
  function verifiedScope(s){
    need(s?.status==='READY'&&s.verified===true&&s.identity?.namespace==='synthetic'&&s.identity?.data_source==='synthetic'&&s.identity?.metadata_verified===false&&s.identity?.symbol==='MNQ'&&/^MNQ[HMUZ]\d{2}$/.test(s.identity?.contract)&&IDENTITY.every(k=>s.identity[k]!==undefined)&&typeof s.generation==='string'&&s.generation.length>0&&typeof s.chartId==='string'&&s.chartId.length>0,'CHART_SCOPE_UNVERIFIED');
    // Only identity metadata; never retain arbitrary chart response or prices.
    return {identity:Object.fromEntries(IDENTITY.map(k=>[k,s.identity[k]])),generation:s.generation,chartId:s.chartId};
  }
  function active(token){need(pair&&epoch===token,'PAIRING_LOST');}
  async function checkScope(bound){
    need(scope&&sameScope(scope,bound),'INSPECT_REQUIRED');
    const now=verifiedScope(await inspectChart());
    need(sameScope(bound,now),'CHART_SCOPE_CHANGED');
  }
  // The only watermark writer. Requests can finish out of order, so never move the event
  // backwards and never turn an invalidated event current again.
  function advance(next){
    if(watermark){
      need(next.event_seq>=watermark.event_seq,'EVENT_SEQ_REGRESSION');
      if(!next.invalidated&&next.event_seq===watermark.event_seq){
        need(!watermark.invalidated,'INVALIDATED_EVENT');
        need(watermark.fingerprint===next.fingerprint,'EVENT_SEQ_REUSED');
      }
    }
    watermark=next;
  }
  async function request(bound,token){
    active(token);
    const n=nonceFactory();
    need(typeof n==='string'&&/^[A-Za-z0-9_-]{22,128}$/.test(n)&&!used.has(n)&&used.size<4096,'NONCE_GENERATION_FAILED');
    used.add(n);
    const p=pair;
    // Mock-only request; no endpoint is opened. A fresh challenge is consumed even on failure.
    const env=await p.exchange({request_nonce:n,audience:p.expected.audience,instance_id:p.expected.instance_id});
    active(token);
    const now=clock();
    const current=validateHeader(env,{now,expected:p.expected,nonce:n,verify:p.verify,watermark});
    if(!current){
      advance({instance_id:env.instance_id,event_seq:env.publication_event_seq,invalidated:true});
      fail('PRODUCER_'+env.reason.toUpperCase());
    }
    const journal=await readJournal();
    active(token);
    const plan=validateCurrent(env,{now:clock()},bound.identity,journal);
    const fp=fingerprint(env);
    advance({instance_id:env.instance_id,event_seq:env.publication_event_seq,invalidated:false,fingerprint:fp});
    need(plan.payload.lines.length>0,'NO_VALIDATED_LEVELS');
    return {plan,event:env.publication_event_seq,fp};
  }
  return Object.freeze({
    pair:()=>guarded(async()=>{
      need(!pair,'DISCONNECT_FIRST');
      const token=epoch;
      const p=await openMockPair();
      need(epoch===token,'PAIRING_LOST');
      need(p?.mockOnly===true&&p.expected&&['issuer','key_id','instance_id','audience'].every(k=>typeof p.expected[k]==='string'&&p.expected[k].length>0)&&typeof p.verify==='function'&&typeof p.exchange==='function','PAIRING_UNVERIFIED');
      // Pin comes from the independent mock pairing port, never the response.
      const next=Object.freeze({...p.expected});
      // Do not reset a same-instance ordering watermark on re-pair.
      if(watermark&&watermark.instance_id!==next.instance_id)watermark=null;
      // A new pairing never inherits an earlier Inspect; Sync needs an explicit rebind.
      pair={expected:next,verify:p.verify,exchange:p.exchange};scope=null;phase='idle';
      return {status:'PAIRED',current:false};
    }),
    disconnect:()=>{epoch++;pair=null;phase='stopped';error='PAIRING_LOST';return {status:'DISCONNECTED',current:false};},
    inspect:()=>guarded(async()=>{
      phase='idle';scope=null;
      const token=epoch;
      const seen=verifiedScope(await inspectChart());
      need(epoch===token,'PAIRING_LOST');
      scope=seen;
      return {status:'READY',current:false};
    }),
    sync:()=>guarded(async()=>{
      phase='checking';
      need(pair,'PAIRING_REQUIRED');need(scope,'INSPECT_REQUIRED');
      const token=epoch,bound=copy(scope);
      await checkScope(bound);
      const first=await request(bound,token);
      let checks=0,deadline=first.plan.payload.expiresAt,failed=false,permitOpen=true;
      const recheck=async()=>{
        try{
          need(permitOpen&&!failed,'PERMIT_CLOSED');active(token);await checkScope(bound);
          const next=await request(bound,token);
        // Chart identity may change during the exchange or journal read.
        await checkScope(bound);
          need(next.event===first.event&&next.fp===first.fp,'PUBLICATION_SUPERSEDED');
          deadline=Math.min(deadline,next.plan.payload.expiresAt);
          active(token);need(clock()<deadline,'EXPIRED_PUBLICATION');
          // A sibling may have failed, or Sync returned, while this recheck was waiting.
          need(permitOpen&&!failed,'PERMIT_CLOSED');checks++;
          return {expiresAt:deadline};
        }catch(e){failed=true;throw e;}
      };
      let r;
      try{
        // No direct drawing call. Only the future corrected B06-B port may consume this permit.
        r=await lifecycle.apply({plan:copy(first.plan),scope:copy(bound),recheck});
      }finally{permitOpen=false;}
      need(!failed&&checks>0,'CURRENTNESS_CHECK_REQUIRED');
      active(token);need(clock()<deadline,'EXPIRED_PUBLICATION');
      need(r?.status==='SYNCED'&&r.current===true,'SYNC_'+(typeof r?.error==='string'&&/^[A-Z0-9_]{1,60}$/.test(r.error)?r.error:'NOT_VERIFIED'));
      const m=first.plan.meta;
      last={scope:bound,deadline,snapshotId:m.snapshot_id,sequence:m.sequence,revision:m.revision,event:first.event,
        unavailable:[...first.plan.unavailable],unsupportedCount:first.plan.unsupported_zones.length,
        levels:first.plan.payload.lines.map(l=>({id:l.id,label:l.label,category:l.category,state:first.plan.states[l.id]}))};
      phase='synced';return {status:'SYNCED',current:true};
    }),
    clear:()=>guarded(async()=>{
      phase='checking';need(scope,'INSPECT_REQUIRED');
      const bound=copy(scope);await checkScope(bound);
      // Clear uses separate ownership verification, never a publication or stale permit.
      const r=await lifecycle.clear({scope:bound});
      need(r?.status==='CLEARED'&&r.ownershipVerified===true,'CLEAR_NOT_VERIFIED');
      last=null;phase='cleared';return {status:'CLEARED',current:false};
    }),
    view:()=>{
      // Expiry latches: a wall-clock rollback never restores a fresh label.
      if(last&&clock()>=last.deadline)last.expired=true;
      const fresh=!!last&&!last.expired&&phase==='synced'&&!!pair&&sameScope(scope,last.scope)&&clock()<last.deadline;
      return {mockOnly:true,connection:pair?'mock connected':'disconnected',pairing:pair?'paired (temporary)':'unpaired',busy,
        chart:scope?copy(scope.identity):null,phase,error,
        freshness:fresh?'fresh':last?'stale':'unavailable',
        freshnessNote:fresh?'Fresh at last authenticated check; not continuous verification.':last?'Existing lines may remain; not current.':'No verified synchronized publication.',
        snapshot:last?{id:last.snapshotId,sequence:last.sequence,revision:last.revision,event:last.event,expiresAt:last.deadline,
          levels:copy(last.levels),unavailable:[...last.unavailable],unsupportedCount:last.unsupportedCount,
          partialContext:last.revision===0&&last.levels.some(l=>sessionCats.includes(l.category))&&last.unavailable.length>0}:null,
        canSync:!!pair&&!!scope&&!busy,canClear:!!scope&&!busy};
    }
  });
}
module.exports={createManualSync};
