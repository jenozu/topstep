'use strict';
/* B07 publication builder. Same canonical-ID derivation as the accepted P04 fixture, with per-level control. */
const {digest,T,clone}=require('../../fixtures/p04-fixtures');
const PAIRS=[['prior-day','pdh','pdl'],['london','london_high','london_low'],['overnight','overnight_high','overnight_low'],['premarket','pmh','pml']];
const STRUCT=['support','resistance','liquidity'];
const ALIASES=['pdh','pdl','london_high','london_low','overnight_high','overnight_low','pmh','pml','support','resistance','liquidity'];
const catOf=a=>PAIRS.find(([,h,l])=>a===h||a===l)?.[0]??a;
const BASE_PRICE={pdh:20005,pdl:20000,london_high:20015,london_low:20010,overnight_high:20025,overnight_low:20020,pmh:20035,pml:20030,support:19990,resistance:20100,liquidity:20200};

/* opts: time, sequence, revision (parent snapshot id when >0), structural, zones, missing (categories), prices {alias:price},
 * finalCats (categories whose pair is final; default prior-day, london, overnight), clocks (meta overrides), snapshot name. */
function build({time=T,sequence=1,session='session:1',contract='MNQH27',roll='roll:1',date='2027-01-15',revision=0,parent=null,
  structural=false,zones=[],missing=[],prices={},finalCats=['prior-day','london','overnight'],clocks={},snapshot}={}){
  const contract_id='SYNTH:MNQ:'+contract;
  const meta={snapshot_id:snapshot??'snapshot:'+session+':'+sequence+(revision?':r'+revision:''),session_id:session,contract_id,contract,symbol:'MNQ',
    namespace:'synthetic',data_source:'synthetic',metadata_verified:false,rollover_id:roll,trading_date:date,asOf:time,analysisAt:time,sequence,revision,
    supersedes_id:revision?parent:null,issuedAt:time,providerObservedAt:time,completedAt:time,providerExpiresAt:time+10000,serverLeaseExpiresAt:time+20000,completedExpiresAt:time+90000,originalExpiresAt:time+10000};
  Object.assign(meta,clocks);
  meta.originalExpiresAt=Math.min(meta.providerExpiresAt,meta.serverLeaseExpiresAt,meta.completedExpiresAt);
  const lines=[],states={},idOf={},unavailable=[];
  const add=(cat,alias,state,levelId)=>{
    const id='drawing:'+digest([['MNQ',contract_id,roll,'synthetic'],session,levelId,'horizontal_line']).slice(0,24);
    idOf[alias]=id;
    lines.push({id,category:cat,label:alias+(state==='developing'?' developing':''),price:prices[alias]??BASE_PRICE[alias],color:'#00aaff',width:2,style:state==='developing'?2:0});
    states[id]=state;
  };
  for(const [cat,hi,lo] of PAIRS){
    if(missing.includes(cat)){unavailable.push(cat);continue;}
    const state=finalCats.includes(cat)?'final':'developing';
    add(cat,hi,state,'session:'+hi);add(cat,lo,state,'session:'+lo);
  }
  if(structural)for(const c of STRUCT)add(c,c,'active','struct:'+c);else unavailable.push(...STRUCT);
  meta.digest=digest([meta,lines,states]);
  return {meta,payload:{version:1,source:'synthetic',contract,issuedAt:meta.issuedAt,expiresAt:meta.originalExpiresAt,lines},
    unavailable,unsupported_zones:[...zones],states,response:{at:time,expiresAt:meta.originalExpiresAt},idOf};
}
const IDENTITY=['symbol','namespace','data_source','metadata_verified','contract','contract_id','rollover_id','session_id','trading_date'];
const identityOf=m=>Object.fromEntries(IDENTITY.map(k=>[k,m[k]]));

/* JS publication -> the producer's canonical-context projection. */
function toProjection(pub,{status}={}){
  const m=pub.meta;
  const META='symbol namespace data_source metadata_verified contract contract_id rollover_id session_id trading_date snapshot_id asOf analysisAt sequence revision supersedes_id providerObservedAt completedAt providerExpiresAt completedExpiresAt'.split(' ');
  const meta=Object.fromEntries(META.map(k=>[k,m[k]]));
  const readiness={};
  for(const [cat] of PAIRS){
    if(pub.unavailable.includes(cat))readiness[cat]={status:'unavailable',expected:0,observed:0,missing:0};
    else{const l=pub.payload.lines.find(x=>x.category===cat);readiness[cat]={status:pub.states[l.id],expected:390,observed:390,missing:0};}
  }
  const hasStruct=pub.payload.lines.some(l=>STRUCT.includes(l.category));
  return {kind:'canonical_context',status:status??(hasStruct||m.revision>0?'ready':'context_ready_analysis_pending'),meta,
    lines:clone(pub.payload.lines),states:clone(pub.states),unavailable:[...pub.unavailable],unsupported_zones:[...pub.unsupported_zones],readiness};
}
module.exports={build,toProjection,identityOf,ALIASES,PAIRS,STRUCT,catOf,BASE_PRICE,T,clone,IDENTITY};
