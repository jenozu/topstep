# B07 recovery harness checkpoint — NOT acceptance

Baseline 448d624ccf44d342190be808dd30ec85374422c6; Trade Brain PR11 d0ed49af16b4f651b5986b01dddebb6463dfb469. Existing oracle, bridge, chart, loader, publication builder and guard reused. No product files changed. This checkpoint adds an offline A/B/C rig, 22 bounded probe bindings, inventory and evidence runner. It does NOT complete all scenario variants or the runtime adapter. Every one of 54 IDs receives a classification. Unbound cases are NOT_RUN, RUNTIME_ADAPTER_REQUIRED or OWNER_DECISION_PENDING. Probe success is PARTIAL_PROBE, never PASS. Exact manifest/endpoint and chart mapping remain owner/coordinator review items; six approved design choices are not reopened. A probe may fail because of incompatible producer schema or genuine candidate behavior; do not weaken tests.

## Local commands (PowerShell, existing authorized clones, no browser)
```powershell
git fetch origin qa/b07-synthetic-harness-recovery
git worktree add --detach ../topstep-b07 origin/qa/b07-synthetic-harness-recovery
cd ../topstep-b07
node tests/b07/run.cjs --inventory ../b07-inventory.json
# Only after coordinator approves the synthetic producer and extension checkpoint:
$env:B07_PRODUCER_DIR = 'C:\path\to\approved\trade-alerts\preparation\b06_a'
$env:B07_PRODUCER_SHA = '<approved full producer commit>'
$env:B07_PYTHON = 'python'
node tests/b07/run.cjs --probe ../b07-probes.json
```
Use Node 22, Python 3.12 with the approved producer dependencies already installed. No provider credentials, no actual network or browser. Use a clean worktree and external evidence output. The bridge uses stdio only. The inherited network guard blocks Node network; Python audit must block network before producer import (see bridge correction). Run under an OS-level network-denied sandbox for defense in depth. Never point at a live producer. Inventory/probe exits 1 intentionally because acceptance is incomplete. Exit 2 means setup failure. No fabricated observations are supplied to the independent verifier.

Final candidate adapter must produce actual normalized observations and raw per-variant evidence using the existing oracle README. Then set B07_APPROVED_EXTENSION_SHA and B07_APPROVED_PRODUCER_SHA to coordinator-approved exact commits and run:
```powershell
node tests/b07/run.cjs --verify-candidate ../b07-review.json ../actual-candidate-traces.json
node tests/b07/oracle/verify-trace.cjs ../actual-candidate-traces.json
```
The first command inventories all 54 oracle results, never grants acceptance; the second checks normalized traces only. Neither proves raw evidence completeness. Missing bindings, exact deadline variants, owner classifications, runtime adapter and raw permit/ownership verification remain blocking. No local execution claimed at this checkpoint. Existing B07 regression tests are unchanged.
