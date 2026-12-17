# B06-B / B07 — Synthetic lifecycle and privacy checkpoint

Base: PR5 `0d3cf80d230a04be712745437a007fd8d29a1327`, including PR4. Owner decision source: Trade Brain main, B06 Owner Design Decisions and Implementation Handoff, blob `b903a8aa128c7b52e0d7fc2708d8157ebd0cdb06`.

## Implementation and boundaries

- D01: explicit mock owner gesture and fresh single-use signed request for each consumer Sync or recovery. Inspect is required for the exact current identity. Cached refresh is denied; no scheduler. Raw controller apply/restore are privileged synthetic test commands, not a live UI.
- D04: rejection, expiry, signed invalidation, disconnection and unknown state retain lines and mark status uncertain. Clear is a separate owner command, verified against the existing ownership registry, exact chart generation, original user IDs and markers; pending state blocks Clear. Partial failures stop, never auto-clean up.
- D05: durable finals are scope plus canonical IDs, not raw prices. Final prices remain in memory while the controller lives. Restart proof conservatively requires equality of the existing whole-projection fingerprint, complete final ID set and read-only verification of known owned final prices within the transaction. A changed whole projection, missing/hidden final evidence, altered readback or unavailable proof blocks mutation. No individual price hashes. An initial pending transaction with empty prior registry can recover only through explicit restore after an exact-baseline reload and identical projection fingerprint. After explicit Clear or a reload that loses known final drawings, same-scope restart proof may be unavailable; no guessing or silent reset. Recognized legacy price map is scrubbed when read, preserving registry and watermark. Malformed/unknown journal shapes fail closed; unknown storage needs explicit recovery, not deletion.
- D06: signed synthetic context readiness is distinct from strategy actionability. Context-only rev0 is supported, full-ready synthetic envelope is also supported. Session pairs are checked for completeness, labels, lifecycle and non-inversion; structural provenance/coverage remains the upstream canonical projector responsibility. The proposed full-ready wire name is not a verified B06-A contract. Reports never authorize drawing.
- Pairing keys/nonce state remain in memory. Disconnect revokes the consumer; a new mock consumer is needed for re-pair. Nonsecret event watermark persists with the journal. Existing original expiry and canonical ordering checks remain; local identity/authority and monotonic clock checked before further mutations. No claim of atomic cross-process currentness or actual trust/pairing protocol.
- No live transport, chart, extension permission or manifest edits. No release or merge. Local unpublished changes cannot be inspected through this remote connector; branch created from the pinned remote commit only.

## Evidence

PR5 hosted run 50004515332/job 154138577877 passed the synthetic workflow, including the old restart guard, but was not compliant with D04/D05. The first correction commit 36a1a3b0e03944b8fc3deefa81a45677f13b5dc9 push run 50138103627 failed; logs returned 404 and step list was empty, so root cause is unknown. Exact-head hosted and actual Node/browser evidence must be checked before acceptance. No safety acceptance checkbox is changed.

Regression coverage: retained stale state, ownerless actions, explicit Clear, legacy migration, metadata serialization, final readback, missing/corrupt proof, pending recovery, event replay, context-only pair validation, local disconnect during mutation. Existing signed envelope and ownership suites remain; old automatic removal assertions are replaced with zero-call assertions.

## Coordinator-directed static closeout — 2026-12-17

**Disposition: HOLD / implementation candidate only.** Implementation checkpoint `3fbf0bd29e9742b7481d7ac77bebdd7abf760661`; PR #6 remains draft and stacked on PR5 `0d3cf80d230a04be712745437a007fd8d29a1327`. This closeout is documentation-only; do not change code, tests, workflow, manifest, or acceptance flags. No manual CI rerun, merge, actual chart/provider access, transport activation, or installed permission changes. A documentation commit may trigger the existing push/PR workflow automatically; do not interpret that as an implementation correction.

### Evidence boundary

- PR5 historical successful hosted workflow: 50004515332, job 154138577877. It tested the old lifecycle, not D04/D05 compliance.
- Correction initial push: 50138103627 / 154602993402, failed. Exact implementation checkpoint push: 50138863037 / 154605666749, failed; PR run: 50138908312 / 154605819317, failed. Coordinator independently confirmed the logs return HTTP 404 BlobNotFound. No verified failed test, step, or root cause. Do not infer an infrastructure failure or blame an individual regression.
- Previous [MOCK diagnostic only] 69/69 test callbacks completed in a V8 compatibility shim, with substitute hash/signature/assertion/fs implementations; the Python projection path was not enabled and the browser workflow did not run. This is not a real Node/ECDSA, cross-language, browser, or security acceptance result. No additional execution performed in this closeout.
- [STATIC] Re-read approved owner handoff at blob `b903a8aa128c7b52e0d7fc2708d8157ebd0cdb06`, exact implementation sources, relevant test fixtures/suites and workflow. Remote PR6 head/base confirmed before this docs-only update. Unpublished local changes remain inaccessible.

### Bounded static findings (not CI diagnoses)

