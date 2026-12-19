'use strict';
const test=require('node:test');
const a=require('node:assert/strict');
const {runB06Gated}=require('./owner-gated-adapter.cjs');
const plan=require('./variant-plan.json');

test('owner-gated adapter executes all gated bindings without boundary violations',async()=>{
  const gated=new Set(['P05','P08','A01','A02','A06','A13','A15','T09','T14','F04','F09','F10']);
  const cases=plan.cases.filter(c=>gated.has(c.id));
  let count=0;
  for(const c of cases)for(const v of c.variants){
    const out=await runB06Gated(c.id,v.id);
    a.equal(out.classification,'RAW_OBSERVED_NOT_ACCEPTED',`${c.id}:${v.id}`);
    a.deepEqual(out.issues,[],`${c.id}:${v.id}`);
    count++;
  }
  a.equal(count,plan.cases.filter(c=>gated.has(c.id)).reduce((n,c)=>n+c.variants.length,0));
});
