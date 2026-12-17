/* global chrome, runP02 */
'use strict';
const $=id=>document.getElementById(id);
const tabId=/^#\d+$/.test(location.hash)?Number(location.hash.slice(1)):null;
let busy=false,last='',armed=false,spent=false,preflightDigest=null;
function buttons(){
  $('preflight').disabled=busy||spent;
  $('run').disabled=busy||!armed||spent;
  $('reload').disabled=busy;
}
if(tabId===null){
  $('launcher').hidden=false;
  $('openPanel').onclick=async()=>{
    try{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      if(!tab||new URL(tab.url).origin!=='https://topstepx.com')throw Error();
      await chrome.windows.create({url:chrome.runtime.getURL('popup.html')+'#'+tab.id,type:'popup',width:520,height:780});
      window.close();
    }catch(_){$('launchStatus').textContent='Open your TopstepX practice chart first.';}
  };
}else{
  $('panel').hidden=false;buttons();
}
async function run(mode){
  if(busy||(mode==='lifecycle'&&(!armed||spent))||(mode==='preflight'&&spent))return;
  busy=true;buttons();
  try{
    const tab=await chrome.tabs.get(tabId);
    if(!tab||new URL(tab.url).origin!=='https://topstepx.com'||!$('practice').checked)throw Error();
    const request={mode,practiceConfirmed:true};
    if(mode==='lifecycle'){
      if(!$('reloadLine').checked||!$('price').value||!$('updated').value)throw Error();
      Object.assign(request,{leaveReloadLine:true,preflightDigest,price:Number($('price').value),updatedPrice:Number($('updated').value)});
      spent=true;armed=false;
    }else if(mode==='reload'){
      request.receipt=JSON.parse($('receipt').value);
    }
    $('result').textContent='Running…';
    const [r]=await chrome.scripting.executeScript({target:{tabId},world:'MAIN',func:runP02,args:[request]});
    const result=r&&r.result||{status:'STOPPED',error:'NO_RESULT'};
    last=JSON.stringify(result,null,2);
    $('result').textContent=last;
    if(mode==='preflight'){
      armed=result.status==='PREFLIGHT_READY'&&/^[0-9a-f]{64}$/.test(result.baselineDigest);
      preflightDigest=armed?result.baselineDigest:null;
    }
    if(result.status==='RELOAD_REQUIRED')$('receipt').value=last;
  }catch(_){
    armed=false;
    last=JSON.stringify({status:'STOPPED',error:'INPUT_OR_INJECTION_FAILED',mutationAttempted:spent},null,2);
    $('result').textContent=last;
  }finally{busy=false;buttons();}
}
$('preflight').onclick=()=>run('preflight');
$('run').onclick=()=>run('lifecycle');
$('reload').onclick=()=>run('reload');
$('copy').onclick=async()=>{if(last)try{await navigator.clipboard.writeText(last);$('copy').textContent='Copied';}catch(_){$('copy').textContent='Select and copy report manually';}};
