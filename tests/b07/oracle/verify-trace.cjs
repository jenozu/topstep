#!/usr/bin/env node
'use strict';
// Test-only trace oracle. No runtime, browser, provider or network imports.
const fs=require('node:fs'),path=require('node:path');
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'scenarios.json'),'utf8'));
function verify(f,c,o){
 const errors=[],eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y),sorted=x=>[...x].sort(),check=(v,msg)=>{if(!v)errors.push(msg);};
 check(o.caseId===c.id,"case ID");
 check(o.status===c.expect.status,"status");
 check(o.current===c.expect.current,"current");
 check(o.pending===c.expect.pending,"pending");
 check(eq(o.protectedBefore,f.protectedDrawings)&&eq(o.protectedAfter,f.protectedDrawings),"protected drawing snapshot or exact ID set changed");
 check(o.externalNetworkRequests===0&&o.forbiddenCalls===0&&o.sensitivePersistenceWrites===0,"boundary breach or absent counters");
 check(o.unattendedMutations===0,"unattended mutation");
 check(Array.isArray(o.operations),"missing operation trace");
 const ops=Array.isArray(o.operations)?o.operations:[];
 check(eq(sorted(ops.map(x=>x.kind+":"+x.id)),sorted(c.expect.operations)),"unexpected/missing mutation attempts");
 for(const x of ops){
  check(f.canonicalAliases.includes(x.id),"unknown canonical alias");
  check(x.pendingBefore===true&&x.scopeVerified===true&&x.explicitGesture===true,"mutation without pending/scope/gesture");
  check(x.targetProtected===false,"protected target");
  check(x.kind==="create"||x.ownershipVerified===true,"unverified owned target");
  if(x.authority==="clear")check(x.kind==="remove"&&c.id==="P07","clear authority misused");
  else check(x.authority==="current"&&Number.isFinite(x.at)&&Number.isFinite(x.deadline)&&x.at<x.deadline&&x.permitVerified===true,"missing/expired current permit");
 }
 if(c.expect.ownedAfter)check(Array.isArray(o.ownedAfter)&&eq(sorted(o.ownedAfter),sorted(c.expect.ownedAfter)),"wrong final canonical set");
 if(c.expect.stable)for(const id of c.expect.stable)check(typeof o.entityBefore?.[id]==="string"&&o.entityBefore[id]===o.entityAfter?.[id]&&typeof o.tokenBefore?.[id]==="string"&&o.tokenBefore[id]===o.tokenAfter?.[id],"entity/token changed: "+id);
 if(c.expect.current)check(o.exactResultVerified===true&&o.originalExpiryPreserved===true,"missing result or original expiry verification");
 return errors;
}
module.exports={verify};
if(require.main===module){
 if(process.argv.length!==3){console.error('Usage: node verify-trace.cjs candidate-trace.json');process.exit(2);}
 const report=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 if(!/^[0-9a-f]{40}$/.test(report.producerSha||'')||!/^[0-9a-f]{40}$/.test(report.extensionSha||'')||!Array.isArray(report.observations)){console.error('Missing exact candidate refs/observations');process.exit(2);}
 let failed=0;
 for(const c of fixture.cases){const matches=report.observations.filter(x=>x.caseId===c.id);const errs=matches.length===1?verify(fixture,c,matches[0]):['missing or duplicate case'];if(errs.length){failed++;console.error(c.id,errs.join('; '));}}
 if(report.observations.length!==fixture.cases.length){failed++;console.error('unexpected observation count');}
 console.log('Trace conformance only: '+(failed?'FAIL':'PASS')+'; independently inspect raw synthetic evidence and candidate adapter before acceptance.');process.exitCode=failed?1:0;
}