Line references below refer to the immutable implementation checkpoint, not subsequent documentation commits. The adverse interleavings/cases are source-derived and require targeted execution before a correction. No speculative patch is included.

| ID / severity | Source and finding | Required future regression / disposition |
|---|---|---|
| SR-01 / blocking | `p04/publication-envelope.js:98-124,129`; `p04/mock-sync.js:138-179,213-216`. Pairing is checked at entry, before awaiting the journal. Disconnect can complete while that read is suspended, but the old Sync continues without rechecking `paired`. Likewise a disconnect/invalidation during controller `read()` can advance the epoch before `attemptEpoch` is captured; the later `stale()` and guard capture establish a new epoch rather than preserving the initiating authority. With an inspected empty journal and valid fresh publication, a delayed attempt can reach mutation despite revoked pairing. | Hold a controllable journal-read promise in consumer and controller separately; disconnect/invalidate before release; assert exactly zero raw calls, false current status, no automatic retry, no cleared ownership. Existing disconnect-after-create test does not cover pre-mutation awaits. Do not integrate until resolved. |
| SR-02 / blocking | `p04/publication-envelope.js:111-116`; `p04/mock-sync.js:90-96,176-186,213-216`. A verified noncurrent event invokes invalidate, but a busy writer returns ANOTHER_WRITER; durable event/blocked state is not necessarily committed and consumer watermark is only advanced on non-STOPPED. Epoch revocation can stop the in-flight writer, yet the newer invalidation event can be lost across restart; older publication replay is then not reliably excluded by durable event ordering. | Interleave signed invalidation with a writer before and after candidate journal write; simulate restart/storage failure and replay older event with fresh nonce; prove durable latest invalidation and zero further calls. Distinguish pending state and replay safety. |
| SR-03 / blocking integration gap | `p04/mock-sync.js:54-71,146-170`. Frozen finals are keyed by supplied drawing ID. JS plan checks ID syntax, uniqueness and pair labels/state/price order, not the canonical derivation. In the same controller/scope, a signed malformed projection that changes a final pair's ID and price can bypass the old ID comparison; normal Sync reconciliation can replace the old owned line. Upstream Python projector validates canonical IDs, but the final producer/consumer seam is not pinned and the synthetic envelope alone does not prove canonical derivation or coverage. | Golden vector with wrong-but-well-formed ID and changed final price under same session/label; reject before any call. Pin the upstream canonical identity/provenance and narrow eligibility contract; never accept producer naming alone as proof. |
| SR-04 / blocking acceptance gap | `p04/mock-sync.js:194-203,219-223`. Inspect records `identityKey()` after awaited adapter/store operations, rather than the identity captured before Inspect; session/rollover/data-source changes with same displayed contract can falsely bind the later identity. `view()` and `expire()` check only a subset of the full identity fields; `view()` does not advance clockHigh on a successful read, so an observed forward tick followed by a smaller tick still above last mutation clock can report current. | Change exact scope during Inspect await, change each identity component independently after Sync, and observe forward-then-backward clock reads; require stale/uncertain and fresh owner Inspect/Sync. Exact chart generation still checked inside adapter; no claim that this alone causes unauthorized user-drawing mutation. |
| SR-05 / privacy/recovery review | `p04/mock-sync.js:98-115,153-166,176-186`. Legacy migration writes the converted record before validating bounded final ID count/scope and event shape; unknown/malformed top-level journals stop before scrub. A pending record replaces the committed projection fingerprint with candidate fingerprint; exception for no previous registry entries + restore is not explicitly restricted to first-ever transaction, although its scope is narrow and adapter still requires exact reload/baseline. | Inspect actual serialized legacy/corrupt records, migration write failures, hidden/cleared final drawings and pending recovery after prior committed scope. Prove no raw prices retained in recognized migrated state, no ambiguous proof accepted; unknown store must stop for explicit recovery, never silently reset ownership. Review proposed whole-projection proof with Coordinator. |
| SR-06 / verification scope | `tests/b06b-lifecycle.test.js:89-96` exercises disconnect during first create only. `tests/browser/p04-extension-check.js:16-24` executes unchanged P03 adapter through temporary mock MV3, not the corrected B06 consumer/controller. `tests/p04-sync.test.js:134-140` only exercises Python projection when P04_PROJECTION_FILE is set. | Real Node run with generated projection plus independent integrated browser/mock tests for B06-A/B/C. Passing existing P03 browser fixture is not B06-B lifecycle or authentication acceptance. |

[STATIC] Positive observations: invalidation/expiry/rejection paths no longer directly invoke Clear; the separate Clear path checks pending state and uses registry/marker/exact original drawing-set safeguards. Adapter checks local authority and expiry at repeated mutation boundaries after guard capture. Restart proof uses existing whole-projection fingerprint plus readback, not individual price hashes. These observations do not override SR-01–06 or demonstrate zero unauthorized mutations under all interleavings.

### Exact local reproduction (deferred; do not run repeatedly)

