# B07 integrated adapter successor handoff

**Status:** focused synthetic adapter and boundary verification complete; combined integrated acceptance remains **BLOCKED / NOT EXECUTED**.

**Repository:** `jenozu/topstep`
**Branch:** `qa/b07-adapter-bindings-successor`
**Consumer baseline/base:** `42dc89c9e7eb081ba95ab27ad1b3aa40a00948df`
**Focused implementation commit:** `fd0b2364d499e1c89b05788945508207c7d6de1e`
**Prior implementation:** `bc5d19f4995ede6ad516dad409dbfab793323915`
**Preserved evidence:** `ae8d09df07bf026169fd1ef12abcd052e93d090a`
**Producer:** `d64969a27bc726b88d56b6c8519c505745484380`
**Updated Trade Brain PR13:** `0880f05feb8dac2762570e983df46ca8b836dcb9`
**B07 oracle:** `d0ed49af16b4f651b5986b01dddebb6463dfb469`

## What changed

The successor adds QA-only bindings against existing interfaces: JavaScript publication-envelope/protocol bindings for A01, A02, A13, A15, and T09; Python `runtime_adapter.py` checks for A01, A02, and T09; an exact producer raw-parser probe for A06; and a restart/provenance probe for T14. F10 remains test-only and now records actor-specific freshness/currentness, pending state, shared-lock outcomes, outer diagnostics, and zero loser mutations. No production code, shared runner infrastructure, oracle, or manifest was changed.

Changed files are listed in `tests/b07/integrated/B07_SUCCESSOR_EVIDENCE.json`. Raw sanitized focused output is in [`raw-evidence/focused-rerun.log`](raw-evidence/focused-rerun.log), SHA-256 `bf5fceee3c258419f247f06ed1711e61d74759166647cb816a30046764e50c44`.

## Focused verification

- **F10:** 2/2 passed. Direct loser was `STOPPED/ANOTHER_ACTION`; owner was `SYNCED` with 8 owned lines. Gated loser was `STOPPED/CURRENTNESS_CHECK_REQUIRED`; owner was `SYNCED`; loser mutations, network attempts, and sensitive writes were zero. The trace recorded candidate/loser inspect grants, candidate sync-lock grant, and loser sync-lock denial.
- **A01/A02/A13/A15/T09 JavaScript bindings:** 19/19 variants observed with zero calls for all fail-closed variants. T09 missing/mismatched sidecar and unverified coverage stopped with `CONTEXT_NOT_ELIGIBLE`, `CONTEXT_NOT_ELIGIBLE`, and `READINESS_INCONSISTENT`.
- **T09 demonstrated boundary gap:** `historical_analysis_visible` was accepted by the existing consumer and created 11 drawings. It is recorded as `RAW_OBSERVED_BOUNDARY_GAP`, not as a passing binding.
- **Python runtime adapter:** 3/3 passed. Historical/relabelled A01, reconstructed/retimestamped A02, and missing/inconsistent T09 sidecar contexts were rejected; the inconsistent coverage code was `COVERAGE`.
- **A06 raw parser:** 3/3 passed against the pinned producer's actual `parse`: duplicate keys `DUPLICATE_KEY`; depth/size `DEPTH` and `SIZE`; nonfinite/noncanonical values `NUMBER` and `NONCANONICAL_REQUEST`.
- **T14 restart provenance:** changed final value after reload stopped with `FINAL_CONSISTENCY_UNPROVEN`, zero chart calls, and `pending:false`.
- **Syntax:** all focused JavaScript and Python checks passed.

## Execution provenance

The current 6/6 dynamic count is a local cloud-sandbox result: the 2/2 focused F10 tests plus the four previously verified dynamic smoke tests. There is no hosted external 6/6 dynamic log, so this handoff does not claim one. The original hosted preparation result is preserved as run `50353909046`, job `155338062761`, checkout `d141a4d6d8fa924c553f08de2b1cff8b4beb054f`, with 6/6 tests passed and the unfrozen negative control producing `B07_NOT_FROZEN`/exit 2. Historical evidence remains 171/171 at checkout `aea4c51a0a58b1c6f82a03998b37fcc6279e7ed8` and 22/22 at checkout `ef3f46873531ea672f8901f3797a7aac83263aa1`; these are reused evidence, not rerun integrated coverage.

## Remaining blockers

- `T09.historical_analysis_visible` remains a demonstrated consumer boundary gap requiring owner/coordinator resolution.
- P05/P08 remain B06 category-scoped hide/restore seams.
- F04 lacks the approved owned-remove fault-injection path.
- F09 can inspect `RESTORE_REQUIRED` but lacks an approved actual Restore operation.
- The paired combined candidate is not frozen; the full 54-scenario acceptance run must not be executed or implied.

## Coordinator instructions

1. Review the machine-readable evidence and raw log before any integration decision.
2. Resolve the T09 historical-analysis boundary gap with the owner-approved interface; do not reinterpret its 11-drawing trace as a pass.
3. Obtain final owner-provided B02/B06 adapters and a single frozen, non-null combined candidate.
4. Re-run the gated runner only with those real synthetic-only adapters, preserving the original oracle and independent safety assertions.
5. Require exact paired source pins, independent variant verification, zero safety violations, and coordinator approval before acceptance. This branch authorizes no merge, live activation, or full acceptance.
