'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{webcrypto,createHash}=require('node:crypto');
const {runP02}=require('../p02/adapter');
const fixture=(opts={})=>{
  const user=Array.from({length:77},(_,i)=>'user'+i),shapes=new Map(user.map(id=>[id,null])),calls=[];
  let symbol=opts.symbol||'MNQH27',counter=0;
  const chart={
    symbol:()=>symbol,
    getAllShapes:()=>[...shapes.keys()].map(id=>({id})),
    createShape:async(point,o)=>{calls.push('create');const id=opts.collision?'user0':'ours'+(++counter);if(opts.collision)return id;
      let p={...point},props={...o.overrides};if(opts.noMarker)props.text='missing';
      shapes.set(id,{getPoints:()=>[{...p}],getProperties:()=>{const out={...props};if(opts.omitVisibility)delete out.showLabel;if(opts.falseVisibility)out.showLabel=false;if(opts.invalidVisibility)out.showLabel='true';if(opts.badStyle)out.linewidth=99;return out;},setPoints:async a=>{calls.push('points');p={...a[0]};if(opts.switchOnUpdate)symbol='MNQM27';},setProperties:async a=>{calls.push('style');Object.assign(props,a);}});return id;},
    getShapeById:id=>{assert.ok(!user.includes(id),'never read user shape');return shapes.get(id);},
    removeEntity:async id=>{assert.ok(!user.includes(id),'never remove user shape');calls.push('remove');shapes.delete(id);}
  };
  const api={chartsCount:()=>opts.charts||1,activeChartIndex:()=>0,activeChart:()=>chart};
  const frame={id:'tradingview_fixture',src:'blob:https://topstepx.com/fixture',contentWindow:{document:{},tradingViewApi:api}};
  const w={location:{origin:'https://topstepx.com'},document:{querySelectorAll:()=>[frame]},crypto:webcrypto};w.top=w;
  return {w,shapes,calls,user};
};
const preflightDigest=createHash('sha256').update(JSON.stringify(Array.from({length:77},(_,i)=>'user'+i).sort())).digest('hex');
const req={mode:'lifecycle',practiceConfirmed:true,leaveReloadLine:true,preflightDigest,price:20000,updatedPrice:20010};
test('P02 serialized MAIN function: lifecycle, no duplicate, only own IDs, then read-only reload',async()=>{
 const f=fixture();const injected=Function('return ('+runP02.toString()+')')();
 const r=await injected(req,f.w);assert.equal(r.status,'RELOAD_REQUIRED',JSON.stringify(r));
 assert.deepEqual(f.calls,['create','points','style','remove','create']);
 assert.equal(f.shapes.size,78);assert.ok(f.user.every(id=>f.shapes.has(id)));
 f.shapes.delete(r.reloadId);const n=f.calls.length;
 const reload=await injected({mode:'reload',practiceConfirmed:true,receipt:r},f.w);
 assert.equal(reload.status,'RELOAD_CHECK_PASSED');assert.equal(f.calls.length,n);
});
test('wrong exact contract, multi-chart, missing confirmation, invalid tick and changed baseline block mutation',async()=>{
 for(const [opts,request,remove] of [[{symbol:'MNQZ26'},req,false],[{charts:2},req,false],[{}, {...req,practiceConfirmed:false},false],[{}, {...req,price:20000.1},false],[{},req,true]]){
 const f=fixture(opts);if(remove)f.shapes.delete('user0');const r=await runP02(request,f.w);assert.equal(r.status,'STOPPED');assert.deepEqual(f.calls,[]);
 }
});
test('collision, missing marker and identity switch never cause a recovery mutation',async()=>{
 for(const opts of [{collision:true},{noMarker:true},{switchOnUpdate:true}]){
 const f=fixture(opts);const r=await runP02(req,f.w);assert.equal(r.status,'STOPPED');assert.ok(!f.calls.includes('remove'));assert.ok(!f.calls.includes('style'));assert.ok(f.user.every(id=>f.shapes.has(id)));
 }
});
test('reload surviving line and replaced user ID fail without mutation',async()=>{
 const f=fixture();const r=await runP02(req,f.w);const n=f.calls.length;
 assert.equal((await runP02({mode:'reload',practiceConfirmed:true,receipt:r},f.w)).status,'STOPPED');
 f.shapes.delete(r.reloadId);f.shapes.delete('user0');f.shapes.set('replacement',null);
 assert.equal((await runP02({mode:'reload',practiceConfirmed:true,receipt:r},f.w)).status,'STOPPED');assert.equal(f.calls.length,n);
});
test('P02 static permission and forbidden surface checks',()=>{
 const m=JSON.parse(fs.readFileSync(require.resolve('../p02/manifest.json'),'utf8'));
 assert.deepEqual(m.permissions,['scripting']);assert.deepEqual(m.host_permissions,['https://topstepx.com/*']);assert.equal(m.background,undefined);assert.equal(m.content_scripts,undefined);
 const src=['adapter.js','popup.js'].map(n=>fs.readFileSync(require.resolve('../p02/'+n),'utf8')).join('\n');
 for(const re of [/\bfetch\s*\(/,/XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|document\.cookie|placeOrder|cancelOrder|modifyOrder|setPositionBrackets|removeAllShapes|projectx|userapi\.topstepx/i])assert.ok(!re.test(src),String(re));
});

test('read-only preflight checks 77 without mutation',async()=>{
 const f=fixture();const r=await runP02({mode:'preflight',practiceConfirmed:true},f.w);
 assert.equal(r.status,'PREFLIGHT_READY');assert.equal(r.observedCount,77);assert.deepEqual(f.calls,[]);
 f.shapes.delete('user0');assert.equal((await runP02({mode:'preflight',practiceConfirmed:true},f.w)).status,'STOPPED');assert.deepEqual(f.calls,[]);
});
test('failed ownership readback reports only bounded evidence and stops',async()=>{
 const f=fixture({noMarker:true});const r=await runP02(req,f.w);
 assert.equal(r.error,'OWNERSHIP_LABEL_MISMATCH');assert.equal(r.lastCreatedIdConfirmed,true);assert.equal(r.lastReadback.labelMatches,false);
 assert.equal(r.lastReadback.price,req.price);assert.deepEqual(f.calls,['create']);assert.ok(f.user.every(id=>f.shapes.has(id)));
 assert.ok(!JSON.stringify(r).includes('"missing"'));
});

test('observed missing showLabel permits lifecycle with explicit visual confirmation requirement',async()=>{
 const f=fixture({omitVisibility:true});const r=await runP02(req,f.w);
 assert.equal(r.status,'RELOAD_REQUIRED',JSON.stringify(r));
 assert.equal(r.visualLabelConfirmationRequired,true);
 assert.equal(r.tests['P02-02_readback'].labelVisibility,'VISUAL_CONFIRMATION_REQUIRED');
 assert.equal(r.tests['P02-04_style_update'].labelVisibility,'VISUAL_CONFIRMATION_REQUIRED');
 assert.deepEqual(f.calls,['create','points','style','remove','create']);
 assert.ok(f.user.every(id=>f.shapes.has(id)));
});
test('false or malformed visibility and incorrect style still stop before updates or removal',async()=>{
 for(const opts of [{falseVisibility:true},{invalidVisibility:true},{badStyle:true}]){
  const f=fixture(opts);const r=await runP02(req,f.w);
  assert.equal(r.status,'STOPPED');assert.deepEqual(f.calls,['create']);assert.ok(f.user.every(id=>f.shapes.has(id)));
 }
});
test('same count but changed preflight baseline prevents all mutations',async()=>{
 const f=fixture();f.shapes.delete('user0');f.shapes.set('replacement',null);
 const r=await runP02(req,f.w);assert.equal(r.error,'PREFLIGHT_BASELINE_CHANGED');assert.deepEqual(f.calls,[]);
});
