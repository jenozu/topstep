'use strict';
// Run only offline synthetic Node tests. No browser, producer bridge, or provider.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),out=process.argv[2];
if(!out)throw Error('Usage: node tests/b07/run-isolated.cjs <external-evidence.json>');
const files=['tests/b07-safety.test.js','tests/b06-envelope.test.js','tests/b06b-fix.test.js','tests/b06b-lifecycle.test.js','tests/b06c-interface.test.js','tests/b06-integration.test.js','tests/p04-sync.test.js'];
const result=spawnSync(process.execPath,['--test','--test-reporter=tap',...files],{cwd:root,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024});
const tap=result.stdout||'';
const tests=tap.split(/\r?\n/).filter(l=>/^(ok|not ok) \d+ - /.test(l)).map(l=>({passed:l.startsWith('ok '),name:l.replace(/^(?:not )?ok \d+ - /,'').replace(/ #.*$/,''),skipped:/# SKIP|# TODO/i.test(l)}));
const sha=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).stdout.trim();
const report={kind:'isolated synthetic Node regression; not product acceptance',sha,exitCode:result.status,executionError:result.error?.code||null,tests,counts:{reported:tests.length,passed:tests.filter(t=>t.passed&&!t.skipped).length,failed:tests.filter(t=>!t.passed&&!t.skipped).length,skipped:tests.filter(t=>t.skipped).length},integratedAcceptance:'BLOCKED_B06'};
fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.counts));process.exitCode=result.status===0&&tests.length?0:1;
