/* Explicit, in-memory P03 synthetic input; never reads a chart or provider. */
'use strict';
const P03=(()=>{
  const categories=['prior-day','london','overnight','premarket','support','resistance','liquidity'];
  const specs=[
    ['pdh','prior-day','PDH',12,'#d4af37'],['pdl','prior-day','PDL',-12,'#d4af37'],
    ['loh','london','LOH',9,'#9b59b6'],['lol','london','LOL',-9,'#9b59b6'],
    ['onh','overnight','ONH',6,'#9b59b6'],['onl','overnight','ONL',-6,'#9b59b6'],
    ['pmh','premarket','PMH',3,'#3498db'],['pml','premarket','PML',-3,'#3498db'],
    ['s1','support','S1',-15,'#2ecc71'],['r1','resistance','R1',15,'#e74c3c'],
    ['bsl','liquidity','BSL',18,'#d4af37']
  ];
  function make(anchor,variant,now){
    if(typeof anchor!=='number'||!Number.isSafeInteger(anchor*4)||anchor<=20||anchor>999980||![1,2].includes(variant)||!Number.isSafeInteger(now))throw Error('Invalid synthetic anchor or variant');
    return {version:1,source:'synthetic',contract:'MNQH27',issuedAt:now,expiresAt:now+300000,
      lines:specs.map(([key,category,label,offset,color])=>({id:'synthetic:MNQH27:'+key,category,label:'TEST '+label+(variant===2&&key==='pdh'?' UPDATED':''),price:anchor+offset+(variant===2&&key==='pdh'?0.25:0),color:variant===2&&key==='pdh'?'#ff8800':color,width:variant===2&&key==='pdh'?3:2,style:variant===2&&key==='pdh'?2:0}))};
  }
  return {categories,make};
})();
if(typeof module!=='undefined')module.exports=P03;
