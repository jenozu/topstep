// MOCK-BROWSER: real unpacked MV3 P03 extension against intercepted synthetic page.
'use strict';
const path=require('node:path'),os=require('node:os'),fs=require('node:fs'),a=require('node:assert/strict'),{createHash}=require('node:crypto'),{chromium}=require('playwright');
const EXT=path.resolve(__dirname,'../../p03');
const extId=[...createHash('sha256').update(EXT).digest('hex').slice(0,32)].map(c=>String.fromCharCode(97+parseInt(c,16))).join('');
const inner='<!doctype html><script>window.__mutations=0;window.__reads=0;const chart={symbol:()=>"MNQH27",getAllShapes:()=>{window.__reads++;return [{id:"user1"},{id:"user2"}]},getShapeById:()=>{throw Error("not owned")},createShape:()=>{window.__mutations++;throw Error("unexpected mutation")},removeEntity:()=>{window.__mutations++;throw Error("unexpected mutation")}};window.tradingViewApi={chartsCount:()=>1,activeChartIndex:()=>0,activeChart:()=>chart};</script>';
const fake='<!doctype html><body><script>const f=document.createElement("iframe");f.id="tradingview_mock";f.src=URL.createObjectURL(new Blob(['+JSON.stringify(inner).replace(/</g,'\\u003c')+'],{type:"text/html"}));document.body.append(f);</script>';
(async()=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'p03-mv3-'));let ctx;
 try{
  ctx=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,args:['--headless=new','--disable-extensions-except='+EXT,'--load-extension='+EXT]});
  await ctx.route('http**/*',r=>new URL(r.request().url()).origin==='https://topstepx.com'?r.fulfill({status:200,contentType:'text/html',body:fake}):r.abort());
  const chart=await ctx.newPage();await chart.goto('https://topstepx.com/');
  await chart.waitForFunction(()=>document.querySelector('iframe')?.contentWindow?.tradingViewApi);
  const panel=await ctx.newPage();const errors=[];panel.on('pageerror',e=>errors.push(String(e)));
  await panel.goto('chrome-extension://'+extId+'/panel.html');
  const id=await panel.evaluate(async()=> (await chrome.tabs.query({url:'https://topstepx.com/*'}))[0].id);
  await panel.goto('chrome-extension://'+extId+'/panel.html#'+id);await panel.reload();
  const probe=await panel.evaluate(async id=>{
   const req={registry:null,payload:null,pending:false};
   const inspect=x=>{const r=typeof x==='string'?JSON.parse(x):x;return {hasRegistry:Object.prototype.hasOwnProperty.call(r,'registry'),registryNull:r.registry===null,payloadNull:r.payload===null,pending:r.pending};};
   const send=async x=>(await chrome.scripting.executeScript({target:{tabId:id},world:'MAIN',func:inspect,args:[x]}))[0].result;
   return {raw:await send(req),encoded:await send(JSON.stringify(req))};
  },id);
  console.log('[MOCK-BROWSER] P03 argument probe',JSON.stringify(probe));
  a.deepEqual(probe.encoded,{hasRegistry:true,registryNull:true,payloadNull:true,pending:false});
  a.equal(await panel.locator('#anchor').inputValue(),'');
  await panel.locator('#practice').check();await panel.locator('#inspect').click();
  await panel.waitForFunction(()=>document.querySelector('#result').textContent.includes('"status"'));
  const r=JSON.parse(await panel.locator('#result').innerText());a.equal(r.status,'READY',JSON.stringify(r));a.equal(r.count,2);a.match(r.baselineDigest,/^[a-f0-9]{64}$/);
  const storage=()=>panel.evaluate(async()=> (await chrome.storage.local.get('p03OwnershipV1')).p03OwnershipV1);
  const saved=await storage();a.equal(saved.pending,false);a.equal(saved.tabId,id);a.deepEqual(saved.registry.entries,[]);a.equal(saved.registry.baseline,r.baselineDigest);
  const read=()=>chart.evaluate(()=>{const w=document.querySelector('iframe').contentWindow;return {mutations:w.__mutations,reads:w.__reads};});
  const before=await read();a.equal(before.mutations,0);a.ok(before.reads>0);
  await panel.locator('#inspect').click();await panel.waitForFunction(()=>!document.querySelector('#inspect').disabled);
  a.equal(JSON.parse(await panel.locator('#result').innerText()).status,'READY');a.deepEqual(await storage(),saved);
  a.equal((await read()).mutations,0);a.deepEqual(errors,[]);
  console.log('[MOCK-BROWSER] P03 initial and repeat Inspect passed; no mutations');
 }finally{if(ctx)await ctx.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
