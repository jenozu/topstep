'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {rig}=require('./lib/rig');
const {bindings,assess}=require('./bindings');
for(const id of ['P02','P03','P04','P07','A03','A10','A11','A14','T02','T07','T08','T10','T12','F01','F02','F05','F06','F11','F12','F13','F16']){
 test('bounded '+id,async()=>{const r=await rig();try{
 const t=await bindings[id](r);const errors=assess(id,t);
 console.log('B07_BOUNDED '+JSON.stringify({id,result:t.result,operations:t.raw.map(x=>x.kind),pending:t.journal?.pending,protectedEqual:JSON.stringify(t.before)===JSON.stringify(t.after),networkAttempts:t.networkAttempts,producerNetwork:t.producerStats.net,errors}));
 a.deepEqual(errors,[]);
 }finally{r.close();}});
}
