// MOCK-BROWSER: actual MV3 serialization of Python-projected contextual data into
// unchanged P03 MAIN transaction, on an entirely intercepted fake page.
'use strict';
const path=require('node:path'),os=require('node:os'),fs=require('node:fs'),a=require('node:assert/strict'),{createHash}=require('node:crypto'),{chromium}=require('playwright');
const EXT=path.resolve(__dirname,'../../p03');
const extId=[...createHash('sha256').update(EXT).digest('hex').slice(0,32)].map(c=>String.fromCharCode(97+parseInt(c,16))).join('');
const plan=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const categories=['prior-day','london','overnight','premarket','support','resistance','liquidity'];
a.equal(plan.payload.contract,'MNQH27');a.equal(plan.payload.source,'synthetic');
a.equal(plan.payload.lines.length,11);
const inner="<!doctype html><script>\n const user=['user-a','user-b'];const shapes=new Map(user.map(id=>[id,null]));let serial=0;\n window.__calls=[];\n const chart={symbol:()=>'MNQH27',getAllShapes:()=>[...shapes.keys()].map(id=>({id})),\n getShapeById:id=>{if(user.includes(id))throw Error('user read forbidden');return shapes.get(id);},\n createShape:async(point,o)=>{window.__calls.push('create');const id='owned'+(++serial);let p=point,props={...o.overrides};shapes.set(id,{\n  getPoints:()=>[{...p}],getProperties:()=>({...props}),\n  setPoints:async x=>{window.__calls.push('points');p=x[0];},\n  setProperties:async x=>{window.__calls.push('style');Object.assign(props,x);}\n });return id;},\n removeEntity:async id=>{if(user.includes(id))throw Error('user deletion forbidden');window.__calls.push('remove');shapes.delete(id);}};\n window.__ids=()=>[...shapes.keys()].sort();window.tradingViewApi={chartsCount:()=>1,activeChartIndex:()=>0,activeChart:()=>chart};</script>";
const fake='<!doctype html><body><script>window.__fixtureNow='+plan.payload.issuedAt+';Date.now=()=>window.__fixtureNow;const f=document.createElement("iframe");f.id="tradingview_mock";f.src=URL.createObjectURL(new Blob(['+JSON.stringify(inner).replace(/</g,'\\u003c')+'],{type:"text/html"}));document.body.append(f);</script>';
(async()=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'p04-mv3-'));let ctx;
 try{
  ctx=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,args:['--headless=new','--disable-extensions-except='+EXT,'--load-extension='+EXT]});
  await ctx.route('http**/*',r=>new URL(r.request().url()).origin==='https://topstepx.com'?r.fulfill({status:200,contentType:'text/html',body:fake}):r.abort());
  const chart=await ctx.newPage();await chart.goto('https://topstepx.com/');
  await chart.waitForFunction(()=>document.querySelector('iframe')?.contentWindow?.tradingViewApi);
  const panel=await ctx.newPage();const errors=[];panel.on('pageerror',e=>errors.push(String(e)));
  await panel.goto('chrome-extension://'+extId+'/panel.html');
  const tabId=await panel.evaluate(async()=> (await chrome.tabs.query({url:'https://topstepx.com/*'}))[0].id);
  const send=async(mode,registry=null,payload=null,pending=false)=>panel.evaluate(async({tabId,wire})=>{
    const [out]=await chrome.scripting.executeScript({target:{tabId},world:'MAIN',func:runP03,args:[wire]});return out.result;
  },{tabId,wire:JSON.stringify({mode,registry,practiceConfirmed:true,pending,payload,categories})});
  const baseline=await send('inspect');a.equal(baseline.status,'READY');a.equal(baseline.count,2);
  const store=async (registry,pending)=>panel.evaluate(async({registry,pending})=>{
    await chrome.storage.local.set({p04MockWire:{registry,pending}});
    return (await chrome.storage.local.get('p04MockWire')).p04MockWire;
  },{registry,pending});
  let saved=await store(baseline.registry,true);a.deepEqual(saved.registry,baseline.registry);a.equal(saved.pending,true);
  const applied=await send('apply',saved.registry,plan.payload);a.equal(applied.status,'SYNCED',JSON.stringify(applied));a.equal(applied.counts.created,11);
  saved=await store(applied.registry,false);a.deepEqual(saved.registry,applied.registry);
  const repeated=await send('refresh',saved.registry,plan.payload);a.equal(repeated.status,'SYNCED');a.equal(repeated.counts.unchanged,11);
  a.deepEqual(repeated.registry,applied.registry);
  const read=()=>chart.evaluate(()=>{const w=document.querySelector('iframe').contentWindow;return {ids:w.__ids(),calls:[...w.__calls]};});
  const before=await read();a.equal(before.ids.length,13);a.equal(before.calls.length,11);
  await chart.evaluate(t=>window.__fixtureNow=t,plan.payload.expiresAt);
  const expired=await send('refresh',saved.registry,plan.payload);a.equal(expired.error,'STALE_OR_FUTURE_PAYLOAD');a.deepEqual(await read(),before);
  const cleared=await send('clear',saved.registry);a.equal(cleared.status,'SYNCED');a.equal(cleared.counts.removed,11);
  a.deepEqual((await read()).ids,['user-a','user-b']);a.deepEqual(errors,[]);
  console.log('[MOCK-BROWSER] contextual projection, MV3 JSON registry boundary, 11 creates, unchanged repeat, exact expiry, 11 owned removals, 2 user IDs preserved');
 }finally{if(ctx)await ctx.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
