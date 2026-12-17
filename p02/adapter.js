async function runP02(request, winArg) {
  'use strict';
  const w=winArg||window, report={version:'0.2.2',symbol:'MNQH27',tests:{},status:'STOPPED'};
  const fail=code=>{const e=new Error(code);e.p02=true;throw e;};
  const require=(ok,code)=>{if(!ok)fail(code);};
  const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(id);
  const validPrice=p=>typeof p==='number'&&Number.isFinite(p)&&p>0&&p<=1000000&&Number.isInteger(p*4);
  const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  const sorted=arr=>[...arr].sort();
  let phase='preflight', owned=null, baseline=null, ctx=null;
  const check=(key,data=true)=>{report.tests[key]=data;};
  const identity=()=>{
    require(w.top===w&&w.location.origin==='https://topstepx.com','HOST_OR_CONTEXT');
    const frames=Array.from(w.document.querySelectorAll('iframe')).filter(f=>f.id.startsWith('tradingview_'));
    require(frames.length===1,'AMBIGUOUS_IFRAME');
    const frame=frames[0], src=String(frame.src);
    require(src.startsWith('blob:')&&new URL(src.slice(5)).origin==='https://topstepx.com','FRAME_ORIGIN');
    const cw=frame.contentWindow, doc=cw.document, api=cw.tradingViewApi;
    require(api&&typeof api.chartsCount==='function'&&typeof api.activeChartIndex==='function'&&typeof api.activeChart==='function','API_MISSING');
    require(api.chartsCount()===1&&api.activeChartIndex()===0,'AMBIGUOUS_CHART');
    const chart=api.activeChart();
    require(chart&&['symbol','getAllShapes','getShapeById','createShape','removeEntity'].every(k=>typeof chart[k]==='function'),'CHART_METHOD_MISSING');
    require(chart.symbol()==='MNQH27','EXACT_CONTRACT_MISMATCH');
    if(ctx)require(frame===ctx.frame&&doc===ctx.doc&&api===ctx.api&&chart===ctx.chart&&src===ctx.src,'CHART_IDENTITY_CHANGED');
    return {frame,doc,api,chart,src};
  };
  const ids=()=>{
    const rows=identity().chart.getAllShapes();
    require(Array.isArray(rows)&&rows.every(r=>r&&validId(r.id)),'DRAWING_IDS_UNAVAILABLE');
    const a=sorted(rows.map(r=>r.id));
    require(new Set(a).size===a.length,'DUPLICATE_PLATFORM_IDS');
    return a;
  };
  const expected=extra=>sorted(extra?[...baseline,extra]:baseline);
  const exact=extra=>{
    const actual=ids(),want=expected(extra);
    report.lastSetCheck={actualCount:actual.length,expectedCount:want.length,originalIdsPresent:baseline.every(id=>actual.includes(id)),expectedIdPresent:extra?actual.includes(extra):null};
    require(same(actual,want),'DRAWING_SET_CHANGED');
  };
  const fingerprint=async a=>{
    const bytes=new TextEncoder().encode(JSON.stringify(a));
    const hash=await w.crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  };
  const normalizeColor=v=>{
    if(typeof v!=='string')return null;
    const s=v.trim().toLowerCase();
    if(/^#[0-9a-f]{6}$/.test(s))return s;
    const m=/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*1(?:\.0+)?)?\s*\)$/.exec(s);
    return m&&m.slice(1,4).every(x=>Number(x)<=255)?'#'+m.slice(1,4).map(x=>Number(x).toString(16).padStart(2,'0')).join(''):null;
  };
  const verify=(spec,full=true)=>{
    require(owned&&validId(owned.id)&&!baseline.includes(owned.id),'NO_OWNERSHIP');
    exact(owned.id);
    const shape=identity().chart.getShapeById(owned.id);
    require(shape&&['getProperties','getPoints','setPoints','setProperties'].every(k=>typeof shape[k]==='function'),'OWNED_SHAPE_API_MISSING');
    const props=shape.getProperties(),points=shape.getPoints();
    const has=(o,k)=>!!o&&Object.prototype.hasOwnProperty.call(o,k);
    const safeNumber=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
    const fields=['text','linecolor','linewidth','linestyle','showLabel','textcolor'];
    report.lastReadback={
      expected:{price:spec.price,text:spec.text,color:spec.color,width:spec.width,style:spec.style},
      propertyType:props===null?'null':typeof props,
      fields:Object.fromEntries(fields.map(k=>[k,{present:has(props,k),type:typeof (props&&props[k])}])),
      nestedKnownContainers:['linetoolhorizontalline','overrides','properties'].filter(k=>has(props,k)),
      labelMatches:!!props&&props.text===spec.text,
      pointsArray:Array.isArray(points),
      pointCount:Array.isArray(points)?points.length:null,
      price:Array.isArray(points)&&points[0]?safeNumber(points[0].price):null,
      color:props?normalizeColor(props.linecolor):null,
      width:props?safeNumber(props.linewidth):null,
      style:props?safeNumber(props.linestyle):null,
      showLabel:props&&typeof props.showLabel==='boolean'?props.showLabel:null,
      labelVisibility:props&&typeof props==='object'&&!('showLabel' in props)?'VISUAL_CONFIRMATION_REQUIRED':props&&props.showLabel===true?'READBACK_TRUE':'UNEXPECTED_READBACK'
    };
    require(props&&props.text===spec.text,'OWNERSHIP_LABEL_MISMATCH');
    require(Array.isArray(points)&&points.length===1&&points[0].price===spec.price,'PRICE_READBACK_MISMATCH');
    if(full){
      require(normalizeColor(props.linecolor)===spec.color&&props.linewidth===spec.width&&props.linestyle===spec.style,'STYLE_READBACK_MISMATCH');
      // Observed TT v33 returns the exact text but omits showLabel entirely.
      // Absence is not proof of visibility; a present false or malformed value still stops.
      require(!('showLabel' in props)||props.showLabel===true,'LABEL_VISIBILITY_READBACK_MISMATCH');
      if(!('showLabel' in props))report.visualLabelConfirmationRequired=true;
    }
    return shape;
  };
  const createOnce=async spec=>{
    if(owned){verify(spec);return owned.id;}
    exact(null);
    const chart=identity().chart;
    const id=await chart.createShape({time:spec.time,price:spec.price},{
      shape:'horizontal_line',text:spec.text,overrides:{text:spec.text,linecolor:spec.color,textcolor:spec.color,linewidth:spec.width,linestyle:spec.style,showLabel:true},
      lock:true,disableSelection:true,disableSave:true,disableUndo:true
    });
    report.createReturn={type:typeof id,validId:validId(id),collidesWithBaseline:validId(id)&&baseline.includes(id)};
    require(validId(id)&&!baseline.includes(id),'CREATE_ID_UNVERIFIED');
    owned={id};report.possibleTestId=id;
    exact(id);report.lastCreatedIdConfirmed=true;verify(spec);
    return id;
  };
  const remove=async spec=>{
    verify(spec);
    await identity().chart.removeEntity(owned.id);
    exact(null);
    owned=null;
  };
  try{
    require(request&&['preflight','lifecycle','reload'].includes(request.mode)&&request.practiceConfirmed===true,'PRACTICE_CONFIRMATION_REQUIRED');
    ctx=identity();report.iframeId=ctx.frame.id;
    check('P02-08_exact_contract',{symbol:'MNQH27',charts:1,index:0});
    baseline=ids();report.observedCount=baseline.length;
    if(request.mode==='preflight'){
      require(baseline.length===77,'EXPECTED_77_DRAWINGS');
      report.baselineDigest=await fingerprint(baseline);exact(null);
      report.status='PREFLIGHT_READY';return report;
    }
    if(request.mode==='reload'){
      phase='reload_read_only';
      const receipt=request.receipt;
      require(receipt&&receipt.status==='RELOAD_REQUIRED'&&receipt.symbol==='MNQH27'&&validId(receipt.reloadId)&&/^[0-9a-f]{64}$/.test(receipt.baselineDigest),'INVALID_RELOAD_RECEIPT');
      const digest=await fingerprint(baseline);
      exact(null);
      const sameBaseline=baseline.length===77&&digest===receipt.baselineDigest;
      const absent=!baseline.includes(receipt.reloadId);
      check('P02-09_reload',{testIdAbsent:absent,baselineCount:baseline.length,baselineFingerprintMatches:sameBaseline,mutations:0});
      require(absent&&sameBaseline,'RELOAD_NOT_PROVEN');
      report.status='RELOAD_CHECK_PASSED';return report;
    }
    require(request.leaveReloadLine===true,'RELOAD_LINE_CONFIRMATION_REQUIRED');
    require(baseline.length===77,'EXPECTED_77_DRAWINGS');
    require(validPrice(request.price)&&validPrice(request.updatedPrice)&&request.price!==request.updatedPrice,'INVALID_TEST_PRICES');
    report.baselineDigest=await fingerprint(baseline);exact(null);
    require(typeof request.preflightDigest==='string'&&request.preflightDigest===report.baselineDigest,'PREFLIGHT_BASELINE_CHANGED');
    const marker='ASSISTANT P02 '+w.crypto.randomUUID();
    report.marker=marker;
    const time=Math.floor(Date.now()/1000);
    const initial={time,price:request.price,text:marker+' INITIAL',color:'#00aaff',width:2,style:0};
    const priceUpdate={...initial,price:request.updatedPrice};
    const updated={...priceUpdate,text:marker+' UPDATED',color:'#ff8800',width:3,style:2};
    phase='create';
    const id=await createOnce(initial);
    check('P02-01_create',{id,shape:'horizontal_line'});
    check('P02-02_readback',{price:initial.price,label:initial.text,color:initial.color,width:initial.width,style:initial.style,labelVisibility:report.lastReadback.labelVisibility});
    phase='update_price';
    const shape=verify(initial);
    await shape.setPoints([{time:initial.time,price:priceUpdate.price}]);
    verify(priceUpdate);check('P02-03_price_update',{price:priceUpdate.price});
    phase='update_style';
    const shape2=verify(priceUpdate);
    await shape2.setProperties({text:updated.text,linecolor:updated.color,textcolor:updated.color,linewidth:updated.width,linestyle:updated.style,showLabel:true});
    verify(updated);check('P02-04_style_update',{label:updated.text,color:updated.color,width:updated.width,style:updated.style,labelVisibility:report.lastReadback.labelVisibility});
    phase='duplicate';
    require(await createOnce(updated)===id,'DUPLICATE_ID_CHANGED');
    check('P02-05_duplicate',{sameId:true,count:ids().length});
    phase='remove';
    await remove(updated);
    check('P02-06_remove',{idAbsent:!ids().includes(id)});
    check('P02-07_ownership',{originalIdsUnchanged:true,count:ids().length});
    phase='reload_line';
    const reloadSpec={...updated,text:marker+' RELOAD'};
    const reloadId=await createOnce(reloadSpec);
    report.reloadId=reloadId;report.reloadLabel=reloadSpec.text;report.reloadPrice=reloadSpec.price;
    check('reload_line_prepared',{count:ids().length,originalIdsUnchanged:true,disableSaveRequested:true});
    report.status='RELOAD_REQUIRED';return report;
  }catch(e){
    report.phase=phase;report.error=e&&e.p02?e.message:'PLATFORM_CALL_FAILED';
    report.cleanup='No automatic recovery mutation. If a labelled test line remains, stop and inspect visually.';
    return report;
  }
}
if(typeof module!=='undefined'&&module.exports)module.exports={runP02};
