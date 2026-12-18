/* B06 offline publication-envelope validation and consumer adapter (synthetic only). Contract v2.
 * Pure validation over an in-memory producer envelope. Opens no transport, performs no pairing,
 * reads no chart. Provenance is checked through an injected `verify` function (tests use an
 * ephemeral in-process ECDSA P-256 key); a digest is never accepted as provenance.
 * Every deadline is the ORIGINAL producer deadline; nothing here extends or renews a lease. */
'use strict';
const {plan}=require('./mock-sync');

const ENVELOPE_KEYS='schema_version purpose issuer key_id instance_id publication_event_seq request_nonce audience context_current reason readiness meta response payload states unavailable unsupported_zones signature';
const NONCURRENT_KEYS='schema_version purpose issuer key_id instance_id publication_event_seq request_nonce audience context_current reason response signature';
const IDENTITY=['symbol','namespace','data_source','metadata_verified','contract','contract_id','rollover_id','session_id','trading_date'];
const REASONS=['current','invalidated','superseded','expired','warming_up','blocked','unavailable'];
const keys=(o,k)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===k.split(' ').sort().join('|');
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const str=(x,re)=>typeof x==='string'&&re.test(x);
const nonceOk=x=>str(x,/^[A-Za-z0-9_-]{22,128}$/);
function check(ok,code){if(!ok)throw Error(code);}

/* Deterministic canonical bytes: sorted keys, no whitespace, reject non-finite numbers,
 * non-plain values and excessive depth. Signature field is excluded. */
function canonical(v,depth=0){
  check(depth<=8,'CANONICAL_DEPTH');
  if(v===null||typeof v==='boolean'||typeof v==='string')return JSON.stringify(v);
  if(typeof v==='number'){check(Number.isFinite(v),'CANONICAL_NUMBER');return JSON.stringify(v);}
  if(Array.isArray(v))return '['+v.map(x=>canonical(x,depth+1)).join(',')+']';
  check(typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype,'CANONICAL_TYPE');
  return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k],depth+1)).join(',')+'}';
}
function signedBytes(env){const {signature,...rest}=env;return Buffer.from(canonical(rest),'utf8');}

/* Effective mutation deadline: min of all original bounds. Never larger than any input. */
function effectiveDeadline(m,response,payload){
  return Math.min(m.serverLeaseExpiresAt,m.providerExpiresAt,m.completedExpiresAt,m.originalExpiresAt,response.expiresAt,payload?payload.expiresAt:Infinity);
}

/* Validate the outer envelope (header, provenance, ordering, request binding).
 * ctx: {now, expected:{issuer,key_id,instance_id,audience}, nonce, verify(bytes,sig,key_id)->bool,
 *       watermark:{instance_id,event_seq,invalidated}|null} */
function validateHeader(env,ctx){
  check(env!==null&&typeof env==='object'&&!Array.isArray(env),'INVALID_ENVELOPE');
  const current=env.context_current===true;
  check(keys(env,current?ENVELOPE_KEYS:NONCURRENT_KEYS),'INVALID_ENVELOPE_FIELDS');
  check(env.schema_version===2&&env.purpose==='current_contextual_projection','UNKNOWN_SCHEMA_OR_PURPOSE');
  check(typeof env.context_current==='boolean'&&REASONS.includes(env.reason)&&(env.reason==='current')===current,'INVALID_CURRENTNESS');
  const e=ctx.expected;
  check(e&&env.issuer===e.issuer&&env.key_id===e.key_id,'PROVENANCE_MISMATCH');
  check(env.instance_id===e.instance_id,'INSTANCE_MISMATCH');
  check(env.audience===e.audience,'AUDIENCE_MISMATCH');
  check(nonceOk(env.request_nonce)&&env.request_nonce===ctx.nonce,'NONCE_MISMATCH');
  check(integer(env.publication_event_seq)&&env.publication_event_seq>0,'INVALID_EVENT_SEQ');
  check(typeof env.signature==='string'&&/^[A-Za-z0-9+/=_-]{16,512}$/.test(env.signature),'MISSING_SIGNATURE');
  let ok=false;try{ok=ctx.verify(signedBytes(env),env.signature,env.key_id)===true;}catch(_){ok=false;}
  check(ok,'SIGNATURE_INVALID');
  const w=ctx.watermark;
  if(w){
    check(w.instance_id===env.instance_id,'INSTANCE_MISMATCH');
    check(env.publication_event_seq>=w.event_seq,'EVENT_SEQ_REGRESSION');
    // The same invalidation may be delivered again, e.g. after its write failed.
    check(!(current&&w.invalidated&&env.publication_event_seq===w.event_seq),'INVALIDATED_EVENT');
  }
  check(keys(env.response,'at expiresAt')&&integer(env.response.at)&&integer(env.response.expiresAt)&&env.response.at<env.response.expiresAt,'INVALID_RESPONSE_METADATA');
  check(integer(ctx.now)&&env.response.at<=ctx.now,'FUTURE_RESPONSE');
  check(ctx.now<env.response.expiresAt,'EXPIRED_RESPONSE');
  return current;
}

