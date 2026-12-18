# B06 / MVP1 — combined consumer integration handoff

**Status:** consumer-side synthetic adapter preparation complete and verified; combined producer/runtime integration **HOLD** until the B02 producer owner publishes the exact signed canonical projection seam. No merge, endpoint, permissions, provider, actual chart, order or live activation authorized.

## Ownership and checkpoints

- Task: B06 / MVP1 Combined Consumer Integration (existing consumer only).
- Repository: `jenozu/topstep`; isolated development branch: `feat/b06-combined-consumer-v2`; draft PR targets `integration/mvp1-synthetic` draft PR **#12** https://github.com/jenozu/topstep/pull/12 (OPEN, unmerged).
- Exact base: `1e733144e268e3b80e0df4bb37c4e38604aa3e17`; first parent: accepted consumer `8d07e14c028c3175448785a69c6ccfcef96327b3`. No changes to `createManualSync`, chart controller, lifecycle, restart journal, browser manifest, extension or production code.
- **Exact executed implementation pin:** `0b665811a5cbf65944a7b2a59772462dac199eae`.
- Trade Alerts combined coordination branch: PR58 `integration/mvp1-synthetic` @ `c5d87b7bffb8d610151bed1fb06a027577942258` (pin-only, not a signed runtime seam). B02 accepted synthetic runtime dependency: `663ac523c49615f391dcf15cf71307d51e0a98a2`; standalone Python B06-A producer: `e8d8a266d093abe76b4a20da5f263b404dd74edb`.
- Topstep B07 independent QA PR9 `cc52deb0c702b7ffa9d5fbc44592f30f88c0518c`; Topstep accepted security PR3 `05bb8e4c21dbd95f15041f849e347b095ee74309`; Trade Alerts accepted A06 `72fb28978a290a6a6e00ddf96680ca694eb92473`.
- Trade Brain coordination PR13 @ `6ecc6d69d98f88526cb245e3ec823a5e2fc6f72b`. Integration pin manifest remains coordinator-owned; combined_candidate is null.

## Changes and scope

1. `p04/b06c/wire.js`: added `authenticatedMockPairPort`, a minimal in-memory port using **existing** pinned pairing, transcript signature verification, request-key HMAC and canonical bytes from `requestBody`. It passes raw authenticated request bytes into an injected mock producer `exchangeWire` and returns its result unchanged. It never creates a socket, listener, URL, background polling, storage write, chart command or second consumer.
2. `tests/b06-combined-wire.test.js`: four bounded tests for Python-generated signed golden vectors, exact Git blob identity and request HMAC bytes; independently pinned pairing/tamper refusal; actual `createManualSync` + `createSyntheticLifecycle` mock-chart mutation after a valid Python-signed currentness permit, followed by signed supersession stopping subsequent writes while preserving pending recovery and all user IDs; malformed, unsigned and historical/report wire refusals with zero mutation.

Identical vector blob **`e0d9df192a4bc4db7d1f52fdc1d3ab63226a1f45`** was independently fetched in both repos (`tests/fixtures/b06-contract-vectors.json` and `preparation/b06_a/contract_vectors.json`). Contract `schema_version=2`, `purpose=current_contextual_projection`. Signed responses are genuine Python-generated vectors, not dynamically signed by this adapter.

All accepted safeguards remain unchanged: explicit Inspect / manual Sync / explicit ownership-verified Clear, original minimum of server/provider/completed expiries, strict no-renewal, new nonce for every recheck, scope and event watermark checks, per-mutation permission assertion, exact synthetic MNQ identity/rollover/session, owner-only shape removal, metadata-only journal, pending recovery, timeouts and fail-closed restart. No historical report authorizes a plot.

## Executed verification (actual hosted log)

- GitHub Actions `Synthetic drawing checkpoint` run **50353666673**, job **155337229781**, exact implementation checkout `0b665811a5cbf65944a7b2a59772462dac199eae`: **SUCCESS**. Focused B06 **68/68**, full Node **241/241**, zero fail/skipped. Python contextual/live-first, exact upstream blob pins, isolated browser fixtures, kernel/browser network denial canary and artifact upload all **SUCCESS**. New vector and signed mutation tests included; no separate dynamic Python-process runtime integration is claimed.
- Reused prior exact accepted safety run 50341728243 / job 155295767504, 68 focused / 237 full, S1 negative-control run 50325703134, producer 26/26 run 50325767597. The hosted workflow runs its full suite on pushes; no additional manual full-suite rerun was requested.
- Earlier intermediate runs on this branch failed *only* because the new test miscomputed the Git blob hash without its header and tested a future-dated vector before advancing the synthetic clock. Corrected those test fixtures, **not** lifecycle rules or assertions. Final 241/241 proves correction; no outstanding observed product regression.
- CI warning: GitHub runner reports Node20-based action versions forced onto Node24. Non-failing maintenance warning, not a B06 acceptance waiver.

## Dependencies, limits, B07 handoff

- **Producer-owner dependency:** PR58 has no accepted B02-runtime-to-B06-A projection/signing adapter yet. Do not bind a guessed provider, canonical publication shape, original lease, instrument mapping or real endpoint. When that exact checkpoint is committed and coordinator-pinned, replace only the injected `exchangeWire` implementation with the approved **disabled synthetic in-process** producer port; do not change `createManualSync` or duplicate validators.
- Cross-language validation **completed for signed fixture vector interoperability**, request authentication and a one-mutation/supersession lifecycle. **Not yet executed**: dynamically generated producer response to all 100+ per-mutation requests, revision/replay/expiry from the integrated B02 runtime, genuine cross-process transport and multi-instance semantics. B07 must execute its remaining 12 integrated adapter gates and all 54 scenario IDs / variants with observed traces on exact paired SHA; reuse the 171 isolated evidence without presenting it as integrated acceptance.
- Existing unsupported moved-developing restart equivalence and multi-instance durable event watermark cases remain fail-closed. No unsafe restart fallback, raw final-price persistence, auto-Clear, broad permissions, real connection or merge.
- Owner decisions D01–D06 remain binding; O7 exact definition and production thresholds/manifests remain separate gates. B07 owner must independently review this exact implementation pin and golden vector blob, then record raw trace evidence.
- Next eligible work: after Trade Alerts B06-A projection seam is published, coordinator freezes exact producer and dashboard dependency pins; B06 owner binds/executes bounded positive and negative dynamic producer exchange; B07 executes full integrated matrix; coordinator decides acceptance. No other owner files modified.

## Repository persistence

This document is a non-sensitive GitHub-published handoff. The tested implementation SHA precedes this documentation-only commit; its successful CI evidence is not claimed for any later untested code. All implementation files are committed and pushed, no unpublished files or secrets. Draft PR remains unmerged.