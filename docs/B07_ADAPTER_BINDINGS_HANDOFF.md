# B07 adapter bindings — successor handoff

**Status:** focused synthetic adapter and boundary verification complete; combined integrated acceptance **BLOCKED / NOT EXECUTED**. No merge or live activation.

Repository `jenozu/topstep`, branch `qa/b07-adapter-bindings-successor`, consumer baseline/base `42dc89c9e7eb081ba95ab27ad1b3aa40a00948df`. Corrected implementation commit: `3d402100d702f4d720b80cf7ab570622c02b88e3`; prior implementation `bc5d19f4995ede6ad516dad409dbfab793323915`; preserved evidence `ae8d09df07bf026169fd1ef12abcd052e93d090a`. Exact producer: `d64969a27bc726b88d56b6c8519c505745484380`. Updated Trade Brain PR13: `0880f05feb8dac2762570e983df46ca8b836dcb9`. Oracle: `d0ed49af16b4f651b5986b01dddebb6463dfb469`.

## Successor changes

Added QA-only bindings and probes using existing interfaces:

- `tests/b07/integrated/b07-a-bindings.cjs` — A01, A02, A13, A15, T09 publication-envelope bindings.
- `tests/b07/integrated/b07-a-runtime-bindings.py` — A01, A02, T09 producer runtime-adapter bindings.
- `tests/b07/integrated/b07-c-boundary-probes.cjs` — T14 restart provenance probe.
- `tests/b07/integrated/b07-c-raw-parser.py` — A06 exact producer raw-parser probe.
- `tests/b07/integrated/dynamic-f10-adapter.cjs` and `dynamic-rig.cjs` — test-only F10 actor/lock/state instrumentation.
- `tests/b07/integrated/raw-evidence/corrected-t09-b06-rerun.log` — corrected sanitized output, SHA-256 `7b673114f249243893454185e8867472785097f8501e1777974b98858769674f`.

B06 implementation is already present through common ancestor `8d07e14c028c3175448785a69c6ccfcef96327b3`; persisted B06 successor tip `08cf0847a25caa53b0882ce1c341325112461786` records hosted run `50341728243` / job `155295767504` with 68/68 focused and 237/237 full checks passing, zero failed/skipped. No wholesale B06 branch merge was performed. No production code, shared runner infrastructure, oracle, or B07 manifest was changed.

## Verification

- F10: **2/2 passed**; loser stopped, owner synced, zero loser mutations; gated loser diagnostic `CURRENTNESS_CHECK_REQUIRED`.
- A01/A02/A13/A15/T09 JavaScript bindings: **19/19 observed; boundary_gaps=0**. The corrected historical-purpose T09 variant used `purpose: 'historical_report'` and stopped with `UNKNOWN_SCHEMA_OR_PURPOSE`, zero calls, and no mutation. Other fail-closed variants retained their zero-operation assertions.
- Python runtime-adapter bindings: **3/3 passed**.
- A06 raw parser: **3/3 passed** against the pinned producer; observed codes include `DUPLICATE_KEY`, `DEPTH`, `SIZE`, `NUMBER`, and `NONCANONICAL_REQUEST`.
- T14: `STOPPED/FINAL_CONSISTENCY_UNPROVEN`, zero calls, pending false.
- B06 focused lifecycle/interface regression: **111/111 passed**, zero failed/skipped.
- Syntax checks passed for all focused JavaScript and Python files.

## Drawing behavior reconciliation

The F10/current-context synthetic trace produces 8 owned session lines because structural authority is unavailable. The historical-purpose input is rejected before operations. The earlier 11-line observation came from an invalid relabelled-current probe and is superseded, not accepted. Eleven-line behavior requires independently authorized structural provenance; this branch claims none and does not weaken the original oracle.

The current 6/6 dynamic count is local focused verification (2/2 F10 plus four previously verified smoke checks), not a hosted 6/6 claim. Hosted preparation evidence remains run `50353909046` / job `155338062761` at checkout `d141a4d6d8fa924c553f08de2b1cff8b4beb054f`, 6/6 passed with the unfrozen negative control verified. Historical evidence reused: 171/171 at `aea4c51a0a58b1c6f82a03998b37fcc6279e7ed8` and 22/22 at `ef3f46873531ea672f8901f3797a7aac83263aa1`.

## Remaining owner dependencies

- P05/P08 category-scoped adapter bindings are not yet demonstrated against an approved combined candidate, even though B06 lifecycle/recovery code is incorporated.
- F04 requires an approved owned-remove fault-injection path.
- F09 requires an approved actual Restore operation after `RESTORE_REQUIRED`.
- The combined candidate is not frozen; no full 54-scenario acceptance run is authorized.

Do not fabricate outcomes, weaken fail-closed behavior, modify production code, merge to main, or activate live connectivity. See `tests/b07/integrated/B07_SUCCESSOR_EVIDENCE.json` and `B07_SUCCESSOR_HANDOFF.md` for the consolidated record.
