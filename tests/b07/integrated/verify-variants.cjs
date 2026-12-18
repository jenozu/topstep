'use strict';
/* Independent B07 oracle extension: exact variant accounting plus RAW/normalized consistency.
 * Do not infer authority, permit, ownership or outcomes from the expected scenario.
 * Passing a shape check is NOT integrated acceptance; source and signed evidence still require review. */
const fixture=require('../oracle/scenarios.json'),plan=require('./variant-plan.json');
const {verify}=require('../oracle/verify-trace.cjs');
const {GATED}=require('./gated-candidate.cjs');
const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const expected=plan.cases.flatMap(c=>c.variants.map(v=>({caseId:c.id,variantId:v.id})));
function inventory(){
 const errors=[];
 if(plan.cases.length!==fixture.cases.length||fixture.cases.length!==54)errors.push('54 oracle cases required');
 if(new Set(plan.cases.map(c=>c.id)).size!==54)errors.push('duplicate case ID');
 for(const c of fixture.cases){const p=plan.cases.find(x=>x.id===c.id);if(!p||p.sourceSteps!==c.steps||!Array.isArray(p.variants)||!p.variants.length)errors.push('missing/drifted case '+c.id);
 else for(const v of p.variants)if(!v.id.startsWith(c.id+'.')||!v.description)errors.push('bad variant '+v.id);}
 if(new Set(expected.map(x=>x.variantId)).size!==expected.length)errors.push('duplicate variant ID');
 const deferred=require('../bindings-extra').deferred;
 if(!eq([...deferred].sort(),[...GATED].sort())||GATED.length!==12)errors.push('adapter gate mismatch');
 if(expected.length<54)errors.push('variants missing');
 return {cases:fixture.cases.length,variants:expected.length,bounded:fixture.cases.length-GATED.length,gated:GATED.length,errors};
}
function evaluate(report){
 const summary=inventory(),errors=[...summary.errors],out=[];
 if(!report||!sha(report.consumerSha)||!sha(report.producerSha)||!sha(report.qaSha)||report.combinedFrozen!==true)
  errors.push('missing immutable frozen-pair checkout provenance');
 if(!Array.isArray(report?.observations)){errors.push('missing actual observations');return {summary,errors,reviewed:0,conforms:0,out};}
 const keys=new Set(expected.map(x=>x.variantId));const seen=new Set();
 for(const entry of report.observations){
  const prefix=entry?.variantId||'?';
  if(!keys.has(prefix)||seen.has(prefix)){errors.push('unknown or duplicate variant '+prefix);continue;}
  seen.add(prefix);
  const c=fixture.cases.find(x=>x.id===entry.caseId),p=plan.cases.find(x=>x.id===entry.caseId);
  const local=[];
  if(!c||!p?.variants.some(v=>v.id===prefix))local.push('case/variant mismatch');
  const raw=entry.raw,obs=entry.observation;
  if(!raw||!obs||!Array.isArray(raw.chartCalls)||!Array.isArray(raw.authenticatedPermitChecks)||
    !Array.isArray(raw.journalEvents)||!Array.isArray(raw.protectedBefore)||!Array.isArray(raw.protectedAfter))
    local.push('missing raw instrumented chart/permit/journal/protected evidence');
  else {
   if(!eq(raw.protectedBefore,obs.protectedBefore)||!eq(raw.protectedAfter,obs.protectedAfter))local.push('protected snapshot not derived from raw');
   if(obs.externalNetworkRequests!==raw.externalNetworkRequests||obs.forbiddenCalls!==raw.forbiddenCalls||
      obs.sensitivePersistenceWrites!==raw.sensitivePersistenceWrites) local.push('boundary counters not derived from raw');
   if(!Array.isArray(obs.operations)||obs.operations.length!==raw.chartCalls.length)local.push('operation count disagrees with actual chart calls');
   else for(let i=0;i<obs.operations.length;i++){
    const x=obs.operations[i],y=raw.chartCalls[i];
    if(!y||x.kind!==y.canonicalKind||x.id!==y.canonicalAlias||x.targetProtected!==y.targetProtected||
      x.pendingBefore!==y.pendingBefore||x.scopeVerified!==y.scopeVerified||
      x.ownershipVerified!==y.ownershipVerified||x.explicitGesture!==y.explicitGesture||
      x.permitVerified!==y.permitVerified||x.at!==y.at||x.deadline!==y.deadline||
      x.authority!==y.authority)local.push('raw mutation proof mismatch '+i);
    // A boolean permit flag is insufficient; require signed independent recheck evidence for each current mutation.
    if(y?.authority==='current'&&!raw.authenticatedPermitChecks.some(p=>
      p.mutationIndex===i&&p.signatureValidated===true&&typeof p.signedEnvelopeDigest==='string'&&
      /^[0-9a-f]{64}$/.test(p.signedEnvelopeDigest)&&p.originalDeadline===y.deadline))
      local.push('missing independently validated signed permit proof '+i);
   }
   if(obs.pending!==raw.pendingAfter||obs.unattendedMutations!==raw.unattendedMutations)
    local.push('pending/gesture evidence not derived from raw');
   if(obs.exactResultVerified!==raw.exactResultVerified||obs.originalExpiryPreserved!==raw.originalExpiryPreserved)
    local.push('result/expiry assertions not derived from raw');
   if(!Number.isInteger(raw.externalNetworkRequests)||!Number.isInteger(raw.forbiddenCalls)||!Number.isInteger(raw.sensitivePersistenceWrites))
    local.push('missing raw counter');
  }
  if(c&&obs)local.push(...verify(fixture,c,obs));
  out.push({caseId:entry.caseId,variantId:prefix,classification:local.length?'FAIL_OR_INCOMPLETE':'TRACE_SHAPE_CONFORMS_INDEPENDENT_REVIEW_REQUIRED',errors:local});
 }
 for(const v of expected)if(!seen.has(v.variantId))errors.push('missing actual variant '+v.variantId);
 if(report.observations.length!==expected.length)errors.push('wrong observation count');
 return {summary,errors,reviewed:out.length,conforms:out.filter(x=>!x.errors.length).length,out};
}
module.exports={inventory,evaluate};
