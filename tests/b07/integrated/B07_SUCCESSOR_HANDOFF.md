# B07 integrated adapter successor handoff

**Status:** implementation and focused synthetic verification complete; combined integrated acceptance remains **BLOCKED / NOT EXECUTED**.

**Repository:** `jenozu/topstep`  
**Branch:** `qa/b07-adapter-bindings-successor`  
**Base:** `42dc89c9e7eb081ba95ab27ad1b3aa40a00948df` (`integration/mvp1-synthetic` merge base)  
**Implementation commit:** `bc5d19f4995ede6ad516dad409dbfab793323915`  
**Producer candidate:** `d64969a27bc726b88d56b6c8519c505745484380`  
**Trade Brain B07 oracle:** `d0ed49af16b4f651b5986b01dddebb6463dfb469`  
**Prior Topstep B07 adapter head:** `9e7216a454c05ea55e10a0c9299ab5c22033d4be`

## What changed

This successor makes the existing F10 adapter exercise two independent instances of the exact synthetic producer instead of attempting to reuse a one-use pairing. Both instances publish through the same synthetic runtime and use the existing shared chart, journal, and writer-lock fixtures. The JavaScript rig routes offer, pair, and exchange operations by actor. The adapter preserves stopped-state, zero-loser-mutation, owner-success, boundary-count, protected-drawing, journal, network, and sensitive-write assertions. It records the actual protocol-layer loser diagnostic observed by the seam (`CURRENTNESS_CHECK_REQUIRED`) as well as the legacy lock-specific diagnostic (`SYNC_ANOTHER_WRITER`) if the underlying seam emits that value.

No production trading behavior was changed. No live market connection, credential, provider data, or paid service was used.

## Actual verification

- Dynamic suite: **6 passed, 0 failed**.
  - Direct F10 owner/loser test passed: loser `STOPPED/ANOTHER_ACTION`, owner `SYNCED`, eight owned lines.
  - Gated distinct-service F10 passed: loser `STOPPED/CURRENTNESS_CHECK_REQUIRED`, owner `SYNCED`, zero loser chart mutations.
  - Four dynamic smoke tests passed: current projection and explicit Sync/rechecks, expiry equality refusal, invalidation after first mutation, and supersession after first mutation.
- Preparation suite: **6 passed, 0 failed**.
- Syntax checks passed for the Python bridge and both modified JavaScript modules.
- Preparation inventory remains 54 scenarios, 130 proposed variants, 42 bounded variants, and 12 gated variants.
- Existing authorized evidence reused without manufacturing new traces: 171/171 isolated tests and 22/22 bounded cross-language tests.
- The preparation runner still refuses an unfrozen `combined_candidate:null`; no full 54-scenario combined acceptance was claimed.

The sanitized machine-readable record is `tests/b07/integrated/B07_SUCCESSOR_EVIDENCE.json`.

## Remaining blockers

The following gates remain intentionally unbound because the exact paired candidate does not expose the owner-approved seams required by the runner:

- **P05/P08:** category-scoped hide/restore operations are not exposed by the current B06 protocol/lifecycle seam.
- **F04:** the current dynamic service does not expose the approved owned-remove fault-injection path.
- **F09:** inspection can report `RESTORE_REQUIRED`, but no approved actual Restore operation is exposed.
- **A01/A02/A06/A13/A15/T09/T14:** producer/consumer authority, provenance, strict parser, immutable deadline, signed binding, sidecar, or restart-freeze hooks are absent from the exact paired candidate.

These are coordinator/owner interface dependencies, not reasons to fake observations or modify product behavior. The combined candidate is not frozen, so this branch must not be described as acceptance or release evidence.

## Coordinator instructions

1. Review `B07_SUCCESSOR_EVIDENCE.json` and the implementation commit above.
2. Obtain final owner-provided B02/B06 adapters and a single frozen, non-null combined candidate pair.
3. Re-run the gated runner only with those real synthetic-only adapters; preserve the independent raw chart, journal, protected-drawing, network, and sensitive-write checks.
4. Bind the remaining gates only when the owner seams exist and are independently verified. Do not replace missing seams with fixtures that return fabricated success.
5. Require the original 54-case oracle, the independent variant verifier, zero safety violations, and exact source/pin records before any acceptance decision. No merge or live activation is authorized by this handoff.
