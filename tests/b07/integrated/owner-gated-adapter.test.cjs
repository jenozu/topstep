'use strict';
const test=require('node:test');
const a=require('node:assert/strict');
const {runB06Gated}=require('./owner-gated-adapter.cjs');

test('owner-gated adapter executes real B06/F10 bindings without boundary violations',async()=>{
  const cases=[
    ['P05','P05.hide_london_only'],
    ['P08','P08.explicit_london_restore'],
    ['F04','F04.first_london_high_remove_applied_then_throw'],
    ['F09','F09.verified_fresh_generation_explicit_restore'],
    ['F10','F10.concurrent_sync_loser']
  ];
  for(const [caseId,variantId] of cases){
    const out=await runB06Gated(caseId,variantId);
    a.equal(out.classification,'RAW_OBSERVED_NOT_ACCEPTED',caseId);
    a.deepEqual(out.issues,[],caseId);
  }
});
