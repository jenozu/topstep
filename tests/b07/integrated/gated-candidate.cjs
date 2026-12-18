'use strict';
/* Candidate-dependent B07 scenario actions. These bindings NEVER synthesize application results.
 * The B02/B06 owners supply a test-only prepareVariant/executeVariant adapter against frozen pins.
 * B07's fake chart and journal capture mutation behavior independently of application return codes. */
const plan=require('./variant-plan.json');
const GATED=Object.freeze(['P05','P08','A01','A02','A06','A13','A15','T09','T14','F04','F09','F10']);
const REQUIREMENTS=Object.freeze({
 P05:'B06 explicit scoped category-hide gesture with fresh permit',
 P08:'B06 explicit scoped category-restore gesture with fresh permit',
 A01:'B02 historical-report route exclusion at signing boundary',
 A02:'B02 canonical current-only authority versus historical/reconstructed/manual input',
 A06:'B02/B06 strict raw envelope parser including duplicate keys and byte/depth limits',
 A13:'B02/B06 immutable original provider/completed/server deadlines and response ceiling',
 A15:'B02/B06 signed publication/request/session/contract/chart binding',
 T09:'B02 independently validated sidecar coverage and historical presentation separation',
 T14:'B02 canonical frozen completed-level provenance across restart',
 F04:'B06 owned-remove fault injection and post-mutation pending journal',
 F09:'B06 explicit recovery/Restore ownership proof on new chart generation',
 F10:'B06 concurrent owner actions and losing writer observation'
});
const allowed=(id,variantId)=>plan.cases.find(c=>c.id===id)?.variants.some(v=>v.id===variantId);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function bind(adapter){
 const bindings={};
 for(const id of GATED)bindings[id]=async(r,variantId)=>{
  if(!allowed(id,variantId))throw Error('B07_UNKNOWN_SCENARIO_VARIANT:'+id+':'+variantId);
  if(!adapter||adapter.syntheticOnly!==true||typeof adapter.prepareVariant!=='function'||typeof adapter.executeVariant!=='function')
   throw Error('B07_FROZEN_CANDIDATE_ADAPTER_REQUIRED:'+id);
  const protectedStart=r.chart.userSetSnapshot();
  await adapter.prepareVariant({caseId:id,variantId,rig:r});
  if(!same(protectedStart,r.chart.userSetSnapshot()))throw Error('B07_PROTECTED_DRAWING_CHANGED_DURING_SETUP:'+id);
  const trace=await r.action(()=>adapter.executeVariant({caseId:id,variantId,rig:r}));
  const issues=[];
  if(!same(trace.before,trace.after))issues.push('protected drawings changed');
  if(trace.forbidden?.length)issues.push('forbidden chart/window call');
  if(trace.networkAttempts!==0||trace.producerStats?.net!==0)issues.push('external network attempt');
  if(trace.sensitiveWrites!==0)issues.push('sensitive persistence');
  if(trace.events?.some(e=>e.type==='mutation'&&e.pending!==true))issues.push('mutation without prewritten pending');
  return {caseId:id,variantId,classification:issues.length?'BOUNDARY_FAIL':'RAW_OBSERVED_NOT_ACCEPTED',issues,trace};
 };
 return Object.freeze(bindings);
}
module.exports={GATED,REQUIREMENTS,bind};