Use an isolated clean checkout of the implementation SHA, not latest main or the PR merge ref. Ubuntu 24.04 / Bash (or equivalent isolated Linux environment), Node 22, Python 3.12, LF checkout to match hosted workflow; Windows CRLF can cause the pre-existing pinned-adapter literal equality test to fail and must not be worked around by weakening assertions. Commands below are instructions for later authorized local execution, not evidence that they ran. Use only synthetic fixture inputs; do not use browser profiles, accounts, or real charts.

```bash
set -euo pipefail
git clone -c core.autocrlf=false https://github.com/jenozu/topstep.git topstep-b06b-repro
cd topstep-b06b-repro
git checkout --detach 3fbf0bd29e9742b7481d7ac77bebdd7abf760661
git rev-parse HEAD
git status --short
node --version  # 22.x
python --version  # 3.12.x
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
export RUNNER_TEMP="$(mktemp -d)"

# Exact workflow blob pins (stop if any differs).
test "$(git hash-object live_first/vendor/live_contracts.py)" = 22ee6ddca72e6fd9330e33ffba255e226d6ab46a
test "$(git hash-object live_first/fixtures/ready.json)" = b6ff143b65671a8e04dd575e046b0fa9de7d6e37
test "$(git hash-object live_first/vendor/v1.schema.json)" = 70725add35f3c6bf74c70c563d97b4ba1d10862f
test "$(git hash-object p04/contracts_pr39.py)" = 89482623630ddaffcfbf9f082596e64557ee46c7

python -m unittest p04.test_contextual -v 2>&1 | tee "$RUNNER_TEMP/p04-python.log"
python -m p04.test_contextual --emit > "$RUNNER_TEMP/p04-projection.json"
export P04_PROJECTION_FILE="$RUNNER_TEMP/p04-projection.json"
npm test 2>&1 | tee "$RUNNER_TEMP/node-tests.log"
python -m unittest discover -s live_first -p 'test_*.py' -v 2>&1 | tee "$RUNNER_TEMP/live-first-python.log"
python live_first/export.py live_first/fixtures/ready.json --contract-id SYNTH:MNQ:2026-12 --contract-name MNQZ26 --rollover-id synthetic-2026-12 --trading-date 2026-12-10 --now 2026-12-10T14:28:00Z --max-age 90 > synthetic-projection.json
```

If the full suite fails, preserve first failure output and exact environment, then use one focused run only if needed to isolate a known failed test (do not replace full suite or repeatedly rerun to obtain green):

```bash
node --test tests/p04-sync.test.js tests/b06-envelope.test.js tests/b07-safety.test.js tests/b06b-lifecycle.test.js 2>&1 | tee "$RUNNER_TEMP/b06b-focused.log"
```

Existing workflow's later mock-browser steps (only in an isolated, disposable mock environment once authorized for local execution; no actual chart or installed permission changes):

```bash
npm install --no-save --package-lock=false playwright@1.58.2
npx playwright install --with-deps chromium
node tests/browser/mock-page-check.js
node tests/browser/live-first-fixture.js
node tests/browser/p03-extension-check.js
node tests/browser/p04-extension-check.js "$RUNNER_TEMP/p04-projection.json"
test -f synthetic-drawings.png
```

Those are existing test-only dependencies and browser fixtures; review fixture interception before running, never point them at a real chart. Keep generated artifacts synthetic and uncommitted. Capture full exit codes, versions, SHA, failed test names, stack traces and applicable browser results. Stop at the first material failure; no test weakening, permission change or speculative correction.

### Integration dependencies and restart criteria

1. Coordinator supplies usable local Node/Python/browser execution evidence or readable CI logs for the pinned implementation; independently review SR-01–06 and agree bounded fixes/reproduction cases before code changes. Preserve the original implementation SHA and PR6 history.
2. B02 accepted corrected runtime checkpoint and B06-A pinned projection contract: exact MNQ identity, validated context-only rev0 vs full analysis readiness, canonical stable drawing IDs, same-cutoff structural provenance/coverage, original lease and provider/completed deadlines, event/sequence/revision/supersedes ordering, authenticated nonce/audience/instance currentness. No deadline extension and no historical report authorization. The current synthetic full-ready literal is provisional.
3. B06-C consumes approved lifecycle interface only after B06-A/B06-B pins: explicit Inspect/Sync/Clear/recovery, ephemeral re-pairing, mandatory authenticated permit near mutations, disconnect/revocation semantics and stale UI. Existing raw controller methods are privileged mocks, not a real trust boundary. No competing runtime/adapter changes; no installed manifest/permission expansion.
4. B07 independent review and integrated synthetic tests of the exact pinned A/B/C combination, including all adverse interleavings, corruption, restart, explicit Clear, cross-language encoding and actual zero unauthorized calls. Separate owner approval for any future real transport, provider or practice-chart verification. No merge/release or acceptance checkbox changes.

**Workstream concluded at static hold.** Await local execution or usable CI evidence and explicit Coordinator direction; do not auto-resume, poll, rerun CI, or expand scope.
