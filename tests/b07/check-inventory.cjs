'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=__dirname,spec=require('./oracle/scenarios.json');
const read=n=>fs.readFileSync(path.join(root,n),'utf8');
const ids=n=>[...read(n).matchAll(/\b([PATF]\d\d):/g)].map(m=>m[1]);
const old=ids('bindings.js'),added=ids('bindings-extra.js');
assert.equal(old.length,22);assert.equal(added.length,32);
assert.deepEqual([...old,...added].sort(),spec.cases.map(c=>c.id).sort());
for(const n of ['bindings.js','bindings-extra.js','run.cjs','lib/rig.js','oracle/verify-trace.cjs']){
 const r=spawnSync(process.execPath,['--check',path.join(root,n)],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
}
console.log('Inventory and syntax only: 54 unique IDs; no application scenarios executed.');
