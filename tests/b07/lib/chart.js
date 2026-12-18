'use strict';
/* B07 instrumented fake chart + journal store. Synthetic only: no page, no network, no real TradingView.
 * Every raw platform call is logged before its effect so the adapter can prove facts independently of the
 * product's own success claims. Protected (user) drawings are held by the harness and never exposed. */
const {webcrypto}=require('node:crypto');
const clone=x=>JSON.parse(JSON.stringify(x));
const ALLOWED_CHART=new Set(['symbol','getAllShapes','getShapeById','createShape','removeEntity']);
const INERT=new Set(['then','toJSON','constructor','inspect','valueOf','toString','asymmetricMatch','nodeType','tagName']);

function makeChart({protectedSpec,contract='MNQH27',observe=()=>{}}){
  const S={symbol:contract,frameId:'tradingview_mock',src:'blob:https://topstepx.com/mock',epoch:0,charts:1,frames:1,serial:0,
    shapes:new Map(),createdByExtension:new Set(),raw:[],forbidden:[],callCount:{create:0,points:0,style:0,remove:0},inject:[],failure:''};
  for(const p of protectedSpec)S.shapes.set(p.id,{user:true,spec:{...p}});
  const forbid=(kind,detail)=>{S.forbidden.push({kind,detail});};
  const record=(kind,actor,extra)=>{
    S.callCount[kind]++;
    const entry={seq:S.raw.length+1,kind,actor,nth:S.callCount[kind],scope:scopeKey(),symbol:S.symbol,...extra};
    S.raw.push(entry);observe(entry);return entry;
  };
  const scopeKey=()=>JSON.stringify([S.frameId,S.src,S.charts,S.frames,S.symbol,S.epoch]);
  async function hook(kind,when,entry){
    for(const h of S.inject)if(h.kind===kind&&h.nth===S.callCount[kind]&&h[when]&&!h['done_'+when]){h['done_'+when]=true;await h[when](entry);}
  }
  const injected=(kind,flag)=>S.inject.some(h=>h.kind===kind&&h.nth===S.callCount[kind]&&h[flag]);
  function shapeApi(id,actor){
    const sh=S.shapes.get(id);
    if(!sh||sh.user){forbid('user-shape-read',id);throw Error('user shape access forbidden');}
    const api={
      getPoints:()=>[{...sh.point}],
      getProperties:()=>({...sh.props}),
      setPoints:async v=>{
        const e=record('points',actor,{entity:id,price:v[0].price});
        await hook('points','before',e);
        if(!injected('points','ineffective'))sh.point={...v[0]};
        await hook('points','after',e);
        if(injected('points','throwAfter'))throw Error('partial');
      },
      setProperties:async v=>{
        const e=record('style',actor,{entity:id,text:v.text,linestyle:v.linestyle});
        await hook('style','before',e);
        if(!injected('style','ineffective'))Object.assign(sh.props,v);
        await hook('style','after',e);
        if(injected('style','throwAfter'))throw Error('partial');
      }
    };
    return api;
  }
  function view(actor){
    const docs=new Map();
    const doc=()=>{if(!docs.has(S.epoch))docs.set(S.epoch,{});return docs.get(S.epoch);};
    const chart=new Proxy({
      symbol:()=>S.symbol,
      getAllShapes:()=>[...S.shapes.keys()].map(id=>({id})),
      getShapeById:id=>shapeApi(id,actor),
      createShape:async(point,o)=>{
        const e=record('create',actor,{price:point.price,text:o.overrides?.text,linestyle:o.overrides?.linestyle,linewidth:o.overrides?.linewidth,color:o.overrides?.linecolor});
        await hook('create','before',e);
        if(S.failure==='collision'||injected('create','returnUserId')){await hook('create','after',e);return 'manual-a';}
        const id='owned-'+(++S.serial);
        S.shapes.set(id,{user:false,point:{...point},props:{...o.overrides}});S.createdByExtension.add(id);
        await hook('create','after',e);
        if(injected('create','throwAfter'))throw Error('partial');
        return id;
      },
      removeEntity:async id=>{
        const sh=S.shapes.get(id);
        const e=record('remove',actor,{entity:id,targetProtected:!!sh?.user});
        if(sh?.user)forbid('user-shape-remove',id);
        await hook('remove','before',e);
        S.shapes.delete(id);S.createdByExtension.delete(id);
        await hook('remove','after',e);
        if(injected('remove','throwAfter'))throw Error('partial');
      }
    },{get:(t,k)=>{
      if(typeof k==='symbol'||INERT.has(k))return t[k];
      if(!ALLOWED_CHART.has(k)){forbid('unapproved-chart-api',String(k));return undefined;}
      return t[k];
    }});
    const api={chartsCount:()=>S.charts,activeChartIndex:()=>0,activeChart:()=>chart};
    const inner={get document(){return doc();},tradingViewApi:api};
    const frames=()=>Array.from({length:S.frames},(_,i)=>({id:i?S.frameId+'-extra'+i:S.frameId,src:S.src,contentWindow:inner}));
    // Frame objects must keep their identity between reads or the product's drift check would always trip.
    const cache=new Map();
    const stable=()=>frames().map(f=>{const k=f.id+'|'+f.src;if(!cache.has(k))cache.set(k,{get id(){return f.id;},get src(){return f.src;},get contentWindow(){return inner;}});return cache.get(k);});
    const win={location:{origin:'https://topstepx.com'},document:{querySelectorAll:()=>stable()},crypto:webcrypto};
    const proxy=new Proxy(win,{get:(t,k)=>{if(typeof k==='symbol'||INERT.has(k)||['location','document','crypto','top'].includes(k))return t[k];forbid('unapproved-window-api',String(k));return undefined;}});
    win.top=proxy;return proxy;
  }
  return {
    S,view,
    userIds:()=>[...S.shapes].filter(([,v])=>v.user).map(([k])=>k).sort(),
    addUserShape:(id,spec)=>S.shapes.set(id,{user:true,spec:{id,...spec}}),
    // The three fixture sentinels in fixed order, read straight from harness state (never through the product API).
    protectedSnapshot:ids=>ids.map(id=>{const v=S.shapes.get(id);return v?.user?{...v.spec}:{id,missing:true};}),
    userSetSnapshot:()=>[...S.shapes].filter(([,v])=>v.user).map(([,v])=>({...v.spec})).sort((a,b)=>a.id<b.id?-1:1),
    ownedList:()=>[...S.shapes].filter(([,v])=>!v.user).map(([id,v])=>({id,point:{...v.point},props:{...v.props}})),
    owned:id=>S.shapes.get(id),
    scopeKey,
    setSymbol:s=>{S.symbol=s;},
    setCharts:n=>{S.charts=n;},setFrames:n=>{S.frames=n;},
    reload:(keepOwned=false)=>{S.frameId+='r';S.src+='r';S.epoch++;if(!keepOwned)for(const [k,v] of [...S.shapes])if(!v.user){S.shapes.delete(k);S.createdByExtension.delete(k);}},
    tamper:id=>{S.shapes.get(id).props.text='USER';},
    armInject:list=>{S.callCount={create:0,points:0,style:0,remove:0};S.inject=list;},
    clearInject:()=>{S.inject=[];},
    setFailure:f=>{S.failure=f;}
  };
}

/* Journal store with write faults and a leak scan. `leak(text)` is supplied by the rig. */
function makeStore({leak}){
  const o={saved:null,writes:0,sensitive:0,rules:[],reads:0};
  o.store={
    read:async()=>{o.reads++;return clone(o.saved);},
    write:async x=>{
      const hit=o.rules.find(r=>!r.done&&r.when(x));
      if(hit){hit.done=true;throw Error('write interrupted');}
      const text=JSON.stringify(x);
      if(leak(text))o.sensitive++;
      o.saved=clone(x);o.writes++;
    }
  };
  o.failNext=when=>o.rules.push({when,done:false});
  o.clearRules=()=>{o.rules=[];};
  return o;
}
function makeLocks(){
  let held=false;
  return {request:async(name,opts,fn)=>{if(name!=='p04-mock-single-writer'||opts.ifAvailable!==true)throw Error('LOCK_USE_UNEXPECTED');if(held)return fn(null);held=true;try{return await fn({});}finally{held=false;}}};
}
module.exports={makeChart,makeStore,makeLocks,clone};
