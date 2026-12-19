# B07 integrated adapter successor handoff

**Status:** focused synthetic adapter and boundary verification complete; combined integrated acceptance remains **BLOCKED / NOT EXECUTED**.

**Repository:** `jenozu/topstep`
**Branch:** `qa/b07-adapter-bindings-successor`
**Consumer baseline/base:** `42dc89c9e7eb081ba95ab27ad1b3aa40a00948df`
**Corrected implementation commit:** `3d402100d702f4d720b80cf7ab570622c02b88e3`
**Prior implementation:** `bc5d19f4995ede6ad516dad409dbfab793323915`
**Preserved evidence:** `ae8d09df07bf026169fd1ef12abcd052e93d090a`
**Producer:** `d64969a27bc726b88d56b6c8519c505745484380`
**Updated Trade Brain PR13:** `0880f05feb8dac2762570e983df46ca8b836dcb9`
**B07 oracle:** `d0ed49af16b4f651b5986b01dddebb6463dfb469`

## What changed

The successor adds QA-only bindings against existing interfaces: JavaScript publication-envelope/protocol bindings for A01, A02, A13, A15, and T09; Python `runtime_adapter.py` checks for A01, A02, and T09; an exact producer raw-parser probe for A06; and a restart/provenance probe for T14. F10 remains test-only and records actor-specific freshness/currentness, pending state, shared-lock outcomes, outer diagnostics, and zero loser mutations. The corrected T09 binding now signs a real `purpose: 'historical_report'` envelope and exercises the existing purpose validator; it does not relabel a current publication as historical. No production code, shared runner infrastructure, oracle, or B07 manifest was changed.

B06 has two distinct provenance layers in this successor. The historical safety closure remains `8d07e14c028c3175448785a69c6ccfcef96327b3`, persisted by documentation tip `08cf0847a25caa53b0882ce1c341325112461786` with hosted run `50341728243`, job `155295767504`, and 68/68 focused plus 237/237 full checks passing with zero failures/skips. The current branch is also descended from the later implementation fixes `10608353fdf1d9b48dd64af859c7164e2db49288` (readiness/new-cutoff), `c1639d631cf8607818aa1b0d01c4cbf48a534726` (newer-instance watermark), and `067ee81faa0dbadbdab007f829851f191ae3df0a` (monotonic watermark/permit ordering), as well as the persisted combined-consumer documentation successor `73b9d41f3d3a866b4ce165d6cdca859f0b73d4d5`. These are ancestry pins, not a claim that category/Restore seams exist. No wholesale merge of an unverified branch was performed.

Corrected sanitized output is in [`raw-evidence/corrected-t09-b06-rerun.log`](raw-evidence/corrected-t09-b06-rerun.log), SHA-256 `7b673114f249243893454185e8867472785097f8501e1777974b98858769674f`. The earlier `focused-rerun.log` remains retained as historical evidence; its stale T09 boundary-gap trace is superseded by the corrected artifact.

## Focused verification

- **F10:** 2/2 passed. Direct loser was `STOPPED/ANOTHER_ACTION`; owner was `SYNCED` with 8 owned lines. Gated loser was `STOPPED/CURRENTNESS_CHECK_REQUIRED`; owner was `SYNCED`; loser mutations, network attempts, and sensitive writes were zero. The trace recorded candidate/loser inspect grants, candidate sync-lock grant, and loser sync-lock denial.
- **A01/A02/A13/A15/T09 JavaScript bindings:** **19/19 observed; boundary_gaps=0**. T09 missing/mismatched sidecar and unverified coverage stopped with `CONTEXT_NOT_ELIGIBLE`, `CONTEXT_NOT_ELIGIBLE`, and `READINESS_INCONSISTENT`. The historical-purpose variant stopped with `UNKNOWN_SCHEMA_OR_PURPOSE`, `callsDelta: 0`, and `ownedMutation: false`.
- **Python runtime adapter:** 3/3 passed. Historical/relabelled A01, reconstructed/retimestamped A02, and missing/inconsistent T09 sidecar contexts were rejected; the inconsistent coverage code was `COVERAGE`.
- **A06 raw parser:** 3/3 passed against the pinned producer’s actual `parse`: duplicate keys `DUPLICATE_KEY`; depth/size `DEPTH` and `SIZE`; nonfinite/noncanonical values `NUMBER` and `NONCANONICAL_REQUEST`.
- **T14 restart provenance:** changed final value after reload stopped with `FINAL_CONSISTENCY_UNPROVEN`, zero chart calls, and `pending:false`.
- **B06 focused lifecycle/interface regression:** **111 passed, 0 failed, 0 skipped** locally, covering explicit Clear, metadata-only finals, restart/final consistency, partial recovery, invalidation/watermark ordering, identity/clock rollback, timeout/revocation races, and pre-apply inspect/exchange bounds.
- **Syntax:** all focused JavaScript and Python checks passed.

