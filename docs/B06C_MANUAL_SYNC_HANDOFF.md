# B06-C / P04-C — Manual chart synchronization interface

Status: **draft, synthetic preparation only; do not merge or install.** Base Topstep PR5 0d3cf80d230a04be712745437a007fd8d29a1327 (includes PR4 fd1b14fa6a4592a7c13013ca9941316f2b7e0db6). Owner decision document Trade Brain main, blob b903a8aa128c7b52e0d7fc2708d8157ebd0cdb06. PR4/5 actual envelope/controller and test fixtures inspected. PR5 description is outdated; final guard is present but price-bearing; old automatic clearing remains. Neither is approved under D04/D05.

## Owned files and boundary

- p04/b06c/protocol.js — injected offline protocol/presentation service, explicit pair/inspect/sync/clear, nonce and pinned verification, reuses PR4 validateHeader/validateCurrent and P04 plan via that validator. Never invokes old createConsumer or old lifecycle controller. Mock fixture namespace only.
- p04/b06c/panel.html, panel.css, panel.js — inert browser shell and injectable UI. No manifest or runtime entrypoint, no fetch, provider access, chart access, storage or background worker. UI uses textContent, not HTML injection; no prices retained in presentation model. Local display render can be called on foreground ticks without I/O. Standalone HTML remains disabled until a mock service is injected.
- tests/b06c-interface.test.js — Node synthetic signing fixtures and spy lifecycle, fake DOM click wiring. Run node --test tests/b06c-interface.test.js. Existing CI uses npm test; exact-head hosted status must be checked separately.

## Handoff contract (proposal, not accepted ABI)

B06-A: PR4 header/purpose/nonce/audience/instance and original deadline fields remain provisional. Mock pairing port openMockPair returns mockOnly, independently pinned expected producer identity, verify(bytes,signature,key_id), exchange(request_nonce,audience,instance_id). No signing algorithm duplication: existing fixture ECDSA P-256 and canonical encoding reused. Producer must supply actual cross-language vectors, request authentication, independently verified context-readiness/coverage and signed original absolute deadlines. The mock exchange is not HTTP, does not implement actual client request authentication, and accepts only existing synthetic projections; it does not prove wire compatibility. Historical/report purposes reject. Existing envelope has no explicit readiness field; partial UI wording derives from rev0 with available session levels and unavailable categories, not a new authorization bit. Canonical context readiness and structural-selection evidence must be bound by producer and checked at final integration.

B06-B: proposed injected lifecycle.apply({plan,scope,recheck}) and lifecycle.clear({scope}), plus readJournal() metadata-only. Chart inspection port returns independently verified identity + chartId + generation. No old controller calls. Each mutation boundary must call recheck immediately before mutation, respect returned absolute deadline, revalidate scope and ownership, serialize with the corrected journal/lock and stop without automatic clear on rejection. Callback binds exact event/projection (conservatively rejects changed payload even if a legitimate response shortened its deadline); a fresh manual Sync is required on supersession. The interface checks callback usage but cannot enforce a dishonest/miswired lifecycle port; B06-B/B07 must verify all actual mutation boundaries. Clear must separately verify ownership, pending/recovery and exact scope even when disconnected; returns CLEARED only with explicit ownershipVerified result. Invalidation/failure must not clear. No durable writes here; durable nonsecret ordering and recovery are B06-B responsibility. In-memory watermark is per paired instance; restart/instance rotation and same-event retry semantics require integrated journal proof. Full producer/consumer race cannot be eliminated across processes; report stale/uncertain rather than current if a failure occurs. Existing lines may remain. Recheck never renews original expiry. No background sync, restore, retry or clear. UI reports fresh at last verified check, not continuous live verification.

## Minimum permission proposal (not a manifest edit)

Keep only the existing justified scripting/storage and exact Topstep practice-origin access pending owner review; evaluate owner-triggered activeTab as a narrower alternative if it can support the actual popup/iframe design without losing scope/ownership checks. Request no new broad chart hosts, tabs, clipboard, nativeMessaging, webRequest, arbitrary origin or background scheduler. For future approved loopback use an optional host permission limited to literal http://127.0.0.1/* if Chromium requires it; host pattern cannot enforce the port/path. Final code and listener must independently constrain exact configured port/path, method, Host, extension origin and identity, reject redirects, use bounded bodies/rates and no credentials in URLs. No exact port/path selected here: B06-A and owner must approve. Ephemeral pairing key/secret only in memory; metadata-only ownership journal owned by B06-B. No actual browser permission request or installation.

