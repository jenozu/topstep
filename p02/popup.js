/* global chrome, runP02 */
'use strict';
const $=id=>document.getElementById(id);
let busy=false, last='';
async function run(mode){
  if(busy)return;
  busy=true;$('run').disabled=$('reload').disabled=true;
  last='';$('result').textContent='Running…';
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(!tab||new URL(tab.url).origin!=='https://topstepx.com')throw Error('Open the TopstepX practice chart.');
    if(!$('practice').checked)throw Error('Confirm practice chart first.');
    const request={mode,practiceConfirmed:true};
    if(mode==='lifecycle'){
      if(!$('reloadLine').checked||!$('price').value||!$('updated').value)throw Error('Enter both prices and confirm the temporary reload line.');
      Object.assign(request,{leaveReloadLine:true,price:Number($('price').value),updatedPrice:Number($('updated').value)});
    }else{
      try{request.receipt=JSON.parse($('receipt').value);}catch(_){throw Error('Paste valid previous report JSON.');}
    }
    const [r]=await chrome.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',func:runP02,args:[request]});
    last=JSON.stringify(r&&r.result||{status:'STOPPED',error:'NO_RESULT'},null,2);
    $('result').textContent=last;
  }catch(_){$('result').textContent='Stopped. Check practice confirmation, inputs, receipt and TopstepX tab. If a test line remains, do not rerun.';}
  finally{busy=false;$('run').disabled=$('reload').disabled=false;}
}
$('run').onclick=()=>run('lifecycle');
$('reload').onclick=()=>run('reload');
$('copy').onclick=async()=>{if(last)try{await navigator.clipboard.writeText(last);$('copy').textContent='Copied';}catch(_){$('copy').textContent='Select and copy report manually';}};
