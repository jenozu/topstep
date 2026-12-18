/* P04 MOCK ONLY: mechanically derived from pinned P03 adapter; no extension entry point. */
'use strict';
async function runP04Mock(wire, winArg, clock, guard) {
  if (!winArg || typeof clock !== 'function') return {status:'STOPPED',error:'MOCK_ONLY',attempted:false};
  const w=winArg, now=clock;
  let req, attempted=false, ctx, expected, visual=false;
  const fail=code=>{const e=new Error(code);e.safeCode=true;throw e;};
  const check=(ok,code)=>{if(!ok)fail(code);};
  const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===k.split(' ').sort().join('|');
  const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.:/-]{1,160}$/.test(x);
  const entity=x=>id(x)&&x.length<=128&&!x.includes('/');
  const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
  const token=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
  const label=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9 ._:/()+-]{0,59}$/.test(x);
  const price=x=>typeof x==='number'&&x>0&&x<=1000000&&Number.isSafeInteger(x*4);
  const cats=['prior-day','london','overnight','premarket','support','resistance','liquidity'];
  const color=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/.test(x);
  const width=x=>Number.isInteger(x)&&x>=1&&x<=4;
  const style=x=>[0,1,2].includes(x);
  const sort=a=>[...a].sort();
  const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  const digest=async a=>Array.from(new Uint8Array(await w.crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(a)))),b=>b.toString(16).padStart(2,'0')).join('');
  function locate(){
    check(w.top===w&&w.location.origin==='https://topstepx.com','HOST_OR_CONTEXT');
    const frames=Array.from(w.document.querySelectorAll('iframe')).filter(f=>f.id.startsWith('tradingview_'));
    check(frames.length===1,'AMBIGUOUS_IFRAME');
    const frame=frames[0],src=String(frame.src),cw=frame.contentWindow;
    check(src.startsWith('blob:')&&new URL(src.slice(5)).origin==='https://topstepx.com','FRAME_ORIGIN');
    const doc=cw.document,api=cw.tradingViewApi;
    check(api&&['chartsCount','activeChartIndex','activeChart'].every(k=>typeof api[k]==='function'),'API_MISSING');
    check(api.chartsCount()===1&&api.activeChartIndex()===0,'AMBIGUOUS_CHART');
    const chart=api.activeChart();
    check(chart&&['symbol','getAllShapes','getShapeById','createShape','removeEntity'].every(k=>typeof chart[k]==='function'),'CHART_METHOD_MISSING');
    check(chart.symbol()===req.expectedContract,'EXACT_CONTRACT_MISMATCH');
    if(ctx)check(frame===ctx.frame&&src===ctx.src&&doc===ctx.doc&&api===ctx.api&&chart===ctx.chart,'CHART_IDENTITY_CHANGED');
    return {frame,src,doc,api,chart};
  }
  function ids(){
    const rows=locate().chart.getAllShapes();
    check(Array.isArray(rows)&&rows.every(r=>r&&entity(r.id)),'DRAWING_IDS_UNAVAILABLE');
    const a=sort(rows.map(r=>r.id));
    check(new Set(a).size===a.length,'DUPLICATE_PLATFORM_IDS');return a;
  }
  function exact(){check(same(ids(),expected),'DRAWING_SET_CHANGED');}
  function normalize(v){
    if(typeof v!=='string')return null;
    const s=v.trim().toLowerCase();if(color(s))return s;
    const m=/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*1(?:\.0+)?)?\s*\)$/.exec(s);
    return m&&m.slice(1,4).every(x=>Number(x)<=255)?'#'+m.slice(1,4).map(x=>Number(x).toString(16).padStart(2,'0')).join(''):null;
  }
  const prefix=e=>'ASSISTANT P03 '+e.token+' | ';
  function read(e){
    exact();check(expected.includes(e.entity),'OWNED_ID_MISSING');
    const shape=locate().chart.getShapeById(e.entity);
    check(shape&&['getProperties','getPoints','setPoints','setProperties'].every(k=>typeof shape[k]==='function'),'OWNED_SHAPE_API_MISSING');
    const p=shape.getProperties(),pts=shape.getPoints(),mark=prefix(e);
    check(p&&typeof p.text==='string'&&p.text.startsWith(mark)&&label(p.text.slice(mark.length)),'OWNERSHIP_MARKER_MISMATCH');
    check(Array.isArray(pts)&&pts.length===1&&price(pts[0].price),'PRICE_READBACK_INVALID');
    check(color(normalize(p.linecolor))&&width(p.linewidth)&&style(p.linestyle),'STYLE_READBACK_INVALID');
    check(!('showLabel' in p)||p.showLabel===true,'LABEL_VISIBILITY_INVALID');
    if(!('showLabel' in p))visual=true;
    return {shape,price:pts[0].price,label:p.text.slice(mark.length),color:normalize(p.linecolor),width:p.linewidth,style:p.linestyle};
  }
  const equal=(a,b)=>['price','label','color','width','style'].every(k=>a[k]===b[k]);
  const props=(e,d)=>({text:prefix(e)+d.label,linecolor:d.color,textcolor:d.color,linewidth:d.width,linestyle:d.style,showLabel:true});
  function validRegistry(r){
    check(keys(r,'version generation baseline entries')&&r.version===1&&hash(r.generation)&&hash(r.baseline)&&Array.isArray(r.entries)&&r.entries.length<=100,'INVALID_REGISTRY');
    for(const e of r.entries)check(keys(e,'id entity token')&&id(e.id)&&entity(e.entity)&&token(e.token),'INVALID_REGISTRY_ENTRY');
    for(const k of ['id','entity','token'])check(new Set(r.entries.map(e=>e[k])).size===r.entries.length,'REGISTRY_COLLISION');
  }
  function fresh(p){
    const t=now();
    check(Number.isSafeInteger(t)&&p.issuedAt<=t&&t<p.expiresAt,'STALE_OR_FUTURE_PAYLOAD');
  }
  function validate(p){
    check(keys(p,'version source contract issuedAt expiresAt lines')&&p.version===1&&p.source==='synthetic'&&p.contract===req.expectedContract,'INVALID_PAYLOAD');
    check(Number.isSafeInteger(p.issuedAt)&&Number.isSafeInteger(p.expiresAt)&&p.expiresAt>p.issuedAt&&p.expiresAt-p.issuedAt<=300000,'INVALID_LEASE');
    fresh(p);
    check(Array.isArray(p.lines)&&p.lines.length<=100,'INVALID_LINES');
    const seen=new Set();
    for(const d of p.lines){
      check(keys(d,'id category label price color width style')&&id(d.id)&&cats.includes(d.category)&&label(d.label)&&price(d.price)&&color(d.color)&&width(d.width)&&style(d.style),'INVALID_LINE');
      check(!seen.has(d.id),'DUPLICATE_CANONICAL_ID');seen.add(d.id);
    }
    check(Array.isArray(req.categories)&&new Set(req.categories).size===req.categories.length&&req.categories.every(c=>cats.includes(c)),'INVALID_CATEGORIES');
    return p.lines.filter(d=>req.categories.includes(d.category));
  }
  try{
    // Preserve explicit null through the Chrome extension argument boundary.
    check(typeof wire==='string','INVALID_REQUEST_TRANSPORT');
    try{req=JSON.parse(wire);}catch(_){fail('INVALID_REQUEST_TRANSPORT');}
    check(req&&req.practiceConfirmed===true&&['inspect','apply','refresh','restore','clear'].includes(req.mode),'PRACTICE_CONFIRMATION_REQUIRED');
    check(typeof req.expectedContract==='string'&&/^MNQ[HMUZ]\d{2}$/.test(req.expectedContract),'INVALID_EXPECTED_CONTRACT');
    const r=req.registry;
    if(r!==null)validRegistry(r);
    check(typeof req.pending==='boolean','INVALID_PENDING');
    const desired=['apply','refresh','restore'].includes(req.mode)?validate(req.payload):[];
    ctx=locate();expected=ids();
    const generation=await digest([ctx.frame.id,ctx.src,req.expectedContract,0]);exact();
    if(!r){
      check(req.mode==='inspect'&&!req.pending,'PREFLIGHT_REQUIRED');
      const baseline=await digest(expected);exact();
      return {status:'READY',registry:{version:1,generation,baseline,entries:[]},count:expected.length};
    }
    const changed=generation!==r.generation;
    let entries=r.entries.map(e=>({...e}));
    if(changed){
      // P02 proved disableSave reload disappearance; never adopt surviving IDs or scan labels.
      check(entries.every(e=>!expected.includes(e.entity)),'RELOAD_OWNED_ID_SURVIVED');
      const baseline=await digest(expected);exact();
      check(baseline===r.baseline,'RELOAD_BASELINE_MISMATCH');
      if(req.mode==='inspect')return {status:'RESTORE_REQUIRED',count:expected.length};
      check(req.mode==='restore'||req.mode==='clear','EXPLICIT_RESTORE_REQUIRED');
      entries=[];
    }else{
      check(!req.pending,'UNCERTAIN_TRANSACTION_RELOAD_REQUIRED');
      check(req.mode!=='restore','RESTORE_REQUIRES_RELOAD');
      check(entries.every(e=>expected.includes(e.entity)),'OWNED_ID_MISSING_RELOAD_REQUIRED');
      const base=expected.filter(x=>!entries.some(e=>e.entity===x));
      const baseline=await digest(base);exact();
      check(baseline===r.baseline,'BASELINE_CHANGED');
      for(const e of entries)read(e);
      if(req.mode==='inspect')return {status:'READY',count:expected.length,owned:entries.length,visual};
    }
    // Restart proof is an in-memory projection of already verified owned final IDs.
    // Validate it within this same chart transaction before any mutation.
    if(req.finalProof!==undefined){
      check(Array.isArray(req.finalProof)&&req.finalProof.length<=100,'INVALID_FINAL_PROOF');
      for(const f of req.finalProof){
        const e=entries.find(x=>x.id===f.id);
        if(e){
          check(keys(f,'id price')&&price(f.price)&&read(e).price===f.price,'FINAL_CONSISTENCY_UNPROVEN');
        }else{
          // Explicit Restore on a new chart generation cannot read the old entity.
          // The controller has already matched this final ID/price against its
          // metadata-only journal; bind the remaining proof to the fresh signed
          // payload rather than accepting a missing or invented final.
          const fresh=desired.find(d=>d.id===f.id);
          check(req.mode==='restore'&&keys(f,'id price')&&price(f.price)&&fresh&&fresh.price===f.price,'FINAL_CONSISTENCY_UNPROVEN');
        }
      }
    }
    const counts={created:0,updated:0,removed:0,unchanged:0};
    const tick=()=>{exact();check(guard===undefined||guard()===true,'AUTHORITY_CHANGED');if(req.mode!=='clear')fresh(req.payload);};
    // Validate all inputs and verify all ownership before any mutation. Fail immediately
    // on any unexpected delta, leaving the extension's durable pending journal intact.
    for(const d of desired){
      tick();let e=entries.find(e=>e.id===d.id);
      if(!e){
        e={id:d.id,token:w.crypto.randomUUID()};
        check(token(e.token)&&!entries.some(x=>x.token===e.token),'TOKEN_INVALID');
        const p=props(e,d);
        attempted=true;
        const returned=await locate().chart.createShape({time:Math.floor(now()/1000),price:d.price},{
          shape:'horizontal_line',text:p.text,overrides:p,lock:true,disableSelection:true,disableSave:true,disableUndo:true});
        check(entity(returned)&&!expected.includes(returned),'CREATE_ID_UNVERIFIED');
        e.entity=returned;expected=sort([...expected,returned]);exact();
        check(equal(read(e),d),'CREATE_READBACK_MISMATCH');
        entries.push(e);counts.created++;
      }else{
        let old=read(e);
        if(equal(old,d)){counts.unchanged++;continue;}
        if(old.price!==d.price){
          tick();attempted=true;
          await old.shape.setPoints([{time:Math.floor(now()/1000),price:d.price}]);
          check(equal(read(e),{...old,price:d.price}),'PRICE_UPDATE_READBACK_MISMATCH');
        }
        old=read(e);
        if(!equal(old,d)){
          tick();attempted=true;await old.shape.setProperties(props(e,d));
          check(equal(read(e),d),'STYLE_UPDATE_READBACK_MISMATCH');
        }
        counts.updated++;
      }
    }
    for(const e of [...entries]){
      if(desired.some(d=>d.id===e.id))continue;
      tick();read(e);const target=locate().chart;tick();attempted=true;
      await target.removeEntity(e.entity);
      expected=expected.filter(x=>x!==e.entity);exact();
      entries=entries.filter(x=>x!==e);counts.removed++;
    }
    tick();
    for(const e of entries)check(equal(read(e),desired.find(d=>d.id===e.id)),'FINAL_READBACK_MISMATCH');
    return {status:'SYNCED',registry:{version:1,generation,baseline:r.baseline,entries},counts,count:expected.length,visual};
  }catch(e){return {status:'STOPPED',error:e&&e.safeCode?e.message:'PLATFORM_CALL_FAILED',attempted};}
}
if(typeof module!=='undefined')module.exports={runP04Mock};