/* Full validation of a current envelope. Returns the P04 plan (from mock-sync.plan) with the
 * effective deadline applied; throws a stable code on any failure. */
function validateCurrent(env,ctx,identity,journal){
  const m=env.meta;
  check(['context_ready_analysis_pending','full_analysis_ready'].includes(env.readiness),'CONTEXT_NOT_ELIGIBLE');
  if(env.readiness==='context_ready_analysis_pending')check(m?.revision===0,'CONTEXT_REVISION_NOT_ELIGIBLE');
  check(m&&typeof m==='object','INVALID_META');
  // Signed readiness must agree with the content it labels.
  const structural=['support','resistance','liquidity'];
  const hasStructural=Array.isArray(env.payload?.lines)&&env.payload.lines.some(l=>structural.includes(l?.category));
  if(env.readiness==='context_ready_analysis_pending')check(!hasStructural&&structural.every(c=>env.unavailable?.includes(c))&&env.unsupported_zones?.length===0,'READINESS_INCONSISTENT');
  for(const k of ['serverLeaseExpiresAt','providerExpiresAt','completedExpiresAt','originalExpiresAt','issuedAt'])check(integer(m[k]),'MISSING_'+k.toUpperCase());
  check(m.issuedAt<=ctx.now,'FUTURE_PUBLICATION');
  check(integer(m.publishedAt),'MISSING_PUBLISHEDAT');
  check(m.publishedAt<=ctx.now,'FUTURE_PUBLICATION');
  check(ctx.now<m.serverLeaseExpiresAt,'SERVER_LEASE_EXPIRED');
  check(ctx.now<m.providerExpiresAt,'PROVIDER_EXPIRED');
  check(ctx.now<m.completedExpiresAt,'COMPLETED_CANDLE_EXPIRED');
  check(m.originalExpiresAt===Math.min(m.providerExpiresAt,m.serverLeaseExpiresAt,m.completedExpiresAt),'ORIGINAL_EXPIRY_MISMATCH');
  // Stable per publication. The response deadline bounds one permit and is never persisted.
  check(env.payload?.expiresAt===m.originalExpiresAt,'PAYLOAD_EXPIRY_NOT_ORIGINAL');
  check(env.response.at>=m.publishedAt&&env.response.expiresAt<=m.originalExpiresAt,'RESPONSE_EXTENDS_ORIGINAL');
  check(identity&&IDENTITY.every(k=>identity[k]===m[k]),'EXACT_IDENTITY_MISMATCH');
  const raw={meta:m,payload:env.payload,unavailable:env.unavailable,unsupported_zones:env.unsupported_zones,states:env.states,response:env.response};
  const p=plan(raw,identity,ctx.now,journal);
  check(ctx.now<p.payload.expiresAt,'EXPIRED_PUBLICATION');
  return p;
}

/* Offline consumer adapter. Owner-initiated only: each sync needs an explicit owner flag and a
 * fresh nonce issued by this adapter. Wraps an existing P04 mock controller. */
