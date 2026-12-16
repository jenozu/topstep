'use strict';
const test=require('node:test'),a=require('node:assert/strict'),{webcrypto}=require('node:crypto'),fs=require('node:fs');
const {runP03}=require('../p03/adapter'),P=require('../p03/fixture');
const run=Function('return ('+runP03.toString()+')')();
const t=1800000000000;
function mock(){
 const user=['user1','user2'],m=new Map(user.map(id=>[id,null])),calls=[];
 let n=0, symbol='MNQH27',fail='',current=t;
 const chart={symbol:()=>symbol,getAllShapes:()=>[...m.keys()].map(id=>({id})),
 getShapeById:id=>{a.ok(!user.includes(id));return m.get(id);},
 createShape:async(point,o)=>{calls.push('create');if(fail==='collision')return user[0];const id='owned'+(++n);let p={...point},props={...o.overrides};delete props.showLabel;
 m.set(id,{getPoints:()=>[{...p}],getProperties:()=>({...props}),setPoints:async x=>{calls.push('points');p={...x[0]};if(fail==='switch')symbol='MNQM27';},setProperties:async x=>{calls.push('style');Object.assign(props,x);},tamper:()=>{props.text='USER';}});
 if(fail==='createAfter')throw Error();return id;},
 removeEntity:async id=>{a.ok(!user.includes(id));calls.push('remove');m.delete(id);if(fail==='removeAfter')throw Error();}};
 const api={chartsCount:()=>1,activeChartIndex:()=>0,activeChart:()=>chart};
 const frame={id:'tradingview_one',src:'blob:https://topstepx.com/one',contentWindow:{document:{},tradingViewApi:api}};
 const w={location:{origin:'https://topstepx.com'},document:{querySelectorAll:()=>[frame]},crypto:webcrypto};w.top=w;
 return {m,calls,user,setFail:x=>fail=x,setSymbol:x=>symbol=x,setNow:x=>current=x,reload:(keep=false)=>{frame.id+='x';frame.src+='x';frame.contentWindow.document={};if(!keep)for(const k of m.keys())if(!user.includes(k))m.delete(k);},
 act:(mode,registry=null,opts={})=>run(JSON.stringify({mode,registry,practiceConfirmed:true,pending:false,payload:P.make(26400,1,t),categories:P.categories,...opts}),w,()=>current)};
}
async function ready(f){const r=await f.act('inspect');a.equal(r.status,'READY');return r.registry;}
async function apply(f,r,opts={}){const s=await f.act('apply',r,opts);a.equal(s.status,'SYNCED',JSON.stringify(s));return s;}
test('multiple lines, stable ID, unchanged refresh, updates and category filtering, owned-only clear',async()=>{
 const f=mock(),r=await ready(f),s=await apply(f,r);a.equal(s.counts.created,11);a.equal(s.visual,true);
 const u=await f.act('refresh',s.registry);a.equal(u.counts.unchanged,11);a.equal(f.calls.length,11);
 const b=await apply(f,u.registry,{payload:P.make(26400,2,t)});a.equal(b.counts.updated,1);a.deepEqual(b.registry.entries,s.registry.entries);
 a.deepEqual(f.calls.slice(11),['points','style']);
 const h=await f.act('refresh',b.registry,{payload:P.make(26400,2,t),categories:['prior-day']});a.equal(h.counts.removed,9);
 const re=await f.act('refresh',h.registry,{payload:P.make(26400,2,t)});a.equal(re.counts.created,9);
 const c=await f.act('clear',re.registry);a.equal(c.counts.removed,11);a.deepEqual([...f.m.keys()],f.user);
});
test('reload requires explicit restore; same original ID fingerprint, no stale ownership adoption',async()=>{
 const f=mock(),s=await apply(f,await ready(f));f.reload();
 a.equal((await f.act('inspect',s.registry)).status,'RESTORE_REQUIRED');
 a.equal((await f.act('refresh',s.registry)).error,'EXPLICIT_RESTORE_REQUIRED');
 const r=await f.act('restore',s.registry);a.equal(r.status,'SYNCED');a.equal(r.counts.created,11);a.notEqual(r.registry.generation,s.registry.generation);
 a.ok(r.registry.entries.every(e=>!s.registry.entries.some(o=>o.entity===e.entity)));
});
test('reload surviving ID, baseline replacement, same-generation missing ID, marker mismatch all block',async()=>{
 for(const mode of ['survive','baseline','missing','marker']){
  const f=mock(),s=await apply(f,await ready(f)),n=f.calls.length,e=s.registry.entries[0];
  if(mode==='survive')f.reload(true);
  if(mode==='baseline'){f.reload();f.m.delete('user1');f.m.set('replacement',null);}
  if(mode==='missing')f.m.delete(e.entity);
  if(mode==='marker')f.m.get(e.entity).tamper();
  const r=await f.act('clear',s.registry);a.equal(r.status,'STOPPED',mode);a.equal(f.calls.length,n);
 }
});
test('invalid payloads and exact identity reject before mutation',async()=>{
 for(const mutate of [p=>p.source='live',p=>p.contract='MNQZ26',p=>p.lines[0].price=1.1,p=>p.lines.push({...p.lines[0]}),p=>p.lines[0].label='<script>',p=>p.lines[0].category='entry',p=>p.expiresAt=t,p=>p.issuedAt=t+1,p=>p.extra=true]){
  const f=mock(),r=await ready(f),p=P.make(26400,1,t);mutate(p);a.equal((await f.act('apply',r,{payload:p})).status,'STOPPED');a.deepEqual(f.calls,[]);
 }
 const f=mock(),r=await ready(f);f.setSymbol('MNQM27');a.equal((await f.act('apply',r)).error,'EXACT_CONTRACT_MISMATCH');a.deepEqual(f.calls,[]);
});
test('partial create failure latches until clean reload; collision never adopted',async()=>{
 for(const failure of ['createAfter','collision']){
  const f=mock(),r=await ready(f);f.setFail(failure);
  const e=await f.act('apply',r);a.equal(e.status,'STOPPED');a.equal(e.attempted,true);const n=f.calls.length;
  a.equal((await f.act('clear',r,{pending:true})).error,'UNCERTAIN_TRANSACTION_RELOAD_REQUIRED');a.equal(f.calls.length,n);
  f.reload();f.setFail('');const restored=await f.act('restore',r,{pending:true});a.equal(restored.status,'SYNCED');a.equal(restored.counts.created,11);a.ok(f.user.every(x=>f.m.has(x)));
 }
});
test('partial price update and removal stop immediately; reload recovers only after original baseline',async()=>{
 for(const failure of ['switch','removeAfter']){
  const f=mock(),s=await apply(f,await ready(f));f.setFail(failure);const n=f.calls.length;
  const result=await f.act(failure==='switch'?'apply':'clear',s.registry,{payload:P.make(26400,2,t)});
  a.equal(result.status,'STOPPED');a.equal(result.attempted,true);a.equal(f.calls.length,n+1);
  f.setSymbol('MNQH27');f.reload();f.setFail('');
  a.equal((await f.act('clear',s.registry,{pending:true})).status,'SYNCED');a.deepEqual([...f.m.keys()],f.user);
 }
});
test('expiry blocks refresh but explicit clear remains available; no prices in registry',async()=>{
 const f=mock(),s=await apply(f,await ready(f));f.setNow(t+300000);
 a.equal((await f.act('refresh',s.registry)).error,'STALE_OR_FUTURE_PAYLOAD');
 a.ok(s.registry.entries.every(e=>Object.keys(e).sort().join(',')==='entity,id,token'));
 a.equal((await f.act('clear',s.registry)).status,'SYNCED');
});
test('static P03 least permission and drawing-only surfaces',()=>{
 const m=require('../p03/manifest.json');a.deepEqual(m.permissions,['scripting','storage']);a.deepEqual(m.host_permissions,['https://topstepx.com/*']);a.equal(m.background,undefined);a.equal(m.content_scripts,undefined);
 const src=['adapter.js','panel.js','fixture.js'].map(n=>fs.readFileSync(require.resolve('../p03/'+n),'utf8')).join('\n');
 a.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|document\.cookie|placeOrder|cancelOrder|modifyOrder|removeAllShapes|userapi\.topstepx/i.test(src));
});

test('strict wire decoding: omitted and malformed registry stop before chart discovery',async()=>{
 const req={mode:'inspect',practiceConfirmed:true,pending:false,payload:null,categories:P.categories};
 const inaccessible={get top(){throw Error('chart touched');}};
 for(const wire of [JSON.stringify(req),JSON.stringify({...req,registry:false}),JSON.stringify({...req,registry:{}})]){
  const result=await run(wire,inaccessible,()=>t);a.equal(result.error,'INVALID_REGISTRY');a.equal(result.attempted,false);
 }
 for(const wire of [req,'{',null]){const result=await run(wire,inaccessible,()=>t);a.equal(result.error,'INVALID_REQUEST_TRANSPORT');a.equal(result.attempted,false);}
 const f=mock();a.equal((await f.act('inspect')).status,'READY');
 a.equal((await f.act('apply')).error,'PREFLIGHT_REQUIRED');a.deepEqual(f.calls,[]);
});
