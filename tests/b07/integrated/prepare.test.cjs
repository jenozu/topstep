'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const spec=require('../oracle/scenarios.json');
const plan=require('./variant-plan.json');
const {GATED,REQUIREMENTS,bind}=require('./gated-candidate.cjs');
const {inventory,evaluate}=require('./verify-variants.cjs');
test('all independent oracle cases have source-anchored explicit variants',()=>{
 const x=inventory();a.deepEqual(x.errors,[]);a.equal(x.cases,54);a.equal(x.bounded,42);a.equal(x.gated,12);
 a.equal(x.variants,130);a.deepEqual(plan.cases.map(c=>c.id),spec.cases.map(c=>c.id));
});
test('all 12 adapter gates are explicitly assigned to existing owner seams',()=>{
 a.equal(GATED.length,12);
 for(const id of GATED){a.ok(REQUIREMENTS[id]);a.ok(plan.cases.find(c=>c.id===id)?.variants.length);}
});
test('missing or non-synthetic owner adapter fails closed before any chart call',async()=>{
 const gate=bind(null);await a.rejects(()=>gate.P05({},'P05.hide_london_only'),/B07_FROZEN_CANDIDATE_ADAPTER_REQUIRED/);
 await a.rejects(()=>gate.A06({},'A06.duplicate_json_keys'),/B07_FROZEN_CANDIDATE_ADAPTER_REQUIRED/);
 const malformed=bind({syntheticOnly:false,prepareVariant:()=>{},executeVariant:()=>{}});
 await a.rejects(()=>malformed.F10({},'F10.concurrent_sync_loser'),/B07_FROZEN_CANDIDATE_ADAPTER_REQUIRED/);
});
test('unknown or invented variant is refused even if an adapter is present',async()=>{
 const gate=bind({syntheticOnly:true,prepareVariant:()=>{},executeVariant:()=>{}});
 await a.rejects(()=>gate.T14({},'T14.made_up'),/B07_UNKNOWN_SCENARIO_VARIANT/);
});
test('a constructed expected-value object never becomes observed acceptance',()=>{
 const x=evaluate({consumerSha:'a'.repeat(40),producerSha:'b'.repeat(40),qaSha:'c'.repeat(40),combinedFrozen:true,
  observations:[{caseId:'P01',variantId:'P01.warmup_current_sidecar_unsupported_zone',observation:spec.cases[0].expect}]});
 a.ok(x.errors.some(s=>s.startsWith('missing actual variant')));
 a.ok(x.out[0].errors.some(s=>s.includes('missing raw instrumented')));
 a.equal(x.conforms,0);
});
test('absence of frozen paired provenance and actual variants is never accepted',()=>{
 const x=evaluate({combinedFrozen:false,observations:[]});
 a.ok(x.errors.some(s=>s.includes('provenance')));a.equal(x.reviewed,0);
});
