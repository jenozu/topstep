#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const {inventory,evaluate}=require('./verify-variants.cjs');
const mode=process.argv[2]||'--inventory';
if(mode==='--inventory'){console.log(JSON.stringify({...inventory(),combinedAcceptanceGranted:false},null,2));process.exitCode=inventory().errors.length?1:0;}
else if(mode==='--preflight'){
 const manifest=process.argv[3];if(!manifest){console.error('B07_NOT_FROZEN: no paired candidate manifest');process.exitCode=2;}
 else {const m=JSON.parse(fs.readFileSync(manifest,'utf8'));
  if(m.combined_candidate===null||!m.combined_candidate){console.error('B07_NOT_FROZEN: combined_candidate is null');process.exitCode=2;}
  else {console.error('B07_PAIR_MANIFEST_REQUIRES_COORDINATOR_REVIEW: no runnable authorized adapter on this checkpoint');process.exitCode=2;}
 }
}
else if(mode==='--verify'){
 if(!process.argv[3]){console.error('Pass a file of actual candidate raw observations');process.exitCode=2;}
 else {const r=evaluate(JSON.parse(fs.readFileSync(process.argv[3],'utf8')));
 console.log(JSON.stringify({summary:r.summary,errors:r.errors,reviewed:r.reviewed,conforms:r.conforms,failed:r.out.filter(x=>x.errors.length).length},null,2));
 if(r.errors.length||r.out.some(x=>x.errors.length))process.exitCode=1;
 else console.log('TRACE SHAPE ONLY: independent raw-source/signature evidence inspection and coordinator acceptance still required.');}
}
else{console.error('Unknown mode: '+mode);process.exitCode=2;}
