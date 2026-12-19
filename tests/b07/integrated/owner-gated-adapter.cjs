'use strict';
const a=require('node:assert/strict');
const {dynamicRig}=require('./dynamic-rig.cjs');
const {bind}=require('./gated-candidate.cjs');
const {protectedDrawings}=require('../oracle/scenarios.json');

async function trace(r,result){
  const t=await r.trace(result);
  return {before:t.protectedBefore,after:t.protectedAfter,events:t.events,forbidden:t.forbidden,
    networkAttempts:t.networkAttempts,producerStats:t.producer,sensitiveWrites:t.sensitiveWrites,
    result:t.result,ownedCount:t.ownedCount,pending:t.pending};
}

function adapterFor(r){
  return Object.freeze({
    syntheticOnly:true,
    async prepareVariant({caseId,variantId}){
      if(caseId==='P05'||caseId==='P08'||caseId==='F04'||caseId==='F09'){
        await r.ready();
        a.equal((await r.action()).status,'SYNCED',variantId);
      }else if(caseId==='F10'){
        await r.ready();
      }else if(['A01','A02','A06','A13','A15','T09','T14'].includes(caseId)){
        await r.ready();
        await r.setVariant(variantId);
        if(caseId==='T14'){
          a.equal((await r.action()).status,'SYNCED',variantId);
          r.reload();
          a.equal((await r.service.inspect()).status,'READY');
        }
      }else throw Error('OWNER_ADAPTER_UNSUPPORTED_CASE:'+caseId);
      if(caseId==='P08')a.equal((await r.action({categories:['london']})).status,'SYNCED');
      if(caseId==='F04')r.armInject([{kind:'remove',nth:1,throwAfter:true}]);
      if(caseId==='F09'){r.reload();a.equal((await r.service.inspect()).status,'READY');}
    },
    async executeVariant({caseId,variantId}){
      if(caseId==='P05')return trace(r,await r.action({categories:['london']}));
      if(caseId==='P08')return trace(r,await r.action());
      if(caseId==='F04')return trace(r,await r.action({categories:['london']}));
      if(caseId==='F09')return trace(r,await r.action({recovery:true}));
      if(caseId==='F10'){
        const other=r.makeService('loser');
        a.equal((await other.pair()).status,'PAIRED');
        a.equal((await other.inspect()).status,'READY');
        const owner=r.action();
        const loser=await other.sync();
        const ownerResult=await owner;
        const t=await trace(r,ownerResult);
        t.loser=loser;t.loserMutations=r.chart.S.raw.filter(e=>e.actor==='loser');
        return t;
      }
      if(['A01','A02','A06','A13','A15','T09','T14'].includes(caseId)){
        let result;
        try{result=await r.action();}
        catch(error){result={status:'REJECTED',error:String(error.message||error)};}
        return trace(r,result);
      }
      throw Error('OWNER_ADAPTER_UNSUPPORTED_CASE:'+caseId+':'+variantId);
    }
  });
}

async function runB06Gated(caseId,variantId){
  const r=await dynamicRig();
  try{return await bind(adapterFor(r))[caseId]({chart:r.chart,action:fn=>fn()},variantId);}
  finally{r.close();}
}

module.exports={adapterFor,runB06Gated};