## Acceptance gates

1. Coordinator pins corrected B02 then B06-A producer contract and cross-language vectors.
2. B06-B pins corrected lifecycle/metadata-only journal including restart final proof, zero mutations on rejection/expiry, explicit ownership-only Clear. Agree callback, scope and ordering interfaces; no duplicate controller.
3. Integrate mock panel and producer ports on a separate approved branch; run B07 exact-head synthetic/Chromium tests including per-mutation callback, race, restart, no persisted price or secret, original user ID-set, malformed inputs and browser permissions.
4. Review exact manifest/port/origin and residual permissions before any separate owner-authorized practice chart test. No actual provider, listener, pairing, chart mutation, release or merge is authorized here.

No strategy rules or session boundary definitions changed. UI does not authorize trade entries. No CI/workflow, existing drawing/controller or extension manifest files changed.

## Current status after local verification and fixes (2026-12-17)

This section supersedes the statements in the paused checkpoint below that the tests were not executed or verified, and its C-R01 and C-R02 entries. The checkpoint is kept as history. Disposition is still **HOLD** for merge, installation and activation; independent review of the current local commit and hosted CI for that exact SHA are pending.

- Local tests have since been run. At `78dc0bf27d1ec0fe745cf727d32b31cdc0bfcd47` npm test passed 141/141; hosted run 50141081984 (attempt 2) succeeded for that SHA, while run 50141071264 did not start because of an account billing limit. Local mock-browser checks passed with all non-local network blocked. Later local commits are not pushed and have no hosted CI.
- Fixed in `3d9d880`: chart scope is rechecked after the exchange and journal read; re-pair requires a new explicit Inspect (C-R01); disconnect during Inspect binds nothing; an observed expiry latches the view as stale, so a clock rollback does not restore the fresh label (C-R02, view only).
- Fixed after `3d9d880`: an older parallel recheck can no longer move the event watermark backwards or past an invalidation; a recheck grants no permit once a sibling has failed or Sync has returned.

Remaining limits, not fixed:

- Re-pairing from instance A to instance B and back to A discards A's in-memory watermark, so an event of A invalidated earlier could be accepted again if the producer served it as current.
- A lifecycle.apply that never settles keeps the service busy: Inspect, Sync and Clear return ANOTHER_ACTION until the service is recreated, even after disconnect.
- A chart change after the last recheck is not detected by B06-C and Sync can report SYNCED. The B06-B port must guard chart scope at each mutation.
- An idle popup keeps showing fresh after expiry until something calls render() (C-R03).
- Expiry that was never observed before a wall-clock rollback is not latched; authorization has no monotonic clock.
- Sync does not wait for a recheck the port left un-awaited. That recheck grants no permit, but the port must await every recheck before mutating.

## Final bounded static review / paused checkpoint (2026-12-17)

