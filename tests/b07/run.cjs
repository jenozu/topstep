'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const spec=require('./oracle/scenarios.json'),{verify}=require('./oracle/verify-trace.cjs');
const root=path.resolve(__dirname,'../..');
const git=(dir,...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8'}).trim();
const args=process.argv.slice(2),mode=args[0]||'--inventory',out=path.resolve(args[1]||'b07-evidence.json');
const owner={A11:'Exact endpoint/manifest approval and actual runtime route adapter outstanding',A12:'Exact runtime capability boundary and permissions review outstanding',T12:'Exact chart-provider mapping and practice scope approval outstanding'};
const runtime=new Set(['A01','A02','A12','A14','T09','T12','T14','P01']);
const extra=require('./bindings-extra');
const exactSha=s=>/^[0-9a-f]{40}$/.test(s||'');
const existing=mode==='--probe'?require('./bindings'):null;
const bindings=existing?{...existing.bindings,...extra.bindings}:{};
const assess=existing?.assess;
for(const id of extra.deferred)runtime.add(id);
async function main(){
 const report={kind:'B07 synthetic evidence; never final acceptance',extensionSha:git(root,'rev-parse','HEAD'),producerSha:null,mode,results:[]};
 if(mode==='--probe'){
  if(!process.env.B07_PRODUCER_DIR||!exactSha(process.env.B07_PRODUCER_SHA)||process.env.B07_APPROVED_EXTENSION_SHA!==report.extensionSha||process.env.B07_APPROVED_PRODUCER_SHA!==process.env.B07_PRODUCER_SHA)throw Error('Explicit coordinator-approved extension and synthetic producer pins required');
  report.producerSha=git(process.env.B07_PRODUCER_DIR,'rev-parse','HEAD');
  if(report.producerSha!==process.env.B07_PRODUCER_SHA)throw Error('producer SHA mismatch');
  if(git(process.env.B07_PRODUCER_DIR,'status','--porcelain')||git(root,'status','--porcelain'))throw Error('use clean worktrees; evidence output outside repositories');
 }
 if(!['--inventory','--probe','--verify-candidate'].includes(mode))throw Error('unknown mode');
 if(mode==='--verify-candidate'){
  const file=args[2];if(!file)throw Error('provide actual candidate evidence JSON');
  const data=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!exactSha(data.extensionSha)||!exactSha(data.producerSha)||process.env.B07_APPROVED_EXTENSION_SHA!==report.extensionSha||data.extensionSha!==report.extensionSha||!process.env.B07_APPROVED_PRODUCER_SHA||data.producerSha!==process.env.B07_APPROVED_PRODUCER_SHA)throw Error('approved candidate pins required');
  if(!Array.isArray(data.observations)||data.observations.length!==spec.cases.length||new Set(data.observations.map(x=>x.caseId)).size!==spec.cases.length||data.observations.some(x=>!spec.cases.some(c=>c.id===x.caseId)))throw Error('Require exactly 54 unique known observations');
  report.producerSha=data.producerSha;
  for(const c of spec.cases){const matches=(data.observations||[]).filter(x=>x.caseId===c.id);const errors=matches.length===1?verify(spec,c,matches[0]):['missing/duplicate observation'];report.results.push({id:c.id,classification:errors.length?'FAIL_OR_MISSING':'TRACE_CONFORMS_REVIEW_REQUIRED',errors});}
 }else for(const c of spec.cases){
  const entry={id:c.id,classification:owner[c.id]?'OWNER_DECISION_PENDING':runtime.has(c.id)?'RUNTIME_ADAPTER_REQUIRED':'NOT_RUN',reason:owner[c.id]||'Full scenario and variants require approved integrated candidate'};
  if(mode==='--probe'&&bindings[c.id]&&!extra.deferred.includes(c.id)){
   let r;try{r=await require('./lib/rig').rig();entry.trace=await bindings[c.id](r);entry.errors=assess(c.id,entry.trace); if(extra.bindings[c.id]){const t=entry.trace;if(t.result.thrown)entry.errors.push('application threw');if(t.raw.length===0&&c.expect.operations.length)entry.errors.push('missing mutation attempts');if(c.expect.current&&t.result.current!==true)entry.errors.push('expected current result');if(!c.expect.current&&t.result.current===true)entry.errors.push('unexpected current result');if(t.journal?.pending!==c.expect.pending)entry.errors.push('pending mismatch');if(!c.expect.operations.length&&t.raw.length)entry.errors.push('unexpected mutation');}entry.classification=entry.errors.length?'PROBE_FAIL':'PARTIAL_PROBE';}
   catch(e){entry.classification='PROBE_ERROR';entry.error=String(e.message);if(r)entry.setupTrace={events:r.events,raw:r.chart.S.raw,bridge:r.bridge.log};}finally{r?.close();}
   if(owner[c.id])entry.ownerDecision=owner[c.id];if(runtime.has(c.id))entry.runtimeAdapterRequired=true;
  }
  report.results.push(entry);
 }
 report.scenarioCounts={registered:spec.cases.length,authoredBounded:spec.cases.length-extra.deferred.length,adapterGated:extra.deferred.length,probeActionsObserved:report.results.filter(x=>x.trace).length,probePassed:report.results.filter(x=>x.classification==='PARTIAL_PROBE').length,probeFailed:report.results.filter(x=>x.classification==='PROBE_FAIL').length,probeErrors:report.results.filter(x=>x.classification==='PROBE_ERROR').length,normalizedTraceConforms:report.results.filter(x=>x.classification==='TRACE_CONFORMS_REVIEW_REQUIRED').length,integratedAcceptanceGranted:0};
 report.counts={};for(const r of report.results)report.counts[r.classification]=(report.counts[r.classification]||0)+1;
 fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.counts));
 // Inventory and partial probes cannot pass acceptance.
 process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=2;});
