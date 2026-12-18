/* Shared synthetic P04 fixtures (extracted from tests/p04-sync.test.js for B06/B07 reuse). Mock chart only; no transport. */
'use strict';
const a=require('node:assert/strict');
const {webcrypto,createHash}=require('node:crypto');
const {controller,cats}=require('../../p04/mock-sync');
const {runP04Mock}=require('../../p04/mock-adapter');
const T=1800000000000, clone=x=>JSON.parse(JSON.stringify(x));
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function publication({time=T,sequence=1,session='session:1',contract='MNQH27',roll='roll:1',date='2027-01-15',
  final=false,step=0,missing=[],structural=true}={}){
  const contract_id='SYNTH:MNQ:'+contract;
  const meta={snapshot_id:'snapshot:'+session+':'+sequence,session_id:session,contract_id,contract,symbol:'MNQ',
    namespace:'synthetic',data_source:'synthetic',metadata_verified:false,rollover_id:roll,trading_date:date,asOf:time,
    analysisAt:time,sequence,revision:0,supersedes_id:null,issuedAt:time,providerObservedAt:time,completedAt:time,providerExpiresAt:time+10000,serverLeaseExpiresAt:time+20000,completedExpiresAt:time+90000,originalExpiresAt:time+10000};
  const lines=[],states={};
  const add=(category,label,price,state,levelId)=>{
    const id='drawing:'+digest([['MNQ',contract_id,roll,'synthetic'],session,levelId,'horizontal_line']).slice(0,24);
    if(missing.includes(category))return;
    lines.push({id,category,label:label+(state==='developing'?' developing':''),price,color:'#00aaff',width:2,style:state==='developing'?2:0});
    states[id]=state;
  };
  for(const [i,[cat,hi,lo]] of [['prior-day','pdh','pdl'],['london','london_high','london_low'],['overnight','overnight_high','overnight_low'],['premarket','pmh','pml']].entries()){
    const state=i<2||final?'final':'developing';
    add(cat,hi,20005+i*10+(i>=2?step:0),state,'session:'+hi);
    add(cat,lo,20000+i*10,state,'session:'+lo);
  }
  if(structural)for(const [cat,price] of [['support',19990],['resistance',20100],['liquidity',20200]])add(cat,cat,price,'active','struct:'+cat);
  meta.digest=digest([meta,lines,states]);
  return {meta,payload:{version:1,source:'synthetic',contract,issuedAt:time,expiresAt:time+10000,lines},
    unavailable:[...missing,...(!structural?['support','resistance','liquidity']:[])],unsupported_zones:[],states,response:{at:time,expiresAt:time+10000}};
}
function setup(first=publication(),hooks={}){
  const user=['manual-a','manual-b'],m=new Map(user.map(id=>[id,null])),calls=[];
  let symbol=first.meta.contract,expected=first.meta,current=first.meta.issuedAt,serial=0,failure='',saved=null,held=false,failWrite=false;
  const chart={symbol:()=>symbol,getAllShapes:()=>[...m.keys()].map(id=>({id})),
    getShapeById:id=>{a.ok(!user.includes(id),'user shape read forbidden');return m.get(id);},
    createShape:async(point,o)=>{
      calls.push('create');if(failure==='collision')return user[0];
      const id='owned-'+(++serial);let p={...point},props={...o.overrides};
      m.set(id,{getPoints:()=>[{...p}],getProperties:()=>({...props}),
        setPoints:async v=>{calls.push('points');p={...v[0]};if(failure==='switch')symbol='MNQU27';},
        setProperties:async v=>{calls.push('style');Object.assign(props,v);},
        tamper:()=>{props.text='USER';}});
      if(failure==='createAfter')throw Error('partial');
      return id;
    },
    removeEntity:async id=>{a.ok(!user.includes(id),'user removal forbidden');calls.push('remove');m.delete(id);await hooks.afterRemove?.(id);if(failure==='removeAfter')throw Error('partial');}};
  const api={chartsCount:()=>1,activeChartIndex:()=>0,activeChart:()=>chart};
  const frame={id:'tradingview_mock',src:'blob:https://topstepx.com/mock',contentWindow:{document:{},tradingViewApi:api}};
  const w={location:{origin:'https://topstepx.com'},document:{querySelectorAll:()=>[frame]},crypto:webcrypto};w.top=w;
  const store={read:async()=>clone(saved),write:async x=>{if(failWrite&&!x.pending){failWrite=false;throw Error('write interrupted');}saved=clone(x);}};
  const locks={request:async(name,opts,fn)=>{a.equal(name,'p04-mock-single-writer');a.equal(opts.ifAvailable,true);if(held)return fn(null);held=true;try{return await fn({});}finally{held=false;}}};
  const createRaw=()=>controller({mockWindow:w,clock:()=>current,store,locks,expectedIdentity:()=>expected});
  // Direct P04 unit tests explicitly emulate owner commands; raw seam remains available for denial tests.
  const create=()=>{const c=createRaw();return {...c,apply:(p,cats,opts={ownerInitiated:true})=>c.apply(p,cats,opts),restore:(p,cats,opts={ownerInitiated:true})=>c.restore(p,cats,opts)};};
  return {user,m,calls,store,create,createRaw,controller:create(),journal:()=>clone(saved),setJournal:x=>{saved=clone(x);},setNow:x=>current=x,
    setExpected:p=>expected=p.meta,setSymbol:x=>symbol=x,setFailure:x=>failure=x,setFailWrite:()=>failWrite=true,
    reload:(keep=false)=>{frame.id+='r';frame.src+='r';frame.contentWindow.document={};if(!keep)for(const k of m.keys())if(!user.includes(k))m.delete(k);}};
}
async function init(f,p){a.equal((await f.controller.inspect()).status,'READY');const r=await f.controller.apply(p);a.equal(r.status,'SYNCED',JSON.stringify(r));return r;}
const preserved=f=>a.ok(f.user.every(x=>f.m.has(x)));
module.exports={T,clone,digest,publication,setup,init,preserved};