## Drawing-count reconciliation

The observed F10/current-context synthetic trace legitimately produces 8 owned session lines because structural authority is unavailable. A historical-purpose publication is now rejected before any chart operation. The prior 11-line trace came from an invalid relabelled-current probe and is not accepted as evidence. Eleven-line behavior remains permissible only when independently authorized structural provenance is present; this successor does not claim that provenance and does not weaken the original oracle.

## Execution provenance

The current 6/6 dynamic count is a local cloud-sandbox result: the 2/2 focused F10 tests plus four previously verified dynamic smoke tests. There is no hosted external 6/6 dynamic log, so this handoff does not claim one. Hosted preparation evidence remains run `50353909046`, job `155338062761`, checkout `d141a4d6d8fa924c553f08de2b1cff8b4beb054f`, with 6/6 tests passed and the unfrozen negative control producing `B07_NOT_FROZEN`/exit 2. Historical evidence remains 171/171 at checkout `aea4c51a0a58b1c6f82a03998b37fcc6279e7ed8` and 22/22 at checkout `ef3f46873531ea672f8901f3797a7aac83263aa1`; these are reused evidence, not rerun integrated coverage.

## Remaining blockers

- P05/P08 category-scoped adapter bindings are not yet demonstrated against an approved combined candidate, despite the incorporated B06 lifecycle/recovery implementation.
- F04 lacks the approved owned-remove fault-injection path.
- F09 can inspect `RESTORE_REQUIRED`, but no approved actual Restore operation is exposed to the B07 adapter.
- The paired combined candidate is not frozen; the full 54-scenario acceptance run must not be executed or implied.

## Coordinator instructions

1. Review the machine-readable evidence and corrected raw log before any integration decision.
2. Treat T09 as resolved at the adapter-boundary level using the real historical-purpose input; do not revive the invalid 11-line trace as a product defect.
3. Obtain final owner-provided B02/B06 adapters and a single frozen, non-null combined candidate before attempting P05/P08/F04/F09 or the 54-scenario run.
4. Re-run the gated runner only with those real synthetic-only adapters, preserving the original oracle and independent safety assertions.
5. Require exact paired source pins, independent variant verification, zero safety violations, and coordinator approval before acceptance. This branch authorizes no merge, live activation, or full acceptance.

## Current successor update — offline preview and seam review

- **Interactive offline preview:** commit `54279bb4406696865f803e99f30efbe21a452449` on this branch. The owner-review page was verified through the sandbox browser at the local forwarded HTTP route: six SNR cards, premarket report, session level, deterministic +30-second clock advance, explicit enable/apply, one assistant-owned projection line at `20029.75`, and the separate manual line at `20015.00`. No live connectivity or chart transport was used. Launch details are in [`docs/OFFLINE_SYNTHETIC_PREVIEW.md`](../../docs/OFFLINE_SYNTHETIC_PREVIEW.md).
- **Focused preparation:** `node --test tests/b07/integrated/prepare.test.cjs` — 6 passed, 0 failed, 0 skipped.
- **Exact B06 seam inspection at the reconciled current tree:** `p04/b06c/lifecycle.js` exposes `inspect`, `apply`, `clear`, `invalidate`, `disconnect`, `abort`, and `current`; `p04/b06c/protocol.js` requires the lifecycle `apply` and `clear` ports; `p04/b06c/wire.js` only forwards authenticated mock requests. The later fixes are present in ancestry but do not add a category-scoped hide/restore lifecycle operation, an approved owned-remove fault-injection hook, or an actual Restore operation for the B07 adapter to bind.
- **Eligibility conclusion:** P05/P08/F04/F09 remain unbound and the conclusion is unchanged: no product seam is fabricated, no mandatory gate is weakened, and no combined candidate is frozen. Full 54-scenario/130-variant acceptance remains not executed.


## Current implementation update — approved producer checkout and B06 bindings

The authorized Trade Alerts producer was cloned from `https://github.com/jenozu/trade-alerts.git` and checked out detached at the approved successor `d64969a27bc726b88d56b6c8519c505745484380` (`integration/mvp1-synthetic`). The dynamic runner executed with `B07_PRODUCER_ROOT=/home/ubuntu/work/trade-assignment/trade-alerts-producer`; the sandbox’s isolated Python runtime was provisioned with its required `cryptography` and `PyYAML` packages.

Consumer implementation commit: `9b02e33edfe0c144a4b6556c70f17ff8590da5bb`. The real dynamic binding suite passed **6/6**: P05, P08, F04, F09, and both direct/gated F10 checks. The focused B06/B07 product suite passed **154/154**, with zero failures or skips. Sanitized raw output is [`raw-evidence/b06-b07-dynamic-rerun.log`](raw-evidence/b06-b07-dynamic-rerun.log), SHA-256 `635df4bed6274ad5d142cd9219b14b389c70d61fa35f7d6d843aa2f68a15c595`.

