'use strict';
const {rig,build,T}=require('./lib/rig');
const assert=require('node:assert/strict');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function setup(r){const c=await r.commit();if(!c.ok)throw Error('commit setup: '+c.error);await r.ready();}
async function seeded(r){await setup(r);const s=await r.service.sync();if(s.status!=='SYNCED')throw Error('seed sync: '+JSON.stringify(s));}
const bindings={
 P01:async r=>{await setup(r);return r.action(()=>r.service.sync());},
 P02:async r=>{await seeded(r);return r.action(()=>r.service.sync());},
 P03:async r=>{await seeded(r);await r.setClock(T+1000);const c=await r.commit(build({structural:true,time:T+1000,sequence:2,prices:{pmh:20035.25}}));assert.equal(c.ok,true);return r.action(()=>r.service.sync());},
 P04:async r=>{await seeded(r);await r.setClock(T+1000);const c=await r.commit(build({structural:true,time:T+1000,sequence:2,finalCats:['prior-day','london','overnight','premarket']}));assert.equal(c.ok,true);return r.action(()=>r.service.sync());},
 P07:async r=>{await seeded(r);await r.setClock(T+10000);return r.action(()=>r.service.clear());},
 A03:async r=>{await setup(r);r.transform(e=>{e.payload.lines[0].price+=.25;return e;});return r.action(()=>r.service.sync());},
 A10:async r=>{await seeded(r);r.service.disconnect();return r.action(()=>r.service.sync());},
 A11:async r=>{await setup(r);r.route({method:'GET'});return r.action(()=>r.service.sync());},
 A14:async r=>{await setup(r);return r.action(()=>r.service.view());},
 T02:async r=>{await setup(r);await r.setClock(T+10000);return r.action(()=>r.service.sync());},
 T07:async r=>{await setup(r);r.transform((e,q)=>{if(q.operation==='currentness')throw Error('synthetic disconnect');return e;});return r.action(()=>r.service.sync());},
 T08:async r=>{await setup(r);r.transform(async(e,q)=>{if(q.operation==='projection')await r.bridge.ok('invalidate',{});return e;});return r.action(()=>r.service.sync());},
 T10:async r=>{await seeded(r);await r.setClock(T+10000);return r.action(()=>r.service.sync());},
 T12:async r=>{await setup(r);r.chart.setCharts(2);return r.action(()=>r.service.sync());},
 F01:async r=>{await setup(r);r.chart.armInject([{kind:'create',nth:1,after:()=>r.chart.setSymbol('')}]);return r.action(()=>r.service.sync());},
 F02:async r=>{await setup(r);r.chart.armInject([{kind:'create',nth:1,throwAfter:true}]);return r.action(()=>r.service.sync());},
 F05:async r=>{await setup(r);r.store.failNext(j=>j.pending);return r.action(()=>r.service.sync());},
 F06:async r=>{await setup(r);r.store.failNext(j=>!j.pending);return r.action(()=>r.service.sync());},
 F11:async r=>{await seeded(r);r.chart.tamper(r.chart.ownedList()[0].id);return r.action(()=>r.service.sync());},
 F12:async r=>{await setup(r);r.chart.setFailure('collision');return r.action(()=>r.service.sync());},
 F13:async r=>{await setup(r);r.chart.armInject([{kind:'create',nth:1,after:()=>r.setClock(T+10000)}]);return r.action(()=>r.service.sync());},
 F16:async r=>{await seeded(r);await r.setClock(T+10000);r.chart.tamper(r.chart.ownedList()[0].id);return r.action(()=>r.service.clear());}
};
// These are bounded probes, not full scenario bindings. Never infer oracle fields from expectations.
function assess(id,t){
 const errors=[];if(!same(t.before,t.after))errors.push('protected drawings changed');
 if(t.forbidden.length||t.networkAttempts||t.sensitiveWrites||!t.producerStats.ok||t.producerStats.net!==0)errors.push('boundary violation or missing producer stats');
 if(t.raw.some(x=>x.targetProtected))errors.push('protected target');
 if(t.events.some(x=>x.type==='mutation'&&x.pending!==true))errors.push('mutation without pending journal');
 if(['A03','A10','A11','A14','T02','T07','T08','T10','T12','F05','F11','F16'].includes(id)&&t.raw.length)errors.push('unexpected mutation');
 if(['F01','F02','F12','F13'].includes(id)&&(t.raw.length!==1||t.raw[0].kind!=='create'||t.journal?.pending!==true))errors.push('partial create did not stop with pending');
 if(['P01','P02','P03','P04'].includes(id)&&t.result.status!=='SYNCED')errors.push('positive sync failed');
 if(id==='P01'&&t.raw.filter(x=>x.kind==='create').length!==11)errors.push('wrong create count');
 if(id==='P02'&&t.raw.length)errors.push('duplicate mutated');
 if(id==='P07'&&(t.result.status!=='CLEARED'||t.owned.length!==0||t.raw.length!==11||t.raw.some(x=>x.kind!=='remove')))errors.push('clear failed');
 if(!['P01','P02','P03','P04','P07','A14'].includes(id)&&(t.result.current===true||t.result.status==='SYNCED'))errors.push('rejection reported current');
 return errors;
}
module.exports={bindings,assess};
