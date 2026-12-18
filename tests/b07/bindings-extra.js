'use strict';
// Additional bounded probes. Runtime-only actions deliberately require an injected candidate adapter.
const {build,T}=require('./lib/rig');
const assert=require('node:assert/strict');
const setup=async(r,p=r.pub)=>{assert.equal((await r.commit(p)).ok,true);await r.ready();};
const seed=async r=>{await setup(r);assert.equal((await r.service.sync()).status,'SYNCED');};
const next=async(r,opts={})=>{await r.setClock(T+1000);assert.equal((await r.commit(build({structural:true,time:T+1000,sequence:2,...opts}))).ok,true);};
const mutate=f=>async r=>{await setup(r);r.transform(f);return r.action(()=>r.service.sync());};
const deadline=(clocks,at)=>async r=>{await setup(r,build({structural:true,clocks}));await r.setClock(at);return r.action(()=>r.service.sync());};
const pending=async r=>{await setup(r);r.chart.armInject([{kind:'create',nth:1,throwAfter:true}]);await r.service.sync();assert.equal(r.store.saved?.pending,true);r.chart.clearInject();};
const adapter=(id)=>async r=>{if(typeof r.candidateAction!=='function')throw Object.assign(Error('Approved runtime adapter required: '+id),{code:'RUNTIME_ADAPTER_REQUIRED'});return r.action(()=>r.candidateAction(id,r));};
const bindings={
 P05:adapter('P05'),
 P06:async r=>{await seed(r);await next(r,{missing:['overnight']});return r.action(()=>r.service.sync());},
 P08:adapter('P08'),
 A01:adapter('A01'),A02:adapter('A02'),
 A04:async r=>{await setup(r);const {producer}=require('../fixtures/b06-envelopes');const impostor=producer();r.transform((e,q)=>impostor.current(r.pub,{nonce:q.request_nonce}));return r.action(()=>r.service.sync());},
 A05:async r=>{await seed(r);let previous;r.transform(e=>{if(!previous){previous=e;return e;}return previous;});return r.action(()=>r.service.sync());},
 A06:adapter('A06'),
 A07:async r=>{await seed(r);let old;r.transform(e=>{old=e;return e;});await r.service.sync();await r.bridge.ok('invalidate',{});r.transform(null);await r.service.sync();r.transform(()=>old);return r.action(()=>r.service.sync());},
 A08:async r=>{await seed(r);let old;r.transform(e=>{old=e;return e;});await r.service.sync();r.transform(null);await next(r);await r.service.sync();r.transform(()=>old);return r.action(()=>r.service.sync());},
 A09:async r=>{await seed(r);await r.init();return r.action(()=>r.service.sync());},
 A12:async r=>{await setup(r);r.route({path:'/api/state'});return r.action(()=>r.service.sync());},
 A13:adapter('A13'),A15:adapter('A15'),
 T01:deadline({providerExpiresAt:T+30000,serverLeaseExpiresAt:T+20000,completedExpiresAt:T+90000},T+20000),
 T03:deadline({providerExpiresAt:T+30000,completedExpiresAt:T+5000},T+5000),
 T04:async r=>{await setup(r);r.transform(async e=>{await r.setClock(e.response_expires_at??T+10000);return e;});return r.action(()=>r.service.sync());},
 T05:mutate(e=>{delete e.meta.originalExpiresAt;return e;}),
 T06:async r=>{await seed(r);await r.setClock(T-1,100);return r.action(()=>r.service.sync());},
 T09:adapter('T09'),
 T11:async r=>{await setup(r);r.chart.setSymbol('MNQU27');return r.action(()=>r.service.sync());},
 T13:async r=>{await seed(r);r.chart.setSymbol('MNQU27');r.chart.reload();return r.action(()=>r.service.sync());},
 T14:adapter('T14'),
 F03:async r=>{await seed(r);await next(r,{prices:{pmh:20035.25}});r.chart.armInject([{kind:'points',nth:1,throwAfter:true}]);return r.action(()=>r.service.sync());},
 F04:adapter('F04'),
 F07:async r=>{await pending(r);return r.action(()=>r.service.sync());},
 F08:async r=>{await pending(r);r.chart.reload(true);return r.action(()=>r.service.inspect());},
 F09:adapter('F09'),
 F10:adapter('F10'),
 F14:async r=>{await seed(r);await next(r,{prices:{pmh:20035.25}});r.chart.armInject([{kind:'points',nth:1,after:()=>r.chart.reload(true)}]);return r.action(()=>r.service.sync());},
 F15:async r=>{await seed(r);await next(r,{prices:{pmh:20035.25}});r.chart.armInject([{kind:'style',nth:1,after:()=>r.setClock(T+11000)}]);return r.action(()=>r.service.sync());},
 F17:async r=>{await seed(r);r.store.saved.registry.entries[0].entity='manual-a';return r.action(()=>r.service.sync());}
};
const deferred=Object.entries(bindings).filter(([,f])=>f.toString().includes('candidateAction')).map(([id])=>id);
module.exports={bindings,deferred};
