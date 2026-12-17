/* Synthetic chart only. No extension, injection, network or platform access. */
'use strict';
const LF = (() => {
  const id = /^[A-Za-z0-9:_./-]{1,160}$/;
  const label = /^[A-Za-z0-9][A-Za-z0-9 ._:/()+-]{0,99}$/;
  const keys = (v, expected) => v !== null && typeof v === 'object' &&
    !Array.isArray(v) && Object.keys(v).sort().join('|') === expected.split(' ').sort().join('|');
  const check = (ok, msg) => { if (!ok) throw new Error(msg); };
  const timestamp = s => {
    check(typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(s), 'UTC time required');
    const n = Date.parse(s); check(Number.isFinite(n), 'Invalid time'); return n;
  };
  const categories = ['prior day','overnight','premarket','liquidity','structure','confirmation','entry','stop','target','other'];
  function style(text) {
    const rules = [
      [/^(PDH|PDL)\b/i,'prior day','#D4AF37',false],
      [/^(LOH|LOL|ONH|ONL)\b/i,'overnight','#9B59B6',false],
      [/^(PMH|PML)\b/i,'premarket','#3498DB',false],
      [/^(LIQUIDITY|BSL|SSL)\b/i,'liquidity','#D4AF37',false],
      [/^(BOS|MSS|CHOCH|STRUCTURE|INVALIDATION)\b/i,'structure','#95A5A6',false],
      [/^CONFIRMATION\b/i,'confirmation','#95A5A6',true],
      [/^ENTRY\b/i,'entry','#F39C12',false],
      [/^(SL|STOP)\b/i,'stop','#E74C3C',true],
      [/^(TP[1-4]?|TARGET)\b/i,'target','#2ECC71',true]
    ];
    const r = rules.find(x => x[0].test(text));
    return r ? {category:r[1], color:r[2], dashed:r[3]} : {category:'other',color:'#95A5A6',dashed:false};
  }
  const identity = ['symbol','contract_id','contract_name','rollover_id','trading_date','source'];
  function validate(s, chart, now) {
    check(keys(s,'contract_type schema_version snapshot_id session_id sequence revision supersedes_id symbol contract_id contract_name rollover_id trading_date source as_of_utc analysis_at_utc expires_utc lines'), 'Unsupported payload fields');
    check(s.contract_type === 'mnq-live' && s.schema_version === '1.0.0', 'Unsupported version');
    check(s.symbol === 'MNQ' && s.source === 'synthetic' && /^SYNTH:MNQ:/.test(s.contract_id), 'Synthetic MNQ only');
    check(identity.every(k => typeof s[k] === 'string' && s[k] === chart[k]), 'Exact chart identity mismatch');
    check([s.snapshot_id,s.session_id].every(x => typeof x === 'string' && id.test(x)), 'Invalid identity');
    check(Number.isSafeInteger(s.sequence) && s.sequence > 0 && Number.isSafeInteger(s.revision) && s.revision >= 0, 'Invalid revision');
    check(s.revision === 0 ? s.supersedes_id === null : typeof s.supersedes_id === 'string' && id.test(s.supersedes_id), 'Invalid supersedes');
    const a = timestamp(s.as_of_utc), p = timestamp(s.analysis_at_utc), e = timestamp(s.expires_utc);
    check(Number.isFinite(now) && a <= p && p <= now && now <= e && e-a <= 300000, 'Stale or future snapshot');
    check(Array.isArray(s.lines) && s.lines.length <= 200, 'Invalid lines');
    const seen = new Set();
    for (const d of s.lines) {
      check(keys(d,'id label price') && typeof d.id === 'string' && id.test(d.id) &&
        typeof d.label === 'string' && label.test(d.label) && Number.isFinite(d.price) &&
        d.price > 0 && d.price <= 1000000 && Number.isSafeInteger(d.price*4), 'Invalid drawing');
      check(!seen.has(d.id), 'Duplicate drawing ID'); seen.add(d.id);
    }
    return JSON.parse(JSON.stringify(s));
  }
  // Private registry and manual shapes are physically distinct; only the fixture can render them.
  function syntheticChart(meta) {
    const owned = new Map(), manual = new Map([['manual-1',{label:'USER LINE',price:20015,color:'#ffffff'}]]);
    const fixed = Object.freeze({...meta});
    return Object.freeze({
      identity:fixed,
      replace(desired) {
        const ops = {created:0,updated:0,removed:0,unchanged:0};
        for (const [k,v] of desired) {
          const old=owned.get(k);
          if (!old) ops.created++;
          else if (JSON.stringify(old)===JSON.stringify(v)) ops.unchanged++;
          else ops.updated++;
        }
        for (const k of owned.keys()) if (!desired.has(k)) ops.removed++;
        owned.clear(); for (const [k,v] of desired) owned.set(k,Object.freeze({...v}));
        return ops;
      },
      view:()=>({manual:[...manual.values()].map(x=>({...x})),owned:[...owned.values()].map(x=>({...x}))})
    });
  }
  function controller(meta) {
    const chart=syntheticChart(meta);
    let enabled=false, latest=null, status='Disabled', selected=new Set(categories), suppressed=false, rejected=false;
    function clear(reason='Cleared') { chart.replace(new Map()); status=reason; }
    function render(now) {
      if (!enabled || suppressed || rejected || !latest) return {created:0,updated:0,removed:0,unchanged:0};
      try { validate(latest, chart.identity, now); }
      catch(e) { rejected=true; clear(e.message); throw e; }
      const desired=new Map(latest.lines.map(d=>[d.id,{...d,...style(d.label),label:'ASSISTANT REF | '+d.label}]).filter(([,d])=>selected.has(d.category)));
      const ops=chart.replace(desired); status='Synthetic synchronized'; return ops;
    }
    return Object.freeze({
      enable(v) { enabled=v===true; if (!enabled) clear('Disabled'); else status='Enabled — apply or refresh'; },
      categories(v) { check(Array.isArray(v)&&v.every(x=>categories.includes(x)), 'Invalid categories'); selected=new Set(v); clear('Categories changed — refresh'); },
      apply(raw,now) {
        check(enabled,'Disabled');
        try {
          const s=validate(raw,chart.identity,now);
          if (latest) {
            check(s.session_id===latest.session_id,'Session changed — restart fixture');
            if (s.sequence===latest.sequence) check(JSON.stringify(s)===JSON.stringify(latest),'Conflicting duplicate sequence');
            else {
              check(s.sequence>latest.sequence && s.snapshot_id!==latest.snapshot_id && timestamp(s.analysis_at_utc)>=timestamp(latest.analysis_at_utc) && timestamp(s.as_of_utc)>=timestamp(latest.as_of_utc),'Out-of-order snapshot');
              if(s.revision>0) check(s.supersedes_id===latest.snapshot_id && s.revision===latest.revision+1 && timestamp(s.as_of_utc)===timestamp(latest.as_of_utc),'Invalid revision chain');
              else check(timestamp(s.as_of_utc)>timestamp(latest.as_of_utc),'New cutoff required');
            }
          }
          latest=s; suppressed=false; rejected=false; return render(now);
        } catch(e) { rejected=true; clear(e.message); throw e; }
      },
      refresh(now) { check(enabled,'Disabled'); check(!rejected,'Rejected snapshot — apply a valid snapshot first'); suppressed=false; return render(now); },
      expire(now) { if(latest) {try {validate(latest,chart.identity,now);}catch(e){rejected=true;clear(e.message);}} },
      clear() { suppressed=true; clear(); },
      view:()=>({...chart.view(),enabled,status})
    });
  }
  return Object.freeze({controller,validate,style,categories});
})();
if (typeof module !== 'undefined') module.exports = LF;
