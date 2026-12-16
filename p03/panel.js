/* global chrome, runP03, P03 */
'use strict';
const $=id=>document.getElementById(id);
const key='p03OwnershipV1', pref='p03CategoriesV1';
const tabId=/^#\d+$/.test(location.hash)?Number(location.hash.slice(1)):null;
let latest=null,busy=false;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const report=r=>{$('result').textContent=JSON.stringify(r,null,2);};
function selections(){return [...$('categories').querySelectorAll('input:checked')].map(x=>x.value);}
function safeRegistry(r){
  const keys=(o,k)=>o&&typeof o==='object'&&Object.keys(o).sort().join('|')===k.split(' ').sort().join('|');
  const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
  const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.:/-]{1,160}$/.test(x);
  if(!keys(r,'version generation baseline entries')||r.version!==1||!hash(r.generation)||!hash(r.baseline)||!Array.isArray(r.entries)||r.entries.length>100)throw Error('Invalid registry response');
  const entries=r.entries.map(e=>{
    if(!keys(e,'id entity token')||!id(e.id)||!id(e.entity)||e.entity.length>128||e.entity.includes('/')||typeof e.token!=='string'||!uuid.test(e.token))throw Error('Invalid registry entry');
    return {id:e.id,entity:e.entity,token:e.token};
  });
  for(const k of ['id','entity','token'])if(new Set(entries.map(e=>e[k])).size!==entries.length)throw Error('Duplicate registry entry');
  return {version:1,generation:r.generation,baseline:r.baseline,entries};
}
if(tabId===null){
  $('launcher').hidden=false;
  $('open').onclick=async()=>{
    try{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      if(!tab||new URL(tab.url).origin!=='https://topstepx.com')throw Error();
      await chrome.windows.create({url:chrome.runtime.getURL('panel.html')+'#'+tab.id,type:'popup',width:540,height:760});window.close();
    }catch(_){$('launchStatus').textContent='Open your MNQH27 practice chart first.';}
  };
}else{
  $('panel').hidden=false;
  for(const c of P03.categories){
    const l=document.createElement('label'),i=document.createElement('input');i.type='checkbox';i.value=c;i.checked=true;l.append(i,document.createTextNode(' '+c));$('categories').append(l);
  }
  setInterval(()=>{$('lease').textContent=latest?(Date.now()<latest.expiresAt?'Synthetic lease expires '+new Date(latest.expiresAt).toLocaleTimeString():'Expired — clear test lines explicitly.'):'No in-memory test payload. Inspect or Apply explicitly.';},1000);
  chrome.storage.local.get(pref).then(v=>{
    if(Array.isArray(v[pref])&&v[pref].every(c=>P03.categories.includes(c)))
      for(const i of $('categories').querySelectorAll('input'))i.checked=v[pref].includes(i.value);
  }).catch(()=>report({status:'STOPPED',error:'PREFERENCES_READ_FAILED'}));
}
async function act(mode){
  if(busy)return;busy=true;
  for(const b of $('panel').querySelectorAll('button'))b.disabled=true;
  try{
    if(!navigator.locks)throw Error('LOCK_UNAVAILABLE');
    await navigator.locks.request('p03-single-writer',{ifAvailable:true},async lock=>{
      if(!lock)throw Error('ANOTHER_PANEL_ACTIVE');
      const tab=await chrome.tabs.get(tabId);
      if(!tab||new URL(tab.url).origin!=='https://topstepx.com'||!$('practice').checked)throw Error('PRACTICE_CONFIRMATION_REQUIRED');
      const stored=await chrome.storage.local.get(key);
      const present=Object.prototype.hasOwnProperty.call(stored,key);
      const saved=present?stored[key]:null;
      // Only genuine absence permits initialization. Never discard malformed stored ownership.
      if(present&&(!saved||typeof saved!=='object'||Array.isArray(saved)||Object.keys(saved).sort().join('|')!=='pending|registry|tabId'||typeof saved.pending!=='boolean'))throw Error('INVALID_REGISTRY_STORAGE');
      if(present&&saved.tabId!==tabId)throw Error('REGISTRY_BOUND_TO_ORIGINAL_TAB');
      let registry=null;
      if(present){try{registry=safeRegistry(saved.registry);}catch(_){throw Error('INVALID_REGISTRY_STORAGE');}}
      const categories=selections();
      let payload=null;
      if(mode==='apply'||mode==='restore'){
        if(!$('anchor').value)throw Error('SYNTHETIC_ANCHOR_REQUIRED');
        payload=P03.make(Number($('anchor').value),Number($('variant').value),Date.now());
      }else if(mode==='refresh'){
        if(!latest||Date.now()>=latest.expiresAt)throw Error('FRESH_EXPLICIT_APPLY_REQUIRED');
        payload=latest;
      }
      if(mode!=='inspect'&&!saved)throw Error('PREFLIGHT_REQUIRED');
      const request={mode,practiceConfirmed:true,registry,pending:saved?.pending??false,payload,categories};
      const wire=JSON.stringify(request);
      // Durable write-ahead latch. If injection or storage completion is interrupted,
      // only a verified reload with original ID-set digest can recover.
      if(mode!=='inspect')await chrome.storage.local.set({[key]:{tabId,registry,pending:true}});
      const [out]=await chrome.scripting.executeScript({target:{tabId},world:'MAIN',func:runP03,args:[wire]});
      const r=out?.result;
      if(!r||typeof r.status!=='string')throw Error('NO_RESULT_RELOAD_REQUIRED');
      if(mode==='inspect'&&r.status==='READY'&&!saved){
        const initial=safeRegistry(r.registry);
        if(initial.entries.length!==0)throw Error('REGISTRY_RESPONSE_MISMATCH');
        await chrome.storage.local.set({[key]:{tabId,registry:initial,pending:false}});
      }else if(mode!=='inspect'){
        if(r.status==='SYNCED'){
          const next=safeRegistry(r.registry);
          if(next.baseline!==registry.baseline||(mode!=='restore'&&mode!=='clear'&&next.generation!==registry.generation))throw Error('REGISTRY_RESPONSE_MISMATCH');
          const want=mode==='clear'?[]:payload.lines.filter(d=>categories.includes(d.category)).map(d=>d.id).sort();
          if(JSON.stringify(next.entries.map(e=>e.id).sort())!==JSON.stringify(want))throw Error('REGISTRY_RESPONSE_MISMATCH');
          if(next.generation===registry.generation){
            for(const e of next.entries){
              const old=registry.entries.find(x=>x.id===e.id);
              if(old&&(old.entity!==e.entity||old.token!==e.token))throw Error('REGISTRY_RESPONSE_MISMATCH');
              if(!old&&registry.entries.some(x=>x.entity===e.entity||x.token===e.token))throw Error('REGISTRY_RESPONSE_MISMATCH');
            }
          }
          if(mode==='clear'){
            if(next.entries.length)throw Error('CLEAR_NOT_VERIFIED');
            await chrome.storage.local.remove(key);
          }else await chrome.storage.local.set({[key]:{tabId,registry:next,pending:false}});
          latest=mode==='clear'?null:payload;
          await chrome.storage.local.set({[pref]:categories});
        }else if(r.status==='STOPPED'&&r.attempted===false){
          await chrome.storage.local.set({[key]:saved});
          latest=null;
        }else latest=null;
      }
      if(mode==='inspect'&&r.status!=='READY')latest=null;
      // Do not retain or display page-supplied arbitrary fields.
      const clean={status:r.status};
      if(typeof r.error==='string'&&/^[A-Z_]+$/.test(r.error))clean.error=r.error;
      if(Number.isSafeInteger(r.count))clean.count=r.count;
      if(r.counts&&['created','updated','removed','unchanged'].every(k=>Number.isSafeInteger(r.counts[k])))clean.counts=Object.fromEntries(['created','updated','removed','unchanged'].map(k=>[k,r.counts[k]]));
      if(['READY','RESTORE_REQUIRED','SYNCED'].includes(r.status))clean.baselineDigest=registry?.baseline??safeRegistry(r.registry).baseline;
      if(r.visual===true)clean.visualLabelConfirmationRequired=true;
      report(clean);
    });
  }catch(e){latest=null;const known=['LOCK_UNAVAILABLE','ANOTHER_PANEL_ACTIVE','PRACTICE_CONFIRMATION_REQUIRED','REGISTRY_BOUND_TO_ORIGINAL_TAB','INVALID_REGISTRY_STORAGE','SYNTHETIC_ANCHOR_REQUIRED','FRESH_EXPLICIT_APPLY_REQUIRED','PREFLIGHT_REQUIRED','NO_RESULT_RELOAD_REQUIRED','REGISTRY_RESPONSE_MISMATCH','CLEAR_NOT_VERIFIED'];report({status:'STOPPED',error:known.includes(e?.message)?e.message:'PANEL_OR_STORAGE_FAILURE',detail:'No automatic retry. Inspect original chart; if pending, reload then Inspect and explicitly Restore or Clear.'});}
  finally{busy=false;for(const b of $('panel').querySelectorAll('button'))b.disabled=false;}
}
for(const mode of ['inspect','apply','refresh','restore','clear'])$(mode).onclick=()=>act(mode);
