'use strict';
/* Loads a private copy of p04/mock-sync.js whose chart adapter call goes through a test seam, so a scenario can
 * forge a "page response". The product files are untouched; only module resolution for this copy differs. */
const path=require('node:path');
const adapterPath=require.resolve(path.join('..','..','..','p04','mock-adapter'));
const syncPath=require.resolve(path.join('..','..','..','p04','mock-sync'));
function loadMockSync(seam){
  const real=require(adapterPath);
  const wrapped={runP04Mock:async(wire,win,clock,guard)=>{
    const out=await real.runP04Mock(wire,win,clock,guard);
    return seam?seam(JSON.parse(wire),out)??out:out;
  }};
  const mod=require.cache[adapterPath],saved=mod.exports,had=require.cache[syncPath];
  delete require.cache[syncPath];
  mod.exports=wrapped;
  let fresh;
  try{fresh=require(syncPath);}finally{mod.exports=saved;delete require.cache[syncPath];if(had)require.cache[syncPath]=had;}
  return fresh;
}
module.exports={loadMockSync};
