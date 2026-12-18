# B06 / P04-C — Persistence audit and coordinator handoff

Status: correction verified; security acceptance blocked. Reviewed code checkpoint `c0a92d5ede7775adf00bf2007962a2aedfc48747`; branch `fix/b06-p04c-node22-timeout-contract`; draft PR #8, base `recovery/b06-integration-1060835`. This documentation-only successor does not change the reviewed code or inherit a claim of new CI execution.

## Original correction evidence (archived PR description)

## Checkpoint
Exact base `10608353fdf1d9b48dd64af859c7164e2db49288`; successor head `c0a92d5ede7775adf00bf2007962a2aedfc48747` on `fix/b06-p04c-node22-timeout-contract`. One file changed: `tests/b06-integration.test.js` (no production code or B02/B07 files). Synthetic only; not merged.

## Root cause and correction
Original [run 50196804767](https://github.com/jenozu/topstep/actions/runs/50196804767) on Linux/Node 22 had 224/226 passing. Both timeout tests assumed 20 `setImmediate` turns sufficed for lifecycle state transitions. That is not a deterministic synchronization condition. The first successor test checkpoint `ccef9c6` improved the mid-apply recheck test (225/226), but the settled-lifecycle assertion still ran before the timeout latch continuation. Final `c0a92d5` synchronizes on lifecycle entry and authenticated request #3 before triggering timeouts, observes abandoned-port settlement, then verifies **only** `LIFECYCLE_UNSETTLED` is allowed until a fresh Inspect is required. The existing strict no-late-mutation and no-further-mutation assertions are preserved. No timeouts or publication deadlines were extended.

## Exact hosted execution
[Run 50198864804](https://github.com/jenozu/topstep/actions/runs/50198864804) completed SUCCESS on Ubuntu 24.04 / Node v22.23.5, all steps green; `npm test` **226 passed / 0 failed / 0 skipped**. Python contextual and live_first regressions, synthetic projections, mock browser fixture tests and artifact upload steps also passed. This is hosted synthetic evidence, not real chart acceptance.

## Independent source delta review
- `jenozu/topstep a224952..1060835` (single commit): `p04/mock-sync.js` introduces new-cutoff causal-evidence and fixed-bound checks; `p04/publication-envelope.js` refuses context readiness incompatible with structural content; test fixture readiness selects full analysis when structural lines are present; negative tests include R5 signatures and R11 freshness. No identified reduction to validity/lease restrictions in the reviewed delta. Independent runtime review remains separate.
- `jenozu/trade-alerts 7d6c7b1..e8d8a26` (single commit): solely `preparation/b06_a/test_protocol.py` changes, adding original-expiry, causal renewal, and context-status negative regression tests. No producer implementation changed in this delta. Producer execution on this assignment not independently rerun.

## Open gates
**Not accepted for live/browser safety:** browser tests serve synthetic pages but lack demonstrated global non-local request denial with an intentional failing canary. Full canary-backed browser acceptance remains outstanding. Independent reviewer sign-off remains outstanding. Owner decisions O5, O7, SR-03, restart/moved developing levels and production limit values remain open. Maintain all six B06-D01..D06 decisions. No provider/chart access, listener activation, permission changes or merge.

## Security review (archived PR comment 7826904971)

## Coordinator handoff — independent source/security review of c0a92d5
Frozen SHA `c0a92d5ede7775adf00bf2007962a2aedfc48747`. Reuse [run 50198864804](https://github.com/jenozu/topstep/actions/runs/50198864804), job 154814808677, Ubuntu 24.04 / Node 22.23.5, 226/226, Python and existing browser fixtures green. No new execution claimed.

Reviewed `p04/b06c/protocol.js`, `p04/b06c/lifecycle.js`, `p04/publication-envelope.js`, `p04/mock-sync.js` and browser route setup. Positive source findings: pinned signature/issuer/key/instance/audience/nonce checks, monotonic event watermark and invalidation tie, original minimum expiry, synthetic exact MNQ identity, explicit Inspect and owner Sync, timeout closes permit and blocks unsettled actions.

**New review blocker S1 (source finding, reproduction pending):** `mock-sync.js` `before()` awaits `permit()`; `permit()` checks held0, monotonic clock and granted.assert inside its own async continuation. A microtask can revoke authority or advance time between that check and the resumed `before()` chart call. The comment 'No await between these checks and the chart call' applies to chart observation only, not authority. Require deterministic synthetic interleaving regression and final synchronous authority/deadline/permit assertion immediately before mutation; do not extend validity. Also audit clear's disconnect/epoch behavior and timeout of pre-apply exchange/inspectChart; these are review questions, not confirmed defects.

**S2 network gate remains open:** mock-page-check routes only topstepx.com; live-first-fixture uses page-level routing; P03/P04 use context HTTP routing but no canary. Existing CI cannot establish global denial. Next eligible step: isolated synthetic security successor, run browser suite inside OS-level no-egress sandbox (dependencies preinstalled), add context-level catch-all deny except exact in-memory fake fixture fulfillment, block service workers or account for extension workers, and assert a deliberately denied https://canary.invalid request reaches deny handler and fails, with no real chart/provider access. Verify all four fixtures, record exact SHA/logs, repeat S1 race test and full suite. No merge or live activation. D01–D06 unchanged; O5/O7/SR-03/restart/production limits remain open. Independent reviewer sign-off not granted: this is a follow-up source review by the same assistant, not a separate reviewer.

## Retrospective persistence audit

- PR file list before this document: `tests/b06-integration.test.js` only. Original correction and CI evidence are remote; no missing implementation identified.
- Current conversation file inventory and mounted `/mnt/data` contain five user-supplied strategy/history text files, not generated B06 correction artifacts. No Git worktree in mounted data; current runtime is not a Git checkout. Previous ephemeral environments and owner workstation cannot be inspected.
- Project Library inventory and targeted prior-conversation retrieval found no attributable B06 correction downloadable Markdown/ZIP/CSV/PowerShell/Python artifact. Other workstream artifacts (B02, C01, C02, historical market data, earlier extension preview) are not authorized for this branch; do not copy private data. Generic handoff/traceability filenames require ownership confirmation before any transfer. Library listing paginated; no exhaustive historical deletion recovery claimed.
- Missing tracked artifact: PR-only correction/security handoff; recovered in this file from remote PR description and comment. No additional code or tests authored by this audit. No new execution claimed.
- Existing hosted run 50198864804 verified success at exact reviewed SHA; job 154814808677. New document commit must be verified by remote branch readback; its SHA is recorded by Git history, not self-referenced here.
- Next eligible assignment: isolated synthetic security successor to the reviewed code, deterministic S1 interleaving regression and S2 network-denial canary, then full suite and independent reviewer acceptance. Do not merge or activate. All owner gates unchanged.
