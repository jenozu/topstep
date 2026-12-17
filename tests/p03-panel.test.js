'use strict';
const test=require('node:test'),a=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const P03=require('../p03/fixture');
const src=fs.readFileSync(require.resolve('../p03/panel.js'),'utf8');
const k='p03OwnershipV1',pref='p03CategoriesV1',generation='a'.repeat(64),baseline='b'.repeat(64);
const token=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const reg=(entries=[],gen=generation)=>({version:1,generation:gen,baseline,entries});
const clone=x=>JSON.parse(JSON.stringify(x));
function fakePanel(initial={}){
 const store=clone(initial),elements=new Map(),inputs=[],buttons=[];
 const el=id=>{
  if(!elements.has(id))elements.set(id,{value:'',checked:false,hidden:true,disabled:false,textContent:'',append(...nodes){if(id==='categories')inputs.push(nodes[0].children[0]);},querySelectorAll(q){return q==='input:checked'?inputs.filter(i=>i.checked):q==='input'?inputs:q==='button'?buttons:[];}});
  return elements.get(id);
 };
 for(const x of ['inspect','apply','refresh','restore','clear'])buttons.push(el(x));
 el('practice').checked=true;el('anchor').value='26400';el('variant').value='1';
 let respond=null,invocations=0;
 const chrome={tabs:{get:async()=>({url:'https://topstepx.com/'})},storage:{local:{
 get:async key=>key in store?{[key]:clone(store[key])}:{},set:async patch=>Object.assign(store,clone(patch)),remove:async key=>delete store[key]
 }},scripting:{executeScript:async ({args:[wire]})=>{
   invocations++;
   a.equal(typeof wire,'string');
   const request=JSON.parse(wire);
   if(request.mode!=='inspect')a.equal(store[k].pending,true,'journal must precede injection');
   return [{result:await respond(request)}];
 }}};
 const context={chrome,P03,runP03(){},location:{hash:'#7'},URL,navigator:{locks:{request:async(_n,_o,fn)=>fn({})}},setInterval(){},document:{
 getElementById:el,createElement:()=>({children:[],append(...nodes){this.children.push(...nodes);}}),createTextNode:x=>x
 }};
 vm.runInNewContext(src,context);
 return {store,el,inputs,respond:fn=>respond=fn,invocations:()=>invocations,click:async mode=>{await el(mode).onclick();return JSON.parse(el('result').textContent);}};
}
const syncResponse=(req,gen=generation)=>({status:'SYNCED',count:13,registry:reg(req.mode==='clear'?[]:req.payload.lines.filter(d=>req.categories.includes(d.category)).map((d,i)=>({id:d.id,entity:'owned'+i,token:token(i)})),gen),counts:{created:11,updated:0,removed:0,unchanged:0},visual:true});
test('panel persists only metadata and categories, no price payload; clear removes registry',async()=>{
 const p=fakePanel();p.respond(()=>({status:'READY',registry:reg(),count:2}));a.equal((await p.click('inspect')).baselineDigest,baseline);
 p.respond(req=>syncResponse(req));a.equal((await p.click('apply')).status,'SYNCED');
 a.equal(p.store[k].pending,false);a.equal(p.store[k].registry.entries.length,11);
 a.deepEqual(Object.keys(p.store[k]).sort(),['pending','registry','tabId']);a.ok(!JSON.stringify(p.store).includes('26400'));
 a.deepEqual(p.store[pref],P03.categories);
 a.equal((await p.click('clear')).status,'SYNCED');a.equal(p.store[k],undefined);
});
test('injection failure leaves durable pending; new panel cannot erase pending on read-only inspect',async()=>{
 const p=fakePanel({[k]:{tabId:7,registry:reg(),pending:false}});p.respond(()=>{throw Error('lost result');});
 a.equal((await p.click('apply')).status,'STOPPED');a.equal(p.store[k].pending,true);
 const q=fakePanel(p.store);q.respond(req=>{a.equal(req.pending,true);return {status:'RESTORE_REQUIRED',count:2};});
 a.equal((await q.click('inspect')).status,'RESTORE_REQUIRED');a.equal(q.store[k].pending,true);
 q.respond(req=>syncResponse(req,'c'.repeat(64)));a.equal((await q.click('restore')).status,'SYNCED');a.equal(q.store[k].pending,false);
});
test('unexpected returned registry cannot replace an existing ownership mapping or invent canonical IDs',async()=>{
 for(const kind of ['replace','invent']){
 const p=fakePanel({[k]:{tabId:7,registry:reg(),pending:false}});p.respond(req=>syncResponse(req));a.equal((await p.click('apply')).status,'SYNCED');
 const original=clone(p.store[k].registry);
 p.respond(req=>{const r=syncResponse(req);if(kind==='replace')r.registry.entries[0].entity='other';else r.registry.entries[0].id='unrequested';return r;});
 a.equal((await p.click('apply')).error,'REGISTRY_RESPONSE_MISMATCH');
 a.equal(p.store[k].pending,true);a.deepEqual(p.store[k].registry,original);
 }
});
test('different tab cannot access registry and refresh after panel restart requires fresh explicit apply',async()=>{
 const p=fakePanel({[k]:{tabId:9,registry:reg(),pending:false}});a.equal((await p.click('clear')).error,'REGISTRY_BOUND_TO_ORIGINAL_TAB');a.equal(p.invocations(),0);
 const q=fakePanel({[k]:{tabId:7,registry:reg(),pending:false}});a.equal((await q.click('refresh')).error,'FRESH_EXPLICIT_APPLY_REQUIRED');a.equal(q.invocations(),0);
});
test('rejected no-mutation attempt clears transient latch without changing registry',async()=>{
 const initial={[k]:{tabId:7,registry:reg(),pending:false}};
 const p=fakePanel(initial);p.respond(()=>({status:'STOPPED',error:'EXACT_CONTRACT_MISMATCH',attempted:false}));
 a.equal((await p.click('apply')).error,'EXACT_CONTRACT_MISMATCH');a.deepEqual(p.store,initial);
});

test('initial blank-anchor Inspect explicitly transports null and writes only a verified empty registry',async()=>{
 const p=fakePanel();p.el('anchor').value='';
 p.respond(req=>{a.equal(req.mode,'inspect');a.ok(Object.hasOwn(req,'registry'));a.equal(req.registry,null);a.equal(req.payload,null);a.equal(req.pending,false);a.deepEqual(p.store,{});return {status:'READY',registry:reg(),count:2};});
 a.equal((await p.click('inspect')).status,'READY');a.equal(p.invocations(),1);a.deepEqual(p.store[k],{tabId:7,registry:reg(),pending:false});
});
test('malformed present storage stops without injection or writes',async()=>{
 for(const bad of [null,false,0,'',{},[],{tabId:7,registry:null,pending:false},{tabId:7,registry:reg(),pending:'false'}]){
  const initial={[k]:bad},p=fakePanel(initial);
  a.equal((await p.click('inspect')).error,'INVALID_REGISTRY_STORAGE');a.equal(p.invocations(),0);a.deepEqual(p.store,initial);
 }
});
