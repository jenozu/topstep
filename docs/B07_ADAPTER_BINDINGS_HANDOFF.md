# B07 adapter bindings — successor handoff

**Status:** focused synthetic adapter and boundary verification complete; combined integrated acceptance **BLOCKED / NOT EXECUTED**. No merge or live activation.

Repository `jenozu/topstep`, branch `qa/b07-adapter-bindings-successor`, consumer baseline `42dc89c9e7eb081ba95ab27ad1b3aa40a00948df`. Focused implementation commit: `fd0b2364d499e1c89b05788945508207c7d6de1e`; prior implementation `bc5d19f4995ede6ad516dad409dbfab793323915`; preserved evidence `ae8d09df07bf026169fd1ef12abcd052e93d090a`. Exact producer: `d64969a27bc726b88d56b6c8519c505745484380`. Updated Trade Brain PR13: `0880f05feb8dac2762570e983df46ca8b836dcb9`. Oracle: `d0ed49af16b4f651b5986b01dddebb6463dfb469`.

## Successor changes

Added QA-only bindings and probes using existing interfaces:

- `tests/b07/integrated/b07-a-bindings.cjs` — A01, A02, A13, A15, T09 publication-envelope bindings.
- `tests/b07/integrated/b07-a-runtime-bindings.py` — A01, A02, T09 producer runtime-adapter bindings.
- `tests/b07/integrated/b07-c-boundary-probes.cjs` — T14 restart provenance probe.
- `tests/b07/integrated/b07-c-raw-parser.py` — A06 exact producer raw-parser probe.
- `tests/b07/integrated/dynamic-f10-adapter.cjs` and `dynamic-rig.cjs` — test-only F10 actor/lock/state instrumentation.
- `tests/b07/integrated/raw-evidence/focused-rerun.log` — sanitized focused stdout, SHA-256 `bf5fceee3c258419f247f06ed1711e61d74759166647cb816a30046764e50c44`.

No production code, shared runner infrastructure, oracle, or manifests changed.

## Verification

- F10: **2/2 passed**; loser stopped, owner synced, zero loser mutations; gated loser diagnostic `CURRENTNESS_CHECK_REQUIRED`.
- A01/A02/A13/A15/T09 JavaScript bindings: **19/19 observed**, with one explicit T09 boundary gap. All fail-closed variants had zero calls; `T09.historical_analysis_visible` synced and created 11 drawings and is not accepted as a pass.
- Python runtime-adapter bindings: **3/3 passed**.
- A06 raw parser: **3/3 passed** against the pinned producer; observed codes include `DUPLICATE_KEY`, `DEPTH`, `SIZE`, `NUMBER`, and `NONCANONICAL_REQUEST`.
- T14: `STOPPED/FINAL_CONSISTENCY_UNPROVEN`, zero calls, pending false.
- Syntax checks passed for all focused JavaScript and Python files.

The current 6/6 dynamic count is local focused verification (2/2 F10 plus four previously verified smoke checks), not a hosted 6/6 claim. Hosted preparation evidence remains run `50353909046` / job `155338062761` at checkout `d141a4d6d8fa924c553f08de2b1cff8b4beb054f`, 6/6 passed with the unfrozen negative control verified. Historical evidence reused: 171/171 at `aea4c51a0a58b1c6f82a03998b37fcc6279e7ed8` and 22/22 at `ef3f46873531ea672f8901f3797a7aac83263aa1`.

## Remaining owner dependencies

- Resolve the demonstrated `T09.historical_analysis_visible` boundary gap.
- P05/P08 require authorized category-scoped hide/restore seams.
- F04 requires an approved owned-remove fault-injection path.
- F09 requires an approved actual Restore operation after `RESTORE_REQUIRED`.
- The combined candidate is not frozen; no full 54-scenario acceptance run is authorized.

Do not fabricate outcomes, weaken fail-closed behavior, modify product code, merge to main, or activate live connectivity. See `tests/b07/integrated/B07_SUCCESSOR_EVIDENCE.json` and `B07_SUCCESSOR_HANDOFF.md` for the consolidated record.
