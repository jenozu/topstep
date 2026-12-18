# B06 / MVP1 — paired synthetic consumer handoff

**Task:** B06 / MVP1 Combined Consumer Integration. **Disposition:** ACCEPT-WITH-LIMITS for **signed synthetic consumer vector compatibility**; HOLD for complete paired runtime/B07 acceptance. No merge, live connection, endpoint, new installed permissions, actual chart operations, orders or production activation.

## Repository and exact checkpoints

- Repository `jenozu/topstep`; owner B06 consumer; branch `feat/b06-combined-consumer-v2` **pushed**; draft **[PR12](https://github.com/jenozu/topstep/pull/12)** targeting `integration/mvp1-synthetic`, open and unmerged.
- Exact base `1e733144e268e3b80e0df4bb37c4e38604aa3e17`; parent preserves accepted original `createManualSync` consumer `8d07e14c028c3175448785a69c6ccfcef96327b3`. Source ancestry/compare independently verified. Coordinator-owned Topstep PR10 remains the integration base; no PR10 edits.
- **Executed consumer code pin:** `e90d4f79928c6ad327b053aaa4c9620d1b6f5c11`. This document is updated separately with `[skip ci]`; do not substitute its documentation commit SHA for executed implementation evidence.
- Paired Trade Alerts integration coordination PR58 `c5d87b7bffb8d610151bed1fb06a027577942258`; B02 accepted runtime `663ac523c49615f391dcf15cf71307d51e0a98a2`; standalone producer prototype `e8d8a266d093abe76b4a20da5f263b404dd74edb`.
- **Published disabled B02/B06 producer candidate:** Trade Alerts draft [PR59](https://github.com/jenozu/trade-alerts/pull/59) `dcfdb460d975d6892ae1708c89551f2db5083f17`, green targeted CI. PR59 is **not merged or accepted as combined release**; only the coordinator may pin integrated acceptance.
- Independent QA Topstep PR9 `cc52deb0c702b7ffa9d5fbc44592f30f88c0518c`, accepted security Topstep PR3 `05bb8e4c21dbd95f15041f849e347b095ee74309`, Trade Alerts A06 `72fb28978a290a6a6e00ddf96680ca694eb92473`, Trade Brain [PR13](https://github.com/jenozu/trade-brain/pull/13) `6ecc6d69d98f88526cb245e3ec823a5e2fc6f72b`. Coordinator's combined_candidate remains null.

## Changed files and scope (no duplicate consumer)

1. `p04/b06c/wire.js`: add `authenticatedMockPairPort` to the **existing** pairing/HMAC wire implementation; it verifies independently pinned P-256 key and signed transcript, emits exact canonical authenticated request bytes to an **injected** disabled in-process `exchangeWire`, and yields the returned producer response to the unchanged `createManualSync` validator. No socket, HTTP, background listener, polling, storage, browser permissions or new consumer.
2. `tests/b06-combined-wire.test.js`: four tests for standalone Python B06-A v2 signed golden vectors, exact fixture Git blob and HMAC request bytes, pairing tamper rejection, existing mock lifecycle permit followed by signed supersession after exactly one authorized create, and malformed/unsigned/historical refusal with zero mutation.
3. `tests/fixtures/b06-runtime-vectors.json`: exact unmodified `preparation/b06_a/runtime_vectors.json` from PR59, Git blob `2c3c3caf8c5bb18277eefcaa29ede962b2ce8836`. Fixture test-only scalar/key, synthetic MNQ; no market data or secret.
4. `tests/b06-runtime-cross-language.test.js`: verifies PR59 runtime-derived signature, original min-expiry, canonical request wire fields, exact `MNQZ26` / `SYNTH:MNQ:2026-12` source identity, invalidation/supersession/negative projection gates, forgery refusal; drives the **existing** `createManualSync` and `createSyntheticLifecycle` with Python-signed current/recheck/superseded vectors. After one authorized mock create, signed supersession stops further writes and preserves user IDs and pending journal.
5. This documentation handoff only. No runtime lifecycle, chart engine, persistence, extension manifest or producer code modified.

### Contract and vector equality

- Contract exactly `schema_version: 2`, `purpose: current_contextual_projection`; P-256/SHA-256 signed canonical sorted ASCII, nonce/audience/instance binding, authoritative currentness, original signed publication deadlines.
- **Original protocol vectors:** Topstep `tests/fixtures/b06-contract-vectors.json` and Trade Alerts `preparation/b06_a/contract_vectors.json`, identical Git blob `e0d9df192a4bc4db7d1f52fdc1d3ab63226a1f45`.
- **B02 runtime vectors:** Topstep `tests/fixtures/b06-runtime-vectors.json` and Trade Alerts `preparation/b06_a/runtime_vectors.json`, identical Git blob `2c3c3caf8c5bb18277eefcaa29ede962b2ce8836`. Python-generated and signed fixture responses, **not** a running Python-process-to-JS consumer connection.
- Strict canonical MNQZ26 contract ID from accepted B02: `SYNTH:MNQ:2026-12`. No guessed alias, relabelled contract, real feed or inferred strategy structure. Context-only rev0 shows independently validated eight session lines, with structural categories unavailable.

## Actually executed evidence

**Consumer:** GitHub Actions `Synthetic drawing checkpoint` **run [50354297851](https://github.com/jenozu/topstep/actions/runs/50354297851), job 155339428622**, exact checkout **`e90d4f79928c6ad327b053aaa4c9620d1b6f5c11`**, completed **SUCCESS**. Focused B06 **68/68**; full Node **243/243**; zero failed/skipped; includes both new runtime-vector tests and four prior cross-language tests. Python contextual/live_first, exact upstream Git blobs, kernel/browser network denial and local synthetic browser fixtures, screenshot artifact upload all succeeded. Logs inspected, not an authored-test claim.
**Producer:** PR59 exact `dcfdb460d975d6892ae1708c89551f2db5083f17`, workflow **run [50354187112](https://github.com/jenozu/trade-alerts/actions/runs/50354187112), job 155339040966**, completed **SUCCESS**: 26/26 standalone protocol, 8/8 runtime adapter (including actual B02 Orchestrator negative-path fail-closed test), original and runtime Node P-256 cross-language vectors passed. An earlier PR59 failure was a test import-path configuration problem; producer owner corrected its dedicated workflow. No competing producer edits by B06.
**Inherited safety:** accepted consumer `8d07e14c` previous green 68/68 focused and 237/237 full run 50341728243; S1 negative control 50325703134; producer standalone 26/26 previously run 50325767597. These exact checkpoints are reused. No separate manual broad reruns launched. Inherited CI automatically executed broad suites on code pushes; earlier in-branch test-only failures were corrected without weakening production safety.

## Preserved boundaries and limitations

- Explicit verified Inspect, owner Sync and separately verified explicit Clear; no auto-clear; one authenticated currentness request/recheck immediately before every create/update/remove; signed expiry min(server/provider/completed), strict equality and no renewal; exact MNQ identity; original protected user IDs; metadata-only pending journal; authoritative final restart proof; no speculative recovery, resumed timed-out mutation or stale fresh label.
- No `createManualSync`, `p04/mock-sync.js`, `lifecycle.js`, `publication-envelope.js`, persistence, manifest, provider/runtime or production code changed.
- **Remaining integration dependency:** tests consume offline Python-generated fixed signed vectors and a mock in-memory `exchangeWire`. PR59 now publishes the disabled canonical producer runtime adapter, but there is **no live or dynamically coupled Python runtime-to-JS consumer process** at this checkpoint. Do not represent vector interoperability as full 54-ID integrated B07 acceptance. Producer source is approved for candidate verification only, not final release.
- Moved developing-level restart equivalence and multi-instance durable watermark cross-process case remain fail-closed. Cross-process invalidation between final recheck and a chart call cannot be mathematically excluded; no distributed atomicity claim. O7 exact policy, production limits, final endpoint/manifest and practice approvals remain separately gated.
- No confidential data, real signed credentials, price payload persistence, broad permissions, live listener, account activity, production, merge or activation.

## B07 independent adapter handoff and resume

1. B07 QA owner reviews this draft PR12 and exact tested `e90d4f79928c6ad327b053aaa4c9620d1b6f5c11`, unchanged existing lifecycle and both exact vector blobs. Trace one verified mutation, signed supersession, pending recovery and zero automatic Clear.
2. Coordinator freezes paired accepted producer PR59 and consumer PR12 SHAs and schema-v2 contract, then chooses a **disabled in-process** dynamic exchange test harness on authorized code ownership; no new consumer, listener or broad permission changes. If PR59 producer changes, re-pin exact vector blob and rerun **only affected** targeted cross-language verification.
3. B07 executes remaining 12 integrated adapter gates and 54 unique scenario IDs/all variants on exact paired candidate with raw synthetic permit/mutation/ownership/network/storage traces and independent oracle, reusing 171 isolated prior evidence. B03 report remains non-actionable and cannot authorize plotting. Coordinator alone reconciles combined branches; B08/B09 and owner activation/manifest gates remain HOLD.

**Disposition:** B06 consumer-side synthetic contract interoperability **ACCEPT-WITH-LIMITS**, integrated MVP1/B07 **HOLD**. PR12 unmerged, no live connection or extra permissions. All implementation and handoff artifacts published on GitHub; code at exact tested SHA above, documentation at later SHA explicitly distinguished.