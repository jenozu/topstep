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
  // Optional port members: inspect, hide, restore, invalidate, disconnect, abort, current (see lifecycle.js).
function createManualSync({clock,openMockPair,inspectChart,lifecycle,readJournal,nonceFactory=()=>randomBytes(24).toString('base64url'),
  applyTimeoutMs=10000,setTimer=setTimeout,clearTimer=clearTimeout}){
  need([clock,openMockPair,inspectChart,readJournal,nonceFactory,lifecycle?.apply,lifecycle?.clear].every(f=>typeof f==='function'),'MISSING_MOCK_PORT');
  let pair=null,scope=null,clearScope=null,epoch=0,busy=false,last=null,error=null,phase='idle',unsettled=false;
  // One watermark per producer instance for the life of the service, across re-pairs.
  const used=new Set(),watermarks=new Map();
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
    const watermark=watermarks.get(next.instance_id);
    if(watermark){
      need(next.event_seq>=watermark.event_seq,'EVENT_SEQ_REGRESSION');
      if(!next.invalidated&&next.event_seq===watermark.event_seq){
        need(!watermark.invalidated,'INVALIDATED_EVENT');
        need(watermark.fingerprint===next.fingerprint,'EVENT_SEQ_REUSED');
      }
    }
    watermarks.set(next.instance_id,next);
  }
  const overtaken=(instance,event)=>{const w=watermarks.get(instance);return !!w&&(w.event_seq>event||(w.event_seq===event&&w.invalidated));};
  // A port call that never returns must not hold the service forever. The abandoned call
  // gets no further permit, and nothing else runs until it has actually settled.
  async function bounded(work,abandon){
    let timer,timedOut=false;
    const run=Promise.resolve().then(work);
    const late=new Promise((_,reject)=>{timer=setTimer(()=>{timedOut=true;reject(Error('LIFECYCLE_TIMEOUT'));},applyTimeoutMs);});
    try{return await Promise.race([run,late]);}
    catch(e){
      if(timedOut){unsettled=true;scope=null;clearScope=null;abandon?.();const done=()=>{unsettled=false;};run.then(done,done);}
      throw e;
    }finally{clearTimer(timer);}
  }
  // Pre/post-apply reads are bounded separately; do not nest timers inside apply.
  const boundedRead=work=>bounded(work,()=>{epoch++;});
  async function request(bound,token,target){
    active(token);
    const n=nonceFactory();
    need(typeof n==='string'&&/^[A-Za-z0-9_-]{22,128}$/.test(n)&&!used.has(n)&&used.size<4096,'NONCE_GENERATION_FAILED');
    used.add(n);
    const p=pair;
    // Mock-only request; no endpoint is opened. A fresh challenge is consumed even on failure.
    const env=await p.exchange({request_nonce:n,audience:p.expected.audience,instance_id:p.expected.instance_id,
      identity:copy(bound.identity),operation:target?'currentness':'projection',target:target?{...target}:null});
    active(token);
    // Unsigned refusal: never authority, never moves a watermark.
    if(env?.purpose==='projection_error')fail('PRODUCER_ERROR_'+(/^[A-Z_]{1,40}$/.test(env.error)?env.error:'UNKNOWN'));
    const now=clock();
    const current=validateHeader(env,{now,expected:p.expected,nonce:n,verify:p.verify,watermark:watermarks.get(p.expected.instance_id)});
    if(!current){
      if(env.reason!=='superseded'){
        const next={instance_id:env.instance_id,event_seq:env.publication_event_seq,invalidated:true};
        advance(next);
        try{await lifecycle.invalidate?.({...next,snapshot_id:null});}catch(_){/* latched in memory */}
      }
      fail('PRODUCER_'+env.reason.toUpperCase());
    }
    const journal=await readJournal();
    active(token);
    const stored=journal?.event;
    if(stored&&stored.instance_id===env.instance_id){
      need(env.publication_event_seq>=stored.event_seq,'EVENT_SEQ_REGRESSION');
      if(env.publication_event_seq===stored.event_seq){
        need(!stored.invalidated,'INVALIDATED_EVENT');
        need(stored.snapshot_id===env.meta?.snapshot_id,'EVENT_SEQ_REUSED');
      }
    }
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
      // A new pairing never inherits an earlier Inspect; Sync needs an explicit rebind.
      pair={expected:next,verify:p.verify,exchange:p.exchange};scope=null;clearScope=null;phase='idle';
      return {status:'PAIRED',current:false};
    }),
    disconnect:()=>{
      epoch++;pair=null;scope=null;phase='stopped';error='PAIRING_LOST';
      try{Promise.resolve(lifecycle.disconnect?.()).catch(()=>{});}catch(_){/* already disconnected */}
      return {status:'DISCONNECTED',current:false};
    },
    inspect:()=>guarded(async()=>{
      phase='idle';scope=null;clearScope=null;
      need(!unsettled,'LIFECYCLE_UNSETTLED');
      const token=epoch;
      const seen=verifiedScope(await boundedRead(()=>inspectChart()));
      need(epoch===token,'PAIRING_LOST');
      if(lifecycle.inspect){
        const r=await bounded(()=>lifecycle.inspect());
        need(epoch===token,'PAIRING_LOST');
        need(r?.status==='READY'||r?.status==='RESTORE_REQUIRED',r?.status==='RESTORE_REQUIRED'?'RESTORE_REQUIRED':'LIFECYCLE_INSPECT_FAILED');
      }
      scope=seen;clearScope=seen;
      return {status:'READY',recoveryRequired:false,current:false};
    }),
    sync:(options={})=>guarded(async()=>{
      const categories=options?.categories;
      const recovery=options?.recovery===true;
      if(recovery)need(typeof lifecycle.restore==='function','RESTORE_PORT_REQUIRED');
      phase='checking';
      need(!unsettled,'LIFECYCLE_UNSETTLED');
      need(pair,'PAIRING_REQUIRED');need(scope,'INSPECT_REQUIRED');
      const token=epoch,bound=copy(scope),instance=pair.expected.instance_id;
      const first=await boundedRead(async()=>{await checkScope(bound);active(token);return request(bound,token,null);});
      // original: the producer lease, never moved. validUntil: end of the latest response.
      const original=first.plan.payload.expiresAt,target={event:first.event,snapshot_id:first.plan.meta.snapshot_id,digest:first.plan.meta.digest,categories:categories??null,recovery};
      let checks=0,validUntil=Math.min(original,first.plan.response.expiresAt),failed=null,permitOpen=true;
      const recheck=async()=>{
        try{
          need(permitOpen&&!failed,'PERMIT_CLOSED');active(token);await checkScope(bound);
          const next=await request(bound,token,target);
        // Chart identity may change during the exchange or journal read.
        await checkScope(bound);
          need(next.event===first.event&&next.fp===first.fp,'PUBLICATION_SUPERSEDED');
          const expiresAt=Math.min(original,next.plan.response.expiresAt);
          const assert=()=>{
            need(permitOpen&&!failed,'PERMIT_CLOSED');active(token);
            need(!overtaken(instance,first.event),'INVALIDATED_EVENT');need(clock()<expiresAt,'EXPIRED_PUBLICATION');
          };
          // A sibling may have failed, or Sync returned, while this recheck was waiting.
          assert();checks++;validUntil=expiresAt;
          return {expiresAt,assert};
        }catch(e){failed??=safeCode(e);throw e;}
      };
      let r;
      try{
        // No direct drawing call. Only the future corrected B06-B port may consume this permit.
        const event={instance_id:instance,event_seq:first.event,invalidated:false,snapshot_id:target.snapshot_id};
        const port=recovery?lifecycle.restore:(categories?lifecycle.hide??lifecycle.apply:lifecycle.apply);
        r=await bounded(()=>port({plan:copy(first.plan),scope:copy(bound),categories,event,recheck}),
          ()=>{permitOpen=false;lifecycle.abort?.();});
      }finally{permitOpen=false;}
      // Report the refusal that actually stopped the port.
      if(failed&&r?.status!=='SYNCED')fail(failed);
      need(!failed&&checks>0,'CURRENTNESS_CHECK_REQUIRED');
      active(token);
      // The chart may have changed after the port's last recheck.
      await boundedRead(()=>checkScope(bound));
      active(token);need(clock()<validUntil,'EXPIRED_PUBLICATION');
      need(!overtaken(instance,first.event),'INVALIDATED_EVENT');
      const code=r?.error??r?.rejection;
      need(r?.status==='SYNCED'&&r.current===true,'SYNC_'+(typeof code==='string'&&/^[A-Z0-9_]{1,60}$/.test(code)?code:'NOT_VERIFIED'));
      const m=first.plan.meta;
      last={scope:bound,instance,validUntil,deadline:original,snapshotId:m.snapshot_id,sequence:m.sequence,revision:m.revision,event:first.event,
        unavailable:[...first.plan.unavailable],unsupportedCount:first.plan.unsupported_zones.length,
        levels:first.plan.payload.lines.map(l=>({id:l.id,label:l.label,category:l.category,state:first.plan.states[l.id]}))};
      phase='synced';return {status:'SYNCED',current:true};
    }),
    clear:()=>guarded(async()=>{
      phase='checking';need(!unsettled,'LIFECYCLE_UNSETTLED');need(clearScope,'INSPECT_REQUIRED');
      const token=epoch,bound=copy(clearScope);
      const seen=verifiedScope(await boundedRead(()=>inspectChart()));
      need(sameScope(bound,seen),'CHART_SCOPE_CHANGED');
      need(epoch===token,'PAIRING_LOST');
      // Clear uses separate ownership verification, never a publication or stale permit.
      let clearOpen=true,r;
      try{r=await bounded(()=>lifecycle.clear({scope:bound,assert:()=>{need(clearOpen,'PERMIT_CLOSED');need(epoch===token,'PAIRING_LOST');}}),()=>{clearOpen=false;lifecycle.abort?.();});}
      finally{clearOpen=false;}
      need(epoch===token,'PAIRING_LOST');
      need(r?.status==='CLEARED'&&r.ownershipVerified===true,'CLEAR_NOT_VERIFIED');
      last=null;phase='cleared';return {status:'CLEARED',current:false};
    }),
    view:()=>{
      // Expiry latches: a wall-clock rollback never restores a fresh label.
      if(last&&(clock()>=last.validUntil||overtaken(last.instance,last.event)))last.expired=true;
      const fresh=!!last&&!last.expired&&phase==='synced'&&!!pair&&sameScope(scope,last.scope)&&clock()<last.validUntil&&(lifecycle.current?lifecycle.current()===true:true);
      return {mockOnly:true,connection:pair?'mock connected':'disconnected',pairing:pair?'paired (temporary)':'unpaired',busy,
        chart:scope?copy(scope.identity):null,phase,error,
        freshness:fresh?'fresh':last?'stale':'unavailable',
        freshnessNote:fresh?'Fresh at last authenticated check; not continuous verification.':last?'Existing lines may remain; not current.':'No verified synchronized publication.',
        snapshot:last?{id:last.snapshotId,sequence:last.sequence,revision:last.revision,event:last.event,expiresAt:last.deadline,
          levels:copy(last.levels),unavailable:[...last.unavailable],unsupportedCount:last.unsupportedCount,
          partialContext:last.revision===0&&last.levels.some(l=>sessionCats.includes(l.category))&&last.unavailable.length>0}:null,
        canSync:!!pair&&!!scope&&!busy&&!unsettled,canClear:!!clearScope&&!busy&&!unsettled};
    }
  });
}
module.exports={createManualSync};
