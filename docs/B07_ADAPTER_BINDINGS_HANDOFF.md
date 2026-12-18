# B07 adapter bindings — successor handoff

**Status:** focused synthetic F10 adapter verification complete; combined integrated acceptance **BLOCKED / NOT EXECUTED**. No merge or live activation.

Repository `jenozu/topstep`, branch `qa/b07-adapter-bindings-successor`, target `integration/mvp1-synthetic`. Successor implementation commit: `bc5d19f4995ede6ad516dad409dbfab793323915`. Base merge point: `42dc89c9e7eb081ba95ab27ad1b3aa40a00948df`. Exact producer candidate: `d64969a27bc726b88d56b6c8519c505745484380`. Trade Brain B07 oracle: `d0ed49af16b4f651b5986b01dddebb6463dfb469`. Prior Topstep adapter head: `9e7216a454c05ea55e10a0c9299ab5c22033d4be`.

## Successor changes

The existing F10 test-only adapter now uses two independent instances of the exact PR58 synthetic producer. The instances share the existing synthetic runtime publication, chart, journal, and writer-lock fixtures; actor-specific offer/pair/exchange routing is handled by the bridge and rig. No production code was modified.

Changed implementation files:

- `tests/b07/integrated/dynamic-f10-adapter.cjs`
- `tests/b07/integrated/dynamic-rig.cjs`
- `tests/b07/integrated/dynamic_bridge.py`

Sanitized evidence and detailed coordinator instructions are in:

- `tests/b07/integrated/B07_SUCCESSOR_EVIDENCE.json`
- `tests/b07/integrated/B07_SUCCESSOR_HANDOFF.md`

## Verification

- Dynamic smoke and binding suite: **6/6 passed**.
- Preparation suite: **6/6 passed**.
- Syntax checks: Python bridge and modified JavaScript modules passed.
- Inventory: 54 scenarios, 130 proposed variants, 42 bounded, 12 gated.
- F10 direct trace: loser `STOPPED/ANOTHER_ACTION`; owner `SYNCED`; eight owned lines.
- F10 gated distinct-service trace: loser `STOPPED/CURRENTNESS_CHECK_REQUIRED`; owner `SYNCED`; zero loser mutations. The adapter retains the stopped-state and zero-mutation safety assertions and records the actual protocol-layer diagnostic.
- Previously authorized evidence reused: 171/171 isolated tests and 22/22 bounded cross-language tests.

The preparation runner continues to refuse an unfrozen `combined_candidate:null`. No full combined application trace or acceptance claim is made.

## Remaining owner dependencies

P05/P08 require authorized category-scoped hide/restore seams. F04 requires an approved owned-remove fault-injection path. F09 requires an approved actual Restore operation after `RESTORE_REQUIRED`. A01/A02/A06/A13/A15/T09/T14 require producer/consumer authority, provenance, strict parser, immutable deadline, signed binding, sidecar, and restart-freeze seams that are absent from the exact paired candidate. Do not fabricate outcomes or weaken the fail-closed runner to bypass these dependencies.
