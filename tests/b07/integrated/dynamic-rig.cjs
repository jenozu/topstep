'use strict';
const {install}=require('../lib/netguard');const net=install();
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline'),{randomBytes,createHash}=require('node:crypto');
const path=require('node:path'),a=require('node:assert/strict');
const {makeChart,makeStore,makeLocks}=require('../lib/chart');
const {controller}=require('../../../p04/mock-sync');
const {createManualSync}=require('../../../p04/b06c/protocol');
const {createSyntheticLifecycle}=require('../../../p04/b06c/lifecycle');
const {createPairing,authenticatedMockPairPort}=require('../../../p04/b06c/wire');
const {protectedDrawings}=require('../oracle/scenarios.json');
const hash=x=>createHash('sha256').update(x).digest('hex');
async function dynamicRig(){
 const root=process.env.B07_PRODUCER_ROOT;if(!root)throw Error('B07_PRODUCER_ROOT required');
 const child=spawn(process.env.B07_PYTHON||'python',['-I',path.join(__dirname,'dynamic_bridge.py'),root],{stdio:['pipe','pipe','pipe'],env:{PATH:process.env.PATH,PYTHONDONTWRITEBYTECODE:'1'}});
 let seq=0,stderr='',dead=false;const waiting=new Map();
 child.stderr.on('data',x=>stderr+=x);
 const fail=()=>{dead=true;for(const w of waiting.values())w.reject(Error('PYTHON_EXIT '+stderr.slice(-1500)));waiting.clear();};
 child.on('error',fail);child.on('exit',fail);
 createInterface({input:child.stdout}).on('line',line=>{const x=JSON.parse(line),w=waiting.get(x.id);if(w){waiting.delete(x.id);x.ok?w.resolve(x):w.reject(Error(x.error));}});
 const call=(cmd,args={})=>new Promise((resolve,reject)=>{if(dead)return reject(Error('PYTHON_EXIT '+stderr.slice(-1500)));const id=++seq;waiting.set(id,{resolve,reject});child.stdin.write(JSON.stringify({id,cmd,args})+'\n');});
 const close=()=>{child.stdin.end();child.kill();};
 try{
 const secret=randomBytes(32),init=await call('init',{secret:secret.toString('hex')});
 let wall=init.wall,hook=null,gesture=false;const events=[],lockEvents=[],startNet=net.external+net.listeners;
 const store=makeStore({leak:s=>s.includes(secret.toString('hex'))||/"(?:payload|authKey|secret|price|signature)"\s*:/.test(s)});
 const write=store.store.write;store.store.write=async j=>{await write(j);events.push({type:'journal',pending:j.pending});};
 const chart=makeChart({contract:init.identity.contract,protectedSpec:protectedDrawings,observe:e=>events.push({type:'mutation',...e,wall,pending:store.saved?.pending,gesture})});
 const sharedLocks=makeLocks();
 const makeService=actor=>{const locks={request:(name,opts,fn)=>sharedLocks.request(name,opts,lock=>{lockEvents.push({actor,name,granted:!!lock});return fn(lock);})};
 const ctrl=controller({mockWindow:chart.view(actor),clock:()=>wall,store:store.store,locks,expectedIdentity:()=>init.identity});
 return createManualSync({clock:()=>wall,readJournal:()=>store.store.read(),lifecycle:createSyntheticLifecycle({controller:ctrl}),
 inspectChart:async()=>({status:'READY',verified:chart.S.symbol===init.identity.contract,identity:init.identity,generation:chart.scopeKey(),chartId:'synthetic-chart'}),
 openMockPair:async()=>{const {offer}=await call('offer',{actor}),clientNonce=randomBytes(24).toString('base64url');
 const pairing=createPairing({offer,secret,pinnedKeyId:offer.key_id,clientNonce});
 const {signed}=await call('pair',{actor,client_nonce:clientNonce,proof:pairing.proof,independently_pinned_key_id:offer.key_id});
 const port=authenticatedMockPairPort({offer,secret,pinnedKeyId:offer.key_id,clientNonce,signedTranscript:signed,exchangeWire:async raw=>{
 const req=JSON.parse(raw);events.push({type:'request',operation:req.operation,target:req.target,nonceHash:hash(req.nonce),wall});
 if(hook)await hook(req);
 const {response:e}=await call('exchange',{actor,body:raw.toString('base64')});
 events.push({type:'response',operation:req.operation,event:e.publication_event_seq,current:e.context_current,reason:e.reason,error:e.error,nonceMatches:e.request_nonce===req.nonce,deadline:e.meta?.originalExpiresAt,responseExpiry:e.response?.expiresAt,lineCount:e.payload?.lines.length,digest:hash(JSON.stringify(e)),wall});
 return e;}});
 events.push({type:'paired',keyId:init.key_id});return port;}});};
 const service=makeService('candidate');
 const ready=async()=>{a.equal((await service.pair()).status,'PAIRED');a.equal((await service.inspect()).status,'READY');};
 const action=async(options={})=>{gesture=true;try{return await service.sync(options);}finally{gesture=false;}};
 const trace=async(result)=>({result,view:service.view(),events,lockEvents:[...lockEvents],protectedBefore:protectedDrawings,protectedAfter:chart.userSetSnapshot(),ownedCount:chart.ownedList().length,pending:store.saved?.pending??null,forbidden:chart.S.forbidden,networkAttempts:net.external+net.listeners-startNet,producer:await call('stats'),sensitiveWrites:store.sensitive});
  return {ready,action,trace,chart,service,makeService,events,lockEvents,init,close,hook:f=>hook=f,clock:async w=>{await call('clock',{wall:w});wall=w;},setVariant:variant=>call('set_variant',{variant}),invalidate:()=>call('invalidate'),supersede:async()=>{const x=await call('supersede');wall=x.wall;return x;},reload:(keepOwned=false)=>chart.reload(keepOwned),armInject:list=>chart.armInject(list),clearInject:()=>chart.clearInject(),setFailure:f=>chart.setFailure(f)};
 }catch(e){close();throw e;}
}
module.exports={dynamicRig};
