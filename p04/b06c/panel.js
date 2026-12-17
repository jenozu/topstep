/* Isolated popup view. No chrome, fetch, storage or automatic mutations. */
(function(root){
'use strict';
const messages={
PAIRING_REQUIRED:'Pair with the mock producer first.',
PAIRING_LOST:'Pairing lost. Existing lines may remain; pair again and inspect before syncing.',
PAIRING_UNVERIFIED:'Producer identity could not be verified.',
INSPECT_REQUIRED:'Inspect the exact chart before proceeding.',
CHART_SCOPE_UNVERIFIED:'Exact chart identity is unavailable or ambiguous.',
CHART_SCOPE_CHANGED:'Chart or session changed. Inspect again.',
EXACT_IDENTITY_MISMATCH:'Publication does not match this exact contract and session.',
SIGNATURE_INVALID:'Producer signature is invalid.',
NONCE_MISMATCH:'Response does not match this request.',
EVENT_SEQ_REGRESSION:'Older producer event rejected.',
EVENT_SEQ_REUSED:'Conflicting publication for the same event.',
INVALIDATED_EVENT:'Publication was invalidated.',
PUBLICATION_SUPERSEDED:'Publication changed during Sync. Start a new manual Sync.',
NO_VALIDATED_LEVELS:'No independently validated levels are available.',
UNKNOWN_SCHEMA_OR_PURPOSE:'Not an eligible current contextual publication.',
EXPIRED_RESPONSE:'Original response deadline passed.',
EXPIRED_PUBLICATION:'Original publication deadline passed.',
SERVER_LEASE_EXPIRED:'Original producer lease expired.',
PROVIDER_EXPIRED:'Provider observation is stale.',
COMPLETED_CANDLE_EXPIRED:'Completed candle deadline passed.',
CLEAR_NOT_VERIFIED:'Ownership or clear result could not be verified. Stop for explicit recovery.',
CURRENTNESS_CHECK_REQUIRED:'Lifecycle could not prove currentness before mutation.',
ANOTHER_ACTION:'Another operation is in progress.',
LIFECYCLE_TIMEOUT:'Lifecycle did not answer. Result is uncertain; recover explicitly.',
LIFECYCLE_UNSETTLED:'An earlier lifecycle call has not finished. Recreate the session if it never does.',
RESTORE_REQUIRED:'Chart was reloaded. Automatic restore is not allowed.'
};
function explanation(code){
  if(!code)return '';
  if(messages[code])return messages[code];
  if(code.startsWith('PRODUCER_'))return 'Producer reports '+code.slice(9).toLowerCase().replaceAll('_',' ')+'. No new drawing authorization.';
  if(code.startsWith('SYNC_'))return 'Lifecycle stopped; ownership or result may be uncertain. Inspect/recover explicitly.';
  return 'Synchronization rejected. No current authorization. Refer to the diagnostic code.';
}
function mount(doc,service){
  const el=id=>doc.getElementById(id);
  const actions={pair:'pair',disconnect:'disconnect',inspect:'inspect',sync:'sync',clear:'clear'};
  let running=false;
  function render(){
    const v=service.view(),c=v.chart,s=v.snapshot;
    el('connection').textContent=v.connection+' / '+v.pairing;
    el('identity').textContent=c?[c.contract,c.contract_id,c.rollover_id,c.session_id,c.trading_date,c.namespace,c.data_source].join(' · '):'Unavailable — Inspect chart';
    el('freshness').textContent=v.freshness+' — '+v.freshnessNote;
    el('publication').textContent=s?'Snapshot '+s.id+' · sequence '+s.sequence+' · revision '+s.revision+' · event '+s.event+' · original effective deadline '+new Date(s.expiresAt).toISOString():'No publication';
    el('partial').textContent=s?(s.partialContext?'Partial validated context; analysis is not required for available levels. ':'')+'Unavailable: '+(s.unavailable.join(', ')||'none')+' · Unsupported zones: '+s.unsupportedCount:'Context eligibility unavailable';
    el('levels').replaceChildren();
    for(const l of s?.levels||[]){
      const li=doc.createElement('li');li.textContent=l.label+' — '+(l.state==='final'?'finalized':l.state);el('levels').append(li);
    }
    el('diagnostic').textContent=v.error?explanation(v.error)+' ['+v.error+']':v.phase==='cleared'?'Owned lines cleared; no current publication.':'';
    el('pair').disabled=running||v.busy||v.pairing!=='unpaired';
    el('disconnect').disabled=v.pairing==='unpaired';
    el('inspect').disabled=running||v.busy;
    el('sync').disabled=running||!v.canSync;
    el('clear').disabled=running||!v.canClear;
  }
  for(const [id,method] of Object.entries(actions))el(id).addEventListener('click',async()=>{
    if(id!=='disconnect'&&running)return;
    if(id==='disconnect'){service.disconnect();render();return;}
    running=true;try{const result=service[method]();render();await result;}finally{running=false;render();}
  });
  render();
  // The host may call render on foreground display ticks; never triggers I/O or mutations.
  return {render};
}
const api={mount,explanation};
if(typeof module==='object')module.exports=api;else root.B06CPanel=api;
})(typeof globalThis==='object'?globalThis:this);