**Disposition: HOLD — implementation candidate preserved, no merge or activation.** Exact implementation commit: `8e454d12c241eee4d3ff8e8e68875d1dd4f205f6` (parent PR5 `0d3cf80d230a04be712745437a007fd8d29a1327`), draft [Topstep PR7](https://github.com/jenozu/topstep/pull/7). This follow-up changes this Markdown handoff only; the five implementation/test blobs remain at the original pin. No speculative patch, test weakening, or explicit CI rerun. Existing workflow triggers on push and pull_request, so a documentation commit may itself enqueue normal CI; do not repeatedly retry it.

Coordinator independently confirmed original push run [50139261526](https://github.com/jenozu/topstep/actions/runs/50139261526) / job 154607058447 and PR run [50139298437](https://github.com/jenozu/topstep/actions/runs/50139298437) / job 154607170503 failed. Both job log downloads returned 404 BlobNotFound, step lists empty; check annotation retrieval was unavailable. No confirmed failing step, assertion, or root cause. No local execution or browser verification is claimed in this follow-up. The 15 B06-C test cases are authored, not verified passing. Static findings below are source-derived, **not** diagnoses of the hosted failure.

### Material findings and regression obligations

| ID | Static evidence / consequence | Required test or integration decision before acceptance |
|---|---|---|
| C-R01 | `protocol.js` disconnect() clears pairing but retains scope; pair() resets phase only. After re-pair, canSync becomes true with the earlier inspected scope. checkScope does re-read and compare identity, so this is not an unchecked chart switch, but the explicit rebind promised by the PAIRING_LOST UI text is not enforced. | Pair, inspect, disconnect, re-pair, attempt Sync without a new explicit Inspect. Define rebind policy with B06-B; require explicit inspection where pairing/session is lost. Test that disconnected ownership-verified Clear still works independently. |
| C-R02 | `view()` calculates freshness using clock() < last.deadline, without an expiry latch or monotonic-clock guard. A wall-clock rollback after expiry can make an expired successful snapshot display fresh again. request/recheck also depend on the injected clock and do not themselves establish monotonic time. | Inject time advance to equality, then rollback; no current status or authorization may reappear. Coordinate original lease and monotonic guard with B06-A/B; fail closed on time uncertainty. |
| C-R03 | `panel.js` only renders on mount, action completion or externally invoked render(). No foreground display tick is installed; a mounted idle popup can keep the old fresh text past expiry. After inspect() changes the scope, last snapshot remains visible, while panel identity displays the newly inspected chart and no separate old snapshot scope. | Mock-browser display-only expiry transition without any network/chart mutation; distinctly label residual snapshot scope on rebind. No scheduler for automatic sync/clear. |
| C-R04 | If lifecycle.apply partially mutates and then throws/stops on the first Sync, last is still null, so view() returns unavailable rather than stale/uncertain. On later failures it can only show the prior successful snapshot, not verified residual ownership. Mock apply/clear spies do not model partial operations or actual ID sets. | Integrated B06-B journal/ownership state must report pending/uncertain even without a prior success; test partial failures, user ID-set preservation, explicit recovery and no automatic clearing. |
| C-R05 | request() calls validateHeader against the in-memory watermark before readJournal(); it does not explicitly consult durable per-instance event/invalidation metadata. On restart, signed event order is not guaranteed by the UI seam's watermark alone (P04 plan checks canonical snapshot order, not the producer event). PR6 introduces journal.event. | On pinned B06-B contract, reuse one authoritative durable nonsecret watermark, test restart/re-pair/regression/invalidation/replay; never let revoked events become current. Avoid a competing journal or watermark writer. |
| C-R06 | fingerprint() includes meta/payload/states but not the signed readiness field introduced by PR6; partialContext is inferred from rev0 plus missing categories. This can miss context-only publications with all categories available and cannot itself prove signed readiness. PR4 baseline has no readiness field; PR6 validator is stricter, so integrated wire shape is not yet pinned. | Bind signed readiness and approved coverage/lifecycle evidence into the exact projection/currentness comparison; distinguish current context-only from reports and full-ready without heuristic authorization. Include all-categories-ready context-only case and differing readiness on same event. |
| C-R07 | apply() is handed a mutable copy of the plan and a recheck callback. checks>0 is verified only after apply returns, not before each actual create/update/remove, and can neither detect a port mutating before recheck nor prove every boundary was checked. This is an intentional untrusted-integration boundary, not a real drawing implementation. | B06-B must enforce authenticated currentness, exact immutable projection/scope, ownership, deadline, lock and pending state immediately before each mutation; B07 verifies zero mutation on rejects and per-boundary callbacks, including invalidation after first check. Document unavoidable cross-process race. |
| C-R08 | used nonce Set is capped at 4096 for the whole service instance and is not reset by disconnect()/pair(); UI can show paired but subsequent Sync rejects NONCE_GENERATION_FAILED permanently until service recreation. | Specify bounded pairing/session nonce lifecycle and explicit re-pair/restart behavior; preserve replay resistance and durable ordering. Test exhaustion/recovery without unattended retry. |

Additional verification limitations: the mock exchange tests server-signed responses, not HTTP/client request authentication; the standalone HTML has no service mounting entrypoint (buttons intentionally disabled), and protocol.js uses CommonJS/Node crypto and the existing Node validators. An approved browser-compatible packaging/verification adapter and actual mock-browser popup mount are still required; no installed extension, network, real pairing, real provider or chart access. UI shell and source isolation are verified statically; the spy test's zero apply/clear counts cannot certify real drawing API calls or user ID preservation. No new manifest/CI/runtime edits, no pricing strategy changes. Static review did not establish a deterministic failing assertion in the 15-test suite; only execution can establish that result.

### Exact local reproduction (authorized synthetic work only)

Use a clean detached worktree and Node 22 / Python 3.12 (same versions as the pinned workflow) on Ubuntu 24.04 or WSL/Linux. Commands assume an existing authorized clone; no credentials in URLs, no provider keys, no installed extension or real Topstep tab. Do not push. Stop on the first failing phase and retain its actual output; no repeated hosted reruns.

```bash
# From an existing authorized clone of jenozu/topstep:
git fetch origin feat/b06c-manual-sync-interface
git worktree add --detach ../topstep-b06c-repro 8e454d12c241eee4d3ff8e8e68875d1dd4f205f6
cd ../topstep-b06c-repro
git rev-parse HEAD
git status --short
node --version
python3.12 --version

# Fast isolated reproduction: built-in Node test runner; no npm install required.
node --check p04/b06c/protocol.js
node --check p04/b06c/panel.js
node --test tests/b06c-interface.test.js

# Then mirror pinned CI. Use a dedicated local virtual environment.
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
test "$(git hash-object live_first/vendor/live_contracts.py)" = 22ee6ddca72e6fd9330e33ffba255e226d6ab46a
test "$(git hash-object live_first/fixtures/ready.json)" = b6ff143b65671a8e04dd575e046b0fa9de7d6e37
test "$(git hash-object live_first/vendor/v1.schema.json)" = 70725add35f3c6bf74c70c563d97b4ba1d10862f
test "$(git hash-object p04/contracts_pr39.py)" = 89482623630ddaffcfbf9f082596e64557ee46c7
export RUNNER_TEMP="$(mktemp -d)"
python -m unittest p04.test_contextual -v
python -m p04.test_contextual --emit > "$RUNNER_TEMP/p04-projection.json"
P04_PROJECTION_FILE="$RUNNER_TEMP/p04-projection.json" npm test
python -m unittest discover -s live_first -p 'test_*.py' -v
python live_first/export.py live_first/fixtures/ready.json --contract-id SYNTH:MNQ:2026-12 --contract-name MNQZ26 --rollover-id synthetic-2026-12 --trading-date 2026-12-10 --now 2026-12-10T14:28:00Z --max-age 90 > synthetic-projection.json
```

Only when local synthetic browser execution is permitted, run the existing intercepted mock browser phase in the disposable worktree. It is the existing P03/P04 browser regression, not new B06-C browser mounting evidence. Do not load anything into the user's actual browser profile.

```bash
npm install --no-save --package-lock=false playwright@1.58.2
npx playwright install --with-deps chromium
node tests/browser/mock-page-check.js
node tests/browser/live-first-fixture.js
node tests/browser/p03-extension-check.js
node tests/browser/p04-extension-check.js "$RUNNER_TEMP/p04-projection.json"
```

If a failure is inherited, compare once against detached PR5 base (use the same Node/Python versions and relevant fixture generation steps, not the B06-C-only test which does not exist there):

```bash
git worktree add --detach ../topstep-b06c-baseline 0d3cf80d230a04be712745437a007fd8d29a1327
cd ../topstep-b06c-baseline
node --test tests/*.test.js
```

The pinned workflow is `.github/workflows/live-first-drawings.yml`; package.json maps npm test to node --test tests/*.test.js. Baseline comparison with the workflow's projection environment requires generating the fixture in the baseline worktree as above. Record exact SHA, platform, versions, command, exit code, actual test counts and first failure; keep only synthetic artifacts and redact any accidental sensitive information. Do not claim old green evidence for this pin.

### Outstanding integration checkpoints / resume conditions

- Trade Alerts PR48 B02 candidate `a8079838012f9390a58c854e969a1c6ded2aeb75` remains unaccepted. B06-A must follow corrected B02 coordinator pin, publish final authenticated projection contract, original absolute expiry and clock guard, verified identity, signed readiness, event ordering, request authentication, cross-language vectors and exact endpoint constraints.
- Topstep PR6 B06-B candidate `3fbf0bd29e9742b7481d7ac77bebdd7abf760661` remains draft and unaccepted. Agree one lifecycle owner, journal/event ordering, restart final proof, per-mutation recheck seam, explicit Clear and pending recovery. No old controller wiring or competing lifecycle implementation.
- B07 needs exact integrated mock test evidence on accepted A/B/C pins. Resolve C-R01–C-R08 under agreed ownership, browser-compatible verification, exact identity, original user ID sets, and signed currentness. No real practice acceptance until separately authorized.
- Minimum browser permissions remain a proposal only; exact manifest, loopback port/path, origin/identity, and actual permission grant require owner/coordinator review.

**Resume only after local execution or usable CI logs/evidence become available and the coordinator authorizes the next bounded correction/integration.** Preserve PR7 as open draft. No merge, release, actual transport, installed permission change, chart access, or additional implementation at this checkpoint.
