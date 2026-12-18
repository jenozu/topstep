/* Offline P04 controller. No browser activation or transport; mock dependencies only. */
'use strict';
const {runP04Mock}=require('./mock-adapter');
const {createHash}=require('node:crypto');
const cats=['prior-day','london','overnight','premarket','support','resistance','liquidity'];
const keys=(o,k)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===k.split(' ').sort().join('|');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.:/-]{1,160}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const token=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
const quarter=x=>typeof x==='string'&&/^MNQ[HMUZ]\d{2}$/.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const copy=x=>JSON.parse(JSON.stringify(x));
const sameSet=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
const unique=a=>new Set(a).size===a.length;
const IDENTITY=['symbol','namespace','data_source','metadata_verified','contract','contract_id','rollover_id','session_id','trading_date'];
const validEvent=e=>keys(e,'instance_id event_seq invalidated snapshot_id')&&id(e.instance_id)&&integer(e.event_seq)&&e.event_seq>0&&typeof e.invalidated==='boolean'&&(e.invalidated?e.snapshot_id===null:id(e.snapshot_id));
// True when invalidation `e` covers a record or publication whose event watermark is `own`.
const covers=(e,own)=>!own||(own.instance_id===e.instance_id&&own.event_seq<=e.event_seq);
function check(ok,code){if(!ok)throw Error(code);}
function meta(m){
  // Contract v2 adds publishedAt; records stored before it (and raw mock plans) lack it.
  const names='snapshot_id session_id contract_id contract symbol namespace data_source metadata_verified rollover_id trading_date asOf analysisAt sequence revision supersedes_id issuedAt providerObservedAt completedAt providerExpiresAt serverLeaseExpiresAt completedExpiresAt originalExpiresAt digest';
  const published=m?.publishedAt!==undefined;
  check(keys(m,published?names+' publishedAt':names),'INVALID_META');
  check([m.snapshot_id,m.session_id,m.contract_id,m.rollover_id].every(id)&&quarter(m.contract)&&m.symbol==='MNQ'&&hash(m.digest)&&/^\d{4}-\d{2}-\d{2}$/.test(m.trading_date),'INVALID_META_IDENTITY');
  check((m.namespace==='synthetic'&&m.data_source==='synthetic'&&m.metadata_verified===false&&m.contract_id.startsWith('SYNTH:MNQ:'))||
    (m.namespace==='projectx'&&['projectx_history','projectx_live'].includes(m.data_source)&&m.metadata_verified===true&&m.contract_id==='CON.F.US.MNQ.'+m.contract.slice(3)),'INVALID_NAMESPACE');
  check([m.asOf,m.analysisAt,m.issuedAt,m.providerObservedAt,m.completedAt,m.providerExpiresAt,m.serverLeaseExpiresAt,m.completedExpiresAt,m.originalExpiresAt,m.sequence,m.revision].every(integer)&&m.sequence>0&&m.completedAt<=m.providerObservedAt&&m.providerObservedAt<=m.asOf&&m.asOf<=m.analysisAt&&(published?integer(m.publishedAt)&&m.issuedAt<=m.publishedAt&&m.analysisAt<=m.publishedAt&&m.publishedAt<m.originalExpiresAt&&(m.revision>0||m.analysisAt<=m.issuedAt):m.analysisAt<=m.issuedAt)&&m.issuedAt<m.originalExpiresAt&&m.originalExpiresAt===Math.min(m.providerExpiresAt,m.serverLeaseExpiresAt,m.completedExpiresAt),'INVALID_META_CLOCK');
  check(m.revision===0?m.supersedes_id===null:id(m.supersedes_id)&&m.supersedes_id!==m.snapshot_id,'INVALID_REVISION');
}
function registry(r){
  check(keys(r,'version generation baseline entries')&&r.version===1&&hash(r.generation)&&hash(r.baseline)&&Array.isArray(r.entries)&&r.entries.length<=100,'INVALID_REGISTRY');
  for(const e of r.entries)check(keys(e,'id entity token')&&id(e.id)&&id(e.entity)&&!e.entity.includes('/')&&e.entity.length<=128&&token(e.token),'INVALID_REGISTRY_ENTRY');
  for(const k of ['id','entity','token'])check(unique(r.entries.map(e=>e[k])),'REGISTRY_COLLISION');
  return copy(r);
}
function projectionDigest(p){
  const lines=p.payload.lines.map(l=>[l.id,l.category,l.label,l.price*4,l.color,l.width,l.style,p.states[l.id]]).sort((a,b)=>a[0].localeCompare(b[0]));
  return createHash('sha256').update(JSON.stringify([lines,[...p.unavailable].sort(),[...p.unsupported_zones].sort()])).digest('hex');
}
function order(m,old){
  if(!old){check(m.revision===0,'UNKNOWN_REVISION_PARENT');return;}
  if(m.snapshot_id===old.snapshot_id){check(Object.keys(m).every(k=>m[k]===old[k]),'CONFLICTING_DUPLICATE');return;}
  const scope=['contract_id','contract','rollover_id','namespace','session_id','trading_date'];
  const same=scope.every(k=>m[k]===old[k]);
  check(m.analysisAt>=old.analysisAt&&m.issuedAt>=old.issuedAt&&m.asOf>=old.asOf,'OUT_OF_ORDER');
  if(same){
    check(m.sequence>old.sequence,'OUT_OF_ORDER');
    if(m.revision)check(m.supersedes_id===old.snapshot_id&&m.revision===old.revision+1&&m.asOf===old.asOf,'INVALID_REVISION_CHAIN');
    // A revision keeps every original clock; it can never renew or move a bound.
    if(m.revision&&m.publishedAt!==undefined)check(['issuedAt','providerObservedAt','completedAt','providerExpiresAt','serverLeaseExpiresAt','completedExpiresAt','originalExpiresAt'].every(k=>m[k]===old[k])&&m.publishedAt>=(old.publishedAt??old.issuedAt),'REVISION_RENEWS_LEASE');
    else{
      check(m.asOf>old.asOf,'NEW_CUTOFF_REQUIRED');
      // A later cutoff alone never mints a lease: it needs a new provider receipt or completed candle,
      // and an unchanged observation keeps its deadline.
      check(m.providerObservedAt>old.providerObservedAt||m.completedAt>old.completedAt,'NO_NEW_CAUSAL_EVIDENCE');
      check(m.providerObservedAt!==old.providerObservedAt||m.providerExpiresAt===old.providerExpiresAt,'PROVIDER_RENEWAL');
      check(m.completedAt!==old.completedAt||m.completedExpiresAt===old.completedExpiresAt,'COMPLETED_RENEWAL');
    }
  }else check(m.revision===0&&m.issuedAt>old.issuedAt&&(m.asOf>old.asOf||m.contract_id!==old.contract_id||m.rollover_id!==old.rollover_id),'OUT_OF_ORDER_TRANSITION');
}
function plan(raw,expected,now,old){
  const p=copy(raw);check(keys(p,'meta payload unavailable unsupported_zones states response'),'INVALID_PLAN');
  const m=p.meta,d=p.payload;meta(m);
  check(keys(p.response,'at expiresAt')&&integer(p.response.at)&&integer(p.response.expiresAt)&&m.issuedAt<=p.response.at&&p.response.at<=now&&p.response.at<p.response.expiresAt&&p.response.expiresAt<=Math.min(m.providerExpiresAt,m.serverLeaseExpiresAt),'INVALID_RESPONSE_CLOCK');
  check(expected&&IDENTITY.every(k=>expected[k]===m[k]),'EXACT_IDENTITY_MISMATCH');
  check(keys(d,'version source contract issuedAt expiresAt lines')&&d.version===1&&d.source==='synthetic'&&d.contract===m.contract&&d.issuedAt===m.issuedAt&&integer(d.expiresAt)&&d.expiresAt<=m.originalExpiresAt&&d.expiresAt-d.issuedAt<=300000,'INVALID_PAYLOAD_CLOCK');
  check(Array.isArray(d.lines)&&d.lines.length<=100&&Array.isArray(p.unavailable)&&unique(p.unavailable)&&p.unavailable.every(c=>cats.includes(c))&&Array.isArray(p.unsupported_zones)&&unique(p.unsupported_zones)&&p.unsupported_zones.every(id),'INVALID_CATEGORIES');
  const ids=[];
  for(const l of d.lines){
    check(keys(l,'id category label price color width style')&&id(l.id)&&/^drawing:[a-f0-9]{24}$/.test(l.id)&&cats.includes(l.category)&&!p.unavailable.includes(l.category)&&typeof l.label==='string'&&/^[A-Za-z0-9][A-Za-z0-9 ._:/()+-]{0,59}$/.test(l.label)&&typeof l.price==='number'&&Number.isSafeInteger(l.price*4)&&l.price>0&&l.price<=1000000&&/^#[a-f0-9]{6}$/.test(l.color)&&Number.isInteger(l.width)&&l.width>=1&&l.width<=4&&[0,1,2].includes(l.style),'INVALID_LINE');
    ids.push(l.id);
  }
  check(unique(ids)&&p.states&&typeof p.states==='object'&&!Array.isArray(p.states)&&sameSet(Object.keys(p.states),ids)&&ids.every(x=>['active','final','developing','untouched','approached','mitigated'].includes(p.states[x]))&&p.unsupported_zones.every(x=>!ids.includes(x)),'INVALID_LIFECYCLE');
  const sessionPairs={'prior-day':['pdh','pdl'],london:['london_high','london_low'],overnight:['overnight_high','overnight_low'],premarket:['pmh','pml']};
  for(const [category,[high,low]] of Object.entries(sessionPairs)){
    const rows=d.lines.filter(l=>l.category===category);
    if(p.unavailable.includes(category)){check(rows.length===0,'INVALID_CONTEXT_PAIR');continue;}
    check(rows.length===2,'INVALID_CONTEXT_PAIR');
    const labelOf=l=>l.label.replace(/ developing$/,'');
    const h=rows.find(l=>labelOf(l)===high),lo=rows.find(l=>labelOf(l)===low);
    check(h&&lo&&h.price>=lo.price&&p.states[h.id]===p.states[lo.id]&&['final','developing'].includes(p.states[h.id])&&rows.every(l=>l.label===labelOf(l)+(p.states[l.id]==='developing'?' developing':'')),'INVALID_CONTEXT_PAIR');
  }
  order(m,old?.last??null);
  if(old?.last?.snapshot_id===m.snapshot_id){check(!old.blocked,'INVALIDATED_SNAPSHOT');check(projectionDigest(p)===old.projectionDigest,'CONFLICTING_PROJECTION');d.expiresAt=Math.min(d.expiresAt,old.expiresAt);}
  check(integer(now)&&d.issuedAt<=now&&now<d.expiresAt&&now<p.response.expiresAt,'EXPIRED_PUBLICATION');
  return p;
}
function verifyResult(r,old,desired,mode){
  check(r&&r.status==='SYNCED','UNVERIFIED_RESULT');
  const next=registry(r.registry);
  check(next.baseline===old.baseline&&(['restore','clear'].includes(mode)||next.generation===old.generation)&&sameSet(next.entries.map(e=>e.id),desired),'REGISTRY_RESPONSE_MISMATCH');
  if(next.generation===old.generation)for(const e of next.entries){
    const prior=old.entries.find(x=>x.id===e.id);
    check(prior?prior.entity===e.entity&&prior.token===e.token:!old.entries.some(x=>x.entity===e.entity||x.token===e.token),'REGISTRY_RESPONSE_MISMATCH');
  }
  return next;
}
/* Mock-window view that awaits `before` ahead of every chart mutation. Reads pass through.
 * Wrappers are cached so the adapter's object identity checks keep working. */
function gatedWindow(real,before){
  const cache=new WeakMap(),wrap=(o,make)=>{if(!o||typeof o!=='object')return o;if(!cache.has(o))cache.set(o,make(o));return cache.get(o);};
  const pick=(o,out,names,make)=>{for(const n of names)if(typeof o[n]==='function')out[n]=make(n);return out;};
  const pass=(o,out,names)=>pick(o,out,names,n=>(...x)=>o[n](...x));
  const shape=s=>wrap(s,()=>pick(s,pass(s,{},['getProperties','getPoints']),['setPoints','setProperties'],n=>(...x)=>before(s,()=>s[n](...x))));
  const chart=c=>wrap(c,()=>{
    const out=pass(c,{},['symbol','getAllShapes']);
    pick(c,out,['getShapeById'],()=>id=>shape(c.getShapeById(id)));
    pick(c,out,['createShape'],()=>(...x)=>before(null,()=>c.createShape(...x)));
    return pick(c,out,['removeEntity'],()=>id=>before(c.getShapeById(id),()=>c.removeEntity(id)));
  });
  const api=a=>wrap(a,()=>pick(a,pass(a,{},['chartsCount','activeChartIndex']),['activeChart'],()=>()=>chart(a.activeChart())));
  const inner=w=>wrap(w,()=>({get document(){return w.document;},get tradingViewApi(){return api(w.tradingViewApi);}}));
  const frame=f=>wrap(f,()=>({get id(){return f.id;},get src(){return f.src;},get contentWindow(){return inner(f.contentWindow);}}));
  const view={get location(){return real.location;},crypto:real.crypto,document:{querySelectorAll:s=>Array.from(real.document.querySelectorAll(s),frame)}};
  view.top=real.top===real?view:real.top;
  return view;
}
// Everything that must be unchanged across an awaited currentness recheck.
function observeChart(real,shape){
  const frames=Array.from(real.document.querySelectorAll('iframe')).filter(f=>f.id.startsWith('tradingview_'));
  check(frames.length===1,'CHART_CHANGED_DURING_RECHECK');
  const f=frames[0],w=f.contentWindow,api=w.tradingViewApi,chart=api.activeChart();
  return {refs:[f,w.document,api,chart],text:JSON.stringify([f.id,String(f.src),api.chartsCount(),api.activeChartIndex(),chart.symbol(),
    chart.getAllShapes().map(x=>x.id).sort(),shape?[shape.getProperties(),shape.getPoints()]:null])};
}
function controller({mockWindow,clock,store,locks,expectedIdentity}){
  check(mockWindow&&typeof clock==='function'&&store&&locks&&typeof expectedIdentity==='function','MOCK_DEPENDENCIES_REQUIRED');
  let latest=null,status='NO_CURRENT_PUBLICATION',busy=false, memory=null, inspected=null, epoch=0, clockHigh=-1;
  // latestBound: end of the last authenticated response; memory only. unbinds: disconnects.
  let latestBound=-1,unbinds=0;
  // Ordering watermark per producer instance, so switching instances and back cannot reset it.
  const seen=new Map(),remember=e=>{if(e&&validEvent(e)){const old=seen.get(e.instance_id);if(!old||e.event_seq>old.event_seq||(e.event_seq===old.event_seq&&e.invalidated))seen.set(e.instance_id,{...e});}};
  const identityKey=()=>JSON.stringify(IDENTITY.map(k=>expectedIdentity()?.[k]));
  const identityMatches=m=>IDENTITY.every(k=>expectedIdentity()?.[k]===m[k]);
  const stale=()=>{epoch++;latest=null;status='STALE_OR_UNCERTAIN';};
  // External revocations (disconnect, invalidation, markStale) are counted apart from
  // internal staleness so that one arriving before an attempt's first await still stops it.
  let revocations=0,invalidatedAt=0,invalidatedEvent=null,heldAt=0,journalQueue=Promise.resolve();
  const revoke=()=>{revocations++;stale();};
  // All journal access is serialized so an invalidation can be recorded while a writer
  // holds the chart lock, without either write losing the other.
  const journalTask=fn=>{const out=journalQueue.then(fn);journalQueue=out.catch(()=>{});return out;};
  // Write for an operation begun at revocation count `since`. An invalidation that arrived
  // during it, or one already stored or held that covers this record, is carried forward.
  // The stored event watermark is never moved backwards. `wasBlocked` is what the operation
  // last knew: a block that appeared since (another controller, signed or not) is kept.
  // `writer` is the producer instance of an apply's own publication, if it has one.
  const persist=(j,since,wasBlocked=true,writer)=>journalTask(async()=>{
    const current=await store.read(),stored=current?.event;
    let next=invalidatedAt>since||(current?.blocked&&!wasBlocked)?{...j,blocked:true}:j;
    for(const e of [stored,invalidatedEvent]){
      if(!e||!validEvent(e)||!e.invalidated)continue;
      const own=next.event;
      // A record that already carries this invalidation keeps its own blocked flag.
      if(own?.invalidated&&own.instance_id===e.instance_id&&own.event_seq===e.event_seq)continue;
      // Another instance's watermark is replaced only by an invalidation held since this operation
      // began, and never by one from an instance other than the applying publication's.
      const arrived=e===invalidatedEvent&&heldAt>since&&own?.instance_id!==e.instance_id&&(!writer||writer===e.instance_id);
      if(covers(e,own)||arrived)next={...next,blocked:true,event:e};
    }
    await store.write(next);
    return next;
  });
  const monotonicClock=()=>{const t=clock();check(integer(t)&&t>=clockHigh,'CLOCK_REGRESSION');clockHigh=t;return t;};
  const scopeOf=m=>[m.contract_id,m.rollover_id,m.session_id,m.trading_date].join('|');
  async function locked(fn){
    if(busy)return {status:'STOPPED',error:'ANOTHER_WRITER',current:false};
    busy=true;
    try{return await locks.request('p04-mock-single-writer',{ifAvailable:true},async lock=>{
      check(lock,'ANOTHER_WRITER');return fn();
    });}catch(e){stale();return {status:'STOPPED',error:/^[A-Z_]+$/.test(e?.message)?e.message:'MOCK_OR_STORAGE_FAILURE',current:false};}
    finally{busy=false;}
  }
  const read=()=>journalTask(readNow);
  async function readNow(){
    const j=await store.read();
    if(j===null)return null;
    check((keys(j,'registry pending contract last expiresAt blocked projectionDigest')||keys(j,'registry pending contract last expiresAt blocked projectionDigest finals')||keys(j,'registry pending contract last expiresAt blocked projectionDigest finals event')||keys(j,'registry pending contract last expiresAt blocked projectionDigest event'))&&typeof j.pending==='boolean'&&typeof j.blocked==='boolean'&&quarter(j.contract),'INVALID_JOURNAL');
    registry(j.registry);
    if(j.last!==null){meta(j.last);check(integer(j.expiresAt)&&j.expiresAt<=j.last.originalExpiresAt&&hash(j.projectionDigest),'INVALID_WATERMARK');}
    else check(j.expiresAt===null&&j.projectionDigest===null,'INVALID_WATERMARK');
    // Migrate the recognized legacy journal without retaining any price values.
    // A corrupt legacy map is scrubbed, but its ownership and watermark remain.
    if(j.finals&&keys(j.finals,'scope levels')){
      const old=j.finals, valid=typeof old.scope==='string'&&old.levels&&typeof old.levels==='object'&&!Array.isArray(old.levels)&&Object.entries(old.levels).every(([k,v])=>/^drawing:[a-f0-9]{24}$/.test(k)&&typeof v==='number'&&Number.isSafeInteger(v*4)&&v>0);
      j.finals=valid?{scope:old.scope,ids:Object.keys(old.levels).sort()}:null;
      await store.write(j);
      check(valid,'INVALID_FINALS_RECORD');
    }
    if(j.finals!==undefined&&j.finals!==null)check(keys(j.finals,'scope ids')&&typeof j.finals.scope==='string'&&j.finals.scope.length<=700&&Array.isArray(j.finals.ids)&&j.finals.ids.length<=100&&unique(j.finals.ids)&&j.finals.ids.every(k=>typeof k==='string'&&/^drawing:[a-f0-9]{24}$/.test(k)),'INVALID_FINALS_RECORD');
    if(j.event!==undefined&&j.event!==null)check(validEvent(j.event),'INVALID_EVENT_WATERMARK');
    return j;
  }
  function checkEvent(e,j){if(!e)return;check(validEvent(e),'INVALID_EVENT_WATERMARK');const w=j?.event;if(w&&w.instance_id===e.instance_id){check(e.event_seq>=w.event_seq,'EVENT_SEQ_REGRESSION');check(e.event_seq!==w.event_seq||e.invalidated||(!w.invalidated&&e.snapshot_id===w.snapshot_id),'INVALIDATED_EVENT');}}
  async function invoke(j,mode,contract,payload,categories,finalProof=[],guard,win=mockWindow){
    const wire=JSON.stringify({mode,expectedContract:contract,practiceConfirmed:true,registry:j?.registry??null,pending:j?.pending??false,payload,categories,finalProof});
    return runP04Mock(wire,win,monotonicClock,guard);
  }
  async function clear(j,why,since,assert){
    const identity=identityKey();
    const guard=()=>{assert?.();return revocations===since&&identityKey()===identity;};
    check(guard(),'AUTHORITY_CHANGED');
    latest=null;status='STALE_OR_UNCERTAIN';
    if(!j)return {status:why,current:false,owned:0};
    check(!j.pending,'UNCERTAIN_TRANSACTION_RELOAD_REQUIRED');
    const blocked={...j,blocked:true};
    await persist({...blocked,pending:true},since);
    const r=await invoke(j,'clear',j.contract,null,[],[],guard);
    if(r.status!=='SYNCED'){
      if(r.status==='STOPPED'&&r.attempted===false)await persist(blocked,since);
      else if(invalidatedAt>since)await persist({...blocked,pending:true},since);
      return {status:'STOPPED',error:r.error,current:false};
    }
    const next=verifyResult(r,j.registry,[],'clear');
    await persist({...blocked,registry:next,pending:false},since);
    status=why;return {status:why,current:false,counts:r.counts};
  }
  async function apply(raw,categories,mode,since,event=null,requireInspect=false,recheck){
    const j=await read();
    check(j,'PREFLIGHT_REQUIRED');
    let p,finalsRec,levels,finalProof=[];
    try{
      check(Array.isArray(categories)&&unique(categories)&&categories.every(c=>cats.includes(c)),'INVALID_CATEGORIES');
      p=plan(raw,expectedIdentity(),monotonicClock(),j);
      checkEvent(event,j);
      checkEvent(event,{event:invalidatedEvent});
      if(event)checkEvent(event,{event:seen.get(event.instance_id)});
      check(recheck===undefined||typeof recheck==='function','INVALID_RECHECK');
      const scope=scopeOf(p.meta),sameScope=j.last!==null&&scopeOf(j.last)===scope;
      if(sameScope)check(j.finals&&j.finals.scope===scope,'FINALS_RECORD_MISSING');
      const frozenIds=sameScope?j.finals.ids:[];
      const known=sameScope&&memory&&memory.scope===scope&&memory.digest===j.projectionDigest&&memory.snapshot===j.last.snapshot_id&&sameSet(Object.keys(memory.levels),frozenIds);
      if(known)levels={...memory.levels};
      else{
        levels={};
        if(sameScope&&frozenIds.length){
          // Only the already approved WHOLE projection fingerprint is persisted.
          // No individual price hash, encrypted price or reversible value is stored.
          // If the old projection cannot be reproduced, no restart authorization.
          check(projectionDigest(p)===j.projectionDigest,'FINAL_CONSISTENCY_UNPROVEN');
          check(sameSet(frozenIds,p.payload.lines.filter(l=>p.states[l.id]==='final').map(l=>l.id)),'FINAL_CONSISTENCY_UNPROVEN');
          for(const id of frozenIds){
            const l=p.payload.lines.find(x=>x.id===id);
            check(l&&p.states[id]==='final','FINAL_CONSISTENCY_UNPROVEN');
            if(j.registry.entries.some(e=>e.id===id))finalProof.push({id,price:l.price});
            else check(j.pending&&j.registry.entries.length===0&&mode==='restore','FINAL_CONSISTENCY_UNPROVEN');
            levels[id]=l.price;
          }
        }else if(sameScope){check(projectionDigest(p)===j.projectionDigest,'FINAL_CONSISTENCY_UNPROVEN');check(!p.payload.lines.some(l=>p.states[l.id]==='final'),'FINALS_RECORD_MISSING');}
      }
      for(const l of p.payload.lines)if(Object.hasOwn(levels,l.id))check(p.states[l.id]==='final'&&l.price===levels[l.id],'COMPLETED_LEVEL_CHANGED');
      for(const l of p.payload.lines)if(p.states[l.id]==='final')levels[l.id]=l.price;
      finalsRec={scope,ids:Object.keys(levels).sort()};
      check(finalsRec.ids.length<=100,'INVALID_FINALS_RECORD');
      if(requireInspect)check(inspected===identityKey(),'PREFLIGHT_REQUIRED');
    }catch(e){stale();return {status:'STOPPED',rejection:e.message,current:false};}
    stale();const attemptEpoch=epoch,attemptIdentity=identityKey();
    const held0=()=>revocations===since&&epoch===attemptEpoch&&identityKey()===attemptIdentity;
    // One response authorizes mutations only until it expires, unless each one is rechecked.
    let bound=Math.min(p.payload.expiresAt,p.response.expiresAt),mutated=false,gateError=null;
    const guard=()=>held0()&&(!!recheck||p.response.expiresAt>=p.payload.expiresAt||clock()<p.response.expiresAt);
    const permit=async()=>{
      const granted=await recheck();
      check(granted&&integer(granted.expiresAt),'CURRENTNESS_CHECK_REQUIRED');
      bound=Math.min(p.payload.expiresAt,granted.expiresAt);
      check(monotonicClock()<bound,'EXPIRED_PUBLICATION');
      check(held0(),'AUTHORITY_CHANGED');
      granted.assert?.();
      return granted;
    };
    const reason=e=>/^[A-Z][A-Z0-9_]{1,79}$/.test(e?.message||'')?e.message:'PERMIT_FAILURE';
    const before=async(shape,call)=>{
      try{
        const was=observeChart(mockWindow,shape);
        const granted=await permit();
        // Revalidate after the async permit continuation, at the actual mutation boundary.
        const is=observeChart(mockWindow,shape);
        check(was.text===is.text&&was.refs.every((x,i)=>x===is.refs[i]),'CHART_CHANGED_DURING_RECHECK');
        check(monotonicClock()<bound,'EXPIRED_PUBLICATION');
        check(held0(),'AUTHORITY_CHANGED');
        granted.assert?.();
      }catch(e){gateError=reason(e);throw e;}
      mutated=true;
      return call();
    };
    const revoked=()=>({status:'STOPPED',error:'AUTHORITY_CHANGED',current:false});
    if(!guard())return revoked();
    const candidate={...j,last:p.meta,expiresAt:p.payload.expiresAt,pending:true,blocked:false,projectionDigest:projectionDigest(p),finals:finalsRec,event:event??j.event??null};
    // Persist watermark before invoking, but retain old chart contract until a verified result.
    const writer=event?.instance_id;
    const held=await persist(candidate,since,j.blocked,writer);
    const win=recheck?gatedWindow(mockWindow,before):mockWindow;
    // Nothing has touched the chart yet: put the prior record back and stop.
    if(!guard()||held.blocked){await persist(j,since,held.blocked&&j.blocked,writer);return revoked();}
    // A writer that stops after an invalidation records it again on the way out, so
    // one failed invalidation write does not leave the older watermark in storage.
    const latch=async()=>{if(invalidatedAt>since)await persist(candidate,since,false,writer);};
    const r=await invoke(j,mode,p.meta.contract,p.payload,categories,finalProof,guard,win);
    if(r.status!=='SYNCED'){
      // A refused permit before the first chart call leaves the chart, so the record, untouched.
      if(r.status==='STOPPED'&&(gateError?!mutated:r.attempted===false))await persist(j,since,false,writer);
      else await latch();
      return {status:'STOPPED',error:gateError??r.error,current:false};
    }
    const desired=p.payload.lines.filter(x=>categories.includes(x.category)).map(x=>x.id);
    const next=verifyResult(r,j.registry,desired,mode);
    const written=await persist({...candidate,contract:p.meta.contract,registry:next,pending:false},since,false,writer);
    memory={scope:finalsRec.scope,levels,digest:candidate.projectionDigest,snapshot:p.meta.snapshot_id};
    remember(event);
    // Also covers an unchanged publication, which has no chart call to recheck.
    if(recheck&&!written.blocked&&held0()){
      try{await permit();}catch(e){stale();return {status:'STALE_RETAINED',error:reason(e),current:false};}
    }
    if(written.blocked||!guard()||monotonicClock()>=bound){stale();return {status:'STALE_RETAINED',current:false};}
    latest=p;latestBound=bound;status='MOCK_CURRENT';
    return {status:'SYNCED',current:true,counts:r.counts,unavailable:p.unavailable,unsupported_zones:p.unsupported_zones};
  }
  return Object.freeze({
    inspect:()=>{const since=revocations,asked=unbinds;return locked(async()=>{
      // Bind only the identity that was current when this Inspect was requested.
      inspected=null;
      const identity=identityKey(),contract=expectedIdentity()?.contract;
      const unchanged=()=>check(identityKey()===identity,'EXACT_IDENTITY_MISMATCH');
      const j=await read();
      unchanged();
      check(quarter(contract),'INVALID_EXPECTED_CONTRACT');
      const r=await invoke(j,'inspect',contract,null,[]);
      unchanged();
      if(!j&&r.status==='READY'){
        const next=registry(r.registry);check(next.entries.length===0,'INVALID_INITIAL_REGISTRY');
        await persist({registry:next,pending:false,contract,last:null,expiresAt:null,blocked:false,projectionDigest:null,finals:null,event:null},since);
      }
      unchanged();
      check(unbinds===asked,'PREFLIGHT_REQUIRED');
      if(['READY','RESTORE_REQUIRED'].includes(r.status))inspected=identity;
      if(r.status!=='READY')stale();
      return {status:r.status,error:r.error,current:false};
    });},
    // These are privileged synthetic commands; the consumer supplies an explicit
    // owner gesture and a fresh signed request. No cached or background refresh.
    apply:(raw,categories=cats,opts={})=>{const since=revocations;return opts.ownerInitiated===true?locked(()=>apply(raw,categories,'apply',since,opts.event,opts.requireInspect,opts.recheck)):Promise.resolve({status:'STOPPED',error:'OWNER_ACTION_REQUIRED',current:false});},
    restore:(raw,categories=cats,opts={})=>{const since=revocations;return opts.ownerInitiated===true?locked(()=>apply(raw,categories,'restore',since,opts.event,opts.requireInspect,opts.recheck)):Promise.resolve({status:'STOPPED',error:'OWNER_ACTION_REQUIRED',current:false});},
    refresh:()=>{stale();return Promise.resolve({status:'STOPPED',error:'FRESH_OWNER_SYNC_REQUIRED',current:false});},
    markStale:()=>{revoke();},
    // Disconnect ends the chart binding: the next consumer needs its own explicit Inspect.
    unbind:()=>{unbinds++;inspected=null;},
    // Lets a consumer see a revocation that arrives before it calls apply or restore.
    revocations:()=>revocations,
    clear:({ownerInitiated=false,assert}={})=>{const since=revocations;return ownerInitiated===true?locked(async()=>clear(await read(),'CLEARED',since,assert)):Promise.resolve({status:'STOPPED',error:'OWNER_ACTION_REQUIRED',current:false});},
    // Invalidation never touches the chart, so it does not wait for (or lose to) the
    // single chart writer. It is recorded through the serialized journal queue.
    invalidate:(event=null)=>{
      revoke();invalidatedAt=revocations;
      if(event?.invalidated)remember(event);
      if(event&&validEvent(event)&&event.invalidated&&(covers(event,invalidatedEvent)||event.instance_id!==invalidatedEvent.instance_id)){invalidatedEvent={...event};heldAt=revocations;}
      return journalTask(async()=>{
        const j=await readNow();checkEvent(event,j);
        if(j)await store.write({...j,blocked:true,event:event??j.event??null,finals:j.finals??null});
        return {status:'INVALIDATED_RETAINED',current:false};
      }).catch(e=>{stale();return {status:'STOPPED',error:/^[A-Z_]+$/.test(e?.message)?e.message:'MOCK_OR_STORAGE_FAILURE',current:false};});
    },
    expire:()=>{const since=revocations;return locked(async()=>{
      if(latest&&monotonicClock()<Math.min(latest.payload.expiresAt,latestBound)&&identityMatches(latest.meta))return {status:'MOCK_CURRENT',current:true};
      stale();const j=await read();if(j)await persist({...j,blocked:true,finals:j.finals??null},since);
      return {status:'EXPIRED_RETAINED',current:false};
    });},
    // Every observed time, expired or not, becomes the floor against later rollback.
    view:()=>{const t=clock();const current=status==='MOCK_CURRENT'&&!!latest&&integer(t)&&t>=clockHigh&&t<Math.min(latest.payload.expiresAt,latestBound)&&identityMatches(latest.meta);if(integer(t)&&t>clockHigh)clockHigh=t;if(!current&&status==='MOCK_CURRENT')stale();return {status,current};}
  });
}
module.exports={controller,plan,cats};