function createConsumer({controller,clock,verify,expectedProducer,expectedIdentity,randomNonce,readJournal}){
  check(controller&&typeof clock==='function'&&typeof verify==='function'&&expectedProducer&&typeof expectedIdentity==='function'&&typeof randomNonce==='function','CONSUMER_DEPENDENCIES_REQUIRED');
  let watermark=null,pendingNonce=null,paired=true;const used=new Set();
  const stop=code=>({status:'STOPPED',error:code,current:false});
  // The in-memory watermark only moves forward; an invalidation wins a tie.
  const raise=next=>{if(!watermark||watermark.instance_id!==next.instance_id||next.event_seq>watermark.event_seq||(next.event_seq===watermark.event_seq&&next.invalidated))watermark=next;};
  return Object.freeze({
    /* Issue one single-use nonce for the next owner-initiated request. */
    requestNonce(){check(paired,'PAIRING_REQUIRED');check(used.size<4096,'PAIRING_RENEWAL_REQUIRED');const n=randomNonce();check(nonceOk(n)&&!used.has(n),'NONCE_GENERATION_FAILED');pendingNonce=n;return n;},
    async sync(env,{ownerInitiated=false,categories,recovery=false}={}){
      if(ownerInitiated!==true)return stop('OWNER_ACTION_REQUIRED');
      if(!paired)return stop('PAIRING_REQUIRED');
      const nonce=pendingNonce;pendingNonce=null;
      if(!nonce){controller.markStale();return stop('NONCE_REQUIRED');}
      if(used.has(nonce))return stop('NONCE_REPLAY');
      used.add(nonce);
      let p;
      // Any revocation from here on, including another sync failing, voids this request.
      const mark=controller.revocations();
      try{
        const now=clock();
        const journal=readJournal?await readJournal():null;
        const durable=journal?.event;
        const w=watermark??(durable?.instance_id===expectedProducer.instance_id?durable:null);
        const current=validateHeader(env,{now,expected:expectedProducer,nonce,verify,watermark:w});
        if(!current){
          // 'superseded' answers a stale currentness target and carries the live event:
          // it authorizes nothing and must not invalidate that event.
          if(env.reason==='superseded'){controller.markStale();return {status:'STOPPED',error:'PRODUCER_SUPERSEDED',reason:env.reason,current:false};}
          const next={instance_id:env.instance_id,event_seq:env.publication_event_seq,invalidated:true,snapshot_id:null};
          // Latch before persisting: a slow or failed write must not let an older publication pass.
          raise(next);
          const r=await controller.invalidate(next);
          return {...r,reason:env.reason,current:false};
        }
        // Disconnect may have completed while the journal was being read.
        if(!paired)return stop('PAIRING_REQUIRED');
        p=validateCurrent(env,{now},expectedIdentity(),journal);
        if(w&&env.publication_event_seq===w.event_seq&&w.snapshot_id!==p.meta.snapshot_id)throw Error('EVENT_SEQ_REUSED');
      }catch(e){controller.markStale();return stop(/^[A-Z_]+$/.test(e?.message)?e.message:'VALIDATION_FAILURE');}
      const next={instance_id:env.instance_id,event_seq:env.publication_event_seq,invalidated:false,snapshot_id:p.meta.snapshot_id};
      if(controller.revocations()!==mark)return stop('AUTHORITY_CHANGED');
      const command=recovery===true?controller.restore:controller.apply;
      const r=await command(p,categories,{ownerInitiated:true,event:next,requireInspect:true});
      if(r.status==='SYNCED')raise(next);
      if(r.current&&!paired)return {status:'STALE_RETAINED',current:false};
      return r;
    },
    /* Cached data never authorizes a mutation. Re-pairing means a new consumer. */
    refresh:()=>controller.refresh(),
    disconnect:()=>{paired=false;pendingNonce=null;controller.unbind();controller.markStale();return controller.invalidate();},
    clear:opts=>controller.clear(opts),
    view:()=>({...controller.view(),watermark:watermark&&{...watermark}})
  });
}
module.exports={canonical,signedBytes,effectiveDeadline,validateHeader,validateCurrent,createConsumer,IDENTITY};