The dynamic currentness wire correction was necessary and demonstrated: category/recovery selection remains local to the lifecycle port, while the authenticated currentness target retains the approved exact `{event, snapshot_id, digest}` shape. The earlier extra wire fields caused the approved producer to reject the request with `OPERATION`; after correction, all six dynamic checks passed.

The independent inventory remains structurally complete at **54 scenarios / 130 variants / 42 bounded / 12 gated**, with zero inventory errors. Full acceptance remains correctly blocked: `run-prep.cjs --preflight` returns `B07_NOT_FROZEN` because `combined_candidate` is null, and `gated-candidate.cjs` still requires owner-supplied `prepareVariant`/`executeVariant` for the complete 12-case adapter. No paired candidate was frozen and no full 130-variant observation report was fabricated.

## Owner-gated adapter implementation update

Implemented [`owner-gated-adapter.cjs`](owner-gated-adapter.cjs) with persistent coverage in [`owner-gated-adapter.test.cjs`](owner-gated-adapter.test.cjs). It supplies real `prepareVariant` and `executeVariant` functions through `gated-candidate.bind` for P05, P08, F04, F09, and F10 using the approved producer checkout and the actual synthetic lifecycle. The adapter test passed **1/1** (five gated variants, zero boundary issues). Sanitized evidence is [`raw-evidence/owner-gated-adapter.log`](raw-evidence/owner-gated-adapter.log), SHA-256 `2861e61d0d36573605edbe60499845c9e74cff888fd8e97a744981930b061a10`.

The remaining seven gated cases—A01, A02, A06, A13, A15, T09, and T14—require producer-side variant injection through the exact cross-language bridge for malformed envelopes, historical/reconstructed publications, deadline mutations, identity/request mismatches, sidecar changes, and restart provenance. I did not substitute expected traces, reuse a differently pinned fixture as if it were the approved pair, or weaken the independent oracle. Therefore the full 12-case owner adapter, paired-candidate freeze, and 130-variant execution remain blocked by the exact producer-variant bridge and the still-null `combined_candidate` manifest.


## Seven remaining gated bindings — bridge implementation

The synthetic cross-language bridge now exposes a disabled-by-default `set_variant` control. It is test-only, process-local, and selected only by the owner adapter. The pinned Trade Alerts producer checkout itself was not modified. Request-byte mutations exercise the producer's actual strict parser for A06; signed response mutations use the pinned producer's own signing function and private test key so the consumer sees authentic producer-signed malformed or inconsistent envelopes. No expected traces, alternate fixtures, production flags, network paths, or oracle changes were introduced.

Implemented actual `prepareVariant`/`executeVariant` coverage for all seven previously unbound case families:

- **A01:** historical-purpose and historical/retimestamped current-envelope mutations.
- **A02:** expired signed replay, reconstructed envelope without signature, and manual snapshot replay.
- **A06:** duplicate JSON keys, unknown schema, unknown field, nonfinite value, excessive depth, and oversized bytes through raw producer parsing.
- **A13:** original/server, provider, completed, and response deadline mutations.
- **A15:** publication, session, contract, audience, and request nonce mismatches.
- **T09:** missing, mismatched, and unverified sidecars plus historical-purpose separation.
- **T14:** changed final value after chart reload/restart, followed by currentness verification.

The expanded test passed:

```text
B07_PRODUCER_ROOT=/home/ubuntu/work/trade-assignment/trade-alerts-producer node --test tests/b07/integrated/owner-gated-adapter.test.cjs
1 passed, 0 failed, 0 skipped
26 variants across all 12 gated case families exercised
```

Sanitized output is [`raw-evidence/owner-gated-adapter-seven.log`](raw-evidence/owner-gated-adapter-seven.log), SHA-256 `ab38f595fa618986491aaae3240f06da23b19e3dd731f0a1367aeec32ab652f0`. All variants returned `RAW_OBSERVED_NOT_ACCEPTED` with no boundary issues, zero network attempts, zero sensitive writes, and no protected-drawing changes. Representative fail-closed observations include producer parser errors for every A06 malformed input, consumer rejection of signed metadata/deadline/identity/sidecar mutations, and `CURRENTNESS_CHECK_REQUIRED` for T14 after restart.

The seven case families are no longer unbound at the adapter level. Freeze is still not eligible: `combined_candidate` remains null, so the runner must continue to reject preflight and the complete 54-scenario/130-variant acceptance run must not be claimed until the coordinator supplies the exact paired candidate manifest.
