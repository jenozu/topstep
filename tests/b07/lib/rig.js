'use strict';
const {install}=require('./netguard');const net=install();
const {Bridge}=require('./bridge');
const {makeChart,makeStore,makeLocks,clone}=require('./chart');
const {loadMockSync}=require('./loader');
const {build,toProjection,identityOf,T,BASE_PRICE}=require('./pubs');
const {createManualSync}=require('../../../p04/b06c/protocol');
const {createSyntheticLifecycle}=require('../../../p04/b06c/lifecycle');
const {createPairing,requestBody}=require('../../../p04/b06c/wire');
const {randomBytes}=require('node:crypto');
const spec=require('../oracle/scenarios.json');
async function rig(){
 const bridge=new Bridge(), pub=build({structural:true});let wall=T,mono=0,identity=identityOf(pub.meta),transform=null,route=null;
 const events=[],secret=Buffer.alloc(32,71),audience='chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', startNet=net.external+net.listeners;
 const chart=makeChart({protectedSpec:spec.protectedDrawings,observe:e=>events.push({type:'mutation',...e,wall,pending:store.saved?.pending??null})});
 const store=makeStore({leak:s=>Object.values(BASE_PRICE).some(p=>new RegExp('[: ,]'+p+'[,} ]').test(s))||s.includes(secret.toString('hex'))||/"(?:payload|authKey|secret|price)"\s*:/.test(s)});
 const originalWrite=store.store.write;store.store.write=async j=>{events.push({type:'journal-attempt',pending:j.pending});await originalWrite(j);events.push({type:'journal-written',pending:j.pending});};
 const ctrl=loadMockSync().controller({mockWindow:chart.view('candidate'),clock:()=>wall,store:store.store,locks:makeLocks(),expectedIdentity:()=>identity});
 let pin;
 const init=async()=>{const x=await bridge.ok('init',{name:'main',identity,audience,wall,mono,secret_hex:secret.toString('hex')});pin=x.key_id;};
 const service=createManualSync({clock:()=>wall,readJournal:()=>store.store.read(),lifecycle:createSyntheticLifecycle({controller:ctrl}),
 inspectChart:async()=>({status:chart.S.symbol===identity.contract&&chart.S.charts===1&&chart.S.frames===1?'READY':'STOPPED',verified:chart.S.symbol===identity.contract&&chart.S.charts===1&&chart.S.frames===1,identity:clone(identity),generation:chart.scopeKey(),chartId:'synthetic-chart'}),
 openMockPair:async()=>{const {offer}=await bridge.ok('offer',{}),clientNonce=randomBytes(24).toString('base64url');
 const pairing=createPairing({offer,secret,pinnedKeyId:pin,clientNonce});
 const {signed}=await bridge.ok('pair',{client_nonce:clientNonce,proof:pairing.proof,pinned_key_id:pin});const p=pairing.accept(signed);
 return {mockOnly:true,expected:p.expected,verify:p.verify,exchange:async req=>{
 events.push({type:'request',operation:req.operation,target:req.target,wall});
 const body=requestBody(req,p.authKey);
 const x=await bridge.ok('handle',{body_b64:body.toString('base64'),overrides:route||{}});
 events.push({type:'response',purpose:x.response?.purpose,event:x.response?.publication_event_seq,wall});
 return transform?await transform(x.response,req):x.response;
 }};}});
 const r={bridge,chart,store,ctrl,service,pub,events,init,
 setClock:async(w,m=mono+Math.max(0,w-wall))=>{wall=w;mono=m;await bridge.ok('clock',{wall,mono});},
 commit:async(p=pub,opts={})=>bridge.call('commit',{projection:toProjection(p,opts),original:opts.original}),
 transform:f=>{transform=f;},route:o=>{route=o;},
 ready:async()=>{const p=await service.pair();if(p.status!=='PAIRED')throw Error('pair setup: '+JSON.stringify(p));const i=await service.inspect();if(i.status!=='READY')throw Error('inspect setup: '+JSON.stringify(i));},
 action:async(fn)=>{const before=chart.userSetSnapshot(),n=events.length,raw=chart.S.raw.length;let result;try{result=await fn();}catch(e){result={thrown:e.message};}
 const stats=await bridge.call('stats',{});return {result,view:service.view(),before,after:chart.userSetSnapshot(),raw:chart.S.raw.slice(raw),events:events.slice(n),journal:clone(store.saved),owned:chart.ownedList(),forbidden:clone(chart.S.forbidden),networkAttempts:net.external+net.listeners-startNet,producerStats:stats,sensitiveWrites:store.sensitive};},
 close:()=>bridge.close()};
 try{await init();return r;}catch(e){r.close();throw e;}
}
module.exports={rig,build,T};
