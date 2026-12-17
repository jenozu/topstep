# Progress

_Last updated: 2026-12-16_

## Current phase

**P02: Nine owner-requested live checks and visual acceptance complete for MNQH27. P03 implementation checkpoint; automated and owner acceptance pending; legacy checklist gaps separately tracked.**

## Phase summary

| Phase | Status | Notes |
|---|---|---|
| P00 Research & planning | ☑ Complete | Evidence below |
| P01 Chart compatibility | ☑ Accepted for MNQ | Owner report and authorization below |
| P02 Proof of concept | ☑ Owner-requested 9/9 live checks accepted | Final visual confirmation received; legacy checklist gaps remain |
| P03 | ◐ Implementation checkpoint | Synthetic practice-only manager; exact-head CI and owner acceptance pending |
| P04 | ◐ Offline implementation only | B05 synthetic draft; B06 gated |
| P05–P06 | ☐ Not started | none |
| P07 | Planning only | none |

## P00 evidence

- Repo state: `jenozu/topstep` had no commits on the working branch (empty repository).
- Reference repo cloned at `3b178cf44f0bc9aedb5fcf6f87b5ed48cacca1fb`. Licence verified MIT. Full analysis in `REFERENCE_REPO_ANALYSIS.md`.
- Trading-related modules identified and excluded: `api-client.js`, `network-interceptor.js`, `order-context.js`, `smart-dom-observer.js`.
- All planning docs created (see CHANGELOG 0.0.1).

## P01 evidence so far

| Check | Result | Class |
|---|---|---|
| `npm test` | 17/17 pass | MOCK + STATIC |
| `node tests/browser/mock-page-check.js` | PASS: main=`COMPATIBLE_CANDIDATE`, isolated=`API_NOT_FOUND`, mutations=0, popup errors=0 | MOCK-BROWSER (fake page) |
| Live TopstepX | Accepted for MNQ | LIVE: owner report below |

## Live results (to be filled in from the owner's report)

| Question | Answer |
|---|---|
| Chart iframe found? id pattern? | pending |
| iframe src scheme / origin | pending |
| Same-origin access from parent | pending |
| `tradingViewApi` present | pending |
| createShape / removeEntity / getShapeById / getAllShapes | pending |
| MAIN world required | pending (expected: yes) |
| Library version | pending |
| NQ symbol string / MNQ symbol string | pending |
| Multi-chart behaviour | pending |
| Exact TopstepX hostname(s) | pending |

## Risks & uncertainties

| ID | Risk | Impact | Mitigation |
|---|---|---|---|
| U1 | `tradingViewApi` is an undocumented TopstepX internal. It may be renamed, removed or made cross-origin | Extension stops working | Diagnostic-first design. Clear error message. Maintenance guide (P06) |
| U2 | `createShape` may return a Promise (newer library versions) | Wrong ID stored | Adapter always `await`s |
| U3 | Label: `text` top-level vs inside `overrides` | Labels missing | P02-02 tests both |
| U4 | Visibility toggle: no documented `visible` override for shapes | FR-14 harder | Fallback: remove and re-create from storage |
| U5 | Reading properties back from shapes may be restricted | Second ownership check unavailable | Registry-only ownership, documented |
| U6 | `disableUndo: false` lets Ctrl+Z remove our lines silently | Registry drift | Test `disableUndo: true`. Existence check before acting |
| U7 | Multi-chart layouts: `activeChart()` only covers one | Lines on wrong chart | Use `chartsCount()` / `chart(i)`, with explicit chart choice in UI |
| U8 | Symbol format unknown (`CON.F.US.ENQ…` vs `NQZ6`) | NQ/MNQ detection | Probe reports the raw symbol. Classifier adjusted after P01 |
| U9 | TopstepX may run integrity checks on page globals | Unknown | We only call public chart methods. No patching |
| U10 | Exact TopstepX host (apex vs subdomain) | Over-broad host permission | Narrow after P01 (P01-07) |
| U11 | Page reload clears lines (`disableSave: true`) | Owner must restore | Restore prompt (FR-11). Intended trade-off for no orphans |

## Blockers

1. **P02:** no remaining owner-requested live acceptance checks. Original label-placement A/B and dedicated P02 mock-browser verification remain separately tracked; see live evidence.

## Live First isolated synthetic checkpoint (2026-12-14)

P01-05 remains open. The newer assignment permits a synthetic fallback only; see [handoff](LIVE_FIRST_DRAWING_HANDOFF.md). No real chart adapter, host permission changes, or P02 acceptance. Initial Actions run 49390626169: upstream blob pins, 35 Node tests, seven Python tests and canonical projection passed; browser install failed on ubuntu-26.04 with the old Playwright pin. Runner pinned to ubuntu-24.04 and browser dependency updated; final-head result pending.

## P01 owner acceptance and P02 controlled harness (2026-12-15)

- [LIVE, owner reported] MAIN COMPATIBLE_CANDIDATE, ISOLATED API_NOT_FOUND; topstepx.com same-origin blob iframe tradingview_24c37, single chart index 0, MNQH27, 77 drawings, TT v33.0.0. All prior drawings untouched per owner. NQ and multi-chart not tested.
- Written Topstep support reply dated Dec 9 reviewed via owner screenshot: approval limited to visual horizontal price lines with no trade-data access or order interaction. Owner explicitly approved P02; ineligible Combine attested as practice. No account data inspected.
- P02 harness separate, apex-only scripting permission, no runtime dependencies or background. Historical P01 diagnostic unchanged; disable it before P02. P01 live acceptance supersedes earlier pending entries for MNQ only. P02 live acceptance pending, no merge. See docs/manual-tests/P02_CONTROLLED.md. Mock/static tests added; results must be verified at exact new head. No production adapter, P03/P04 work, or upstream pin changes.

### P02 initial live observation and recovery (2026-12-15)
- [MOCK/STATIC, owner Windows] 42/42 tests passed at 6c0371e.
- [LIVE, visual/owner] One blue assistant INITIAL horizontal line rendered at 26400; popup report lost on close, stop reason unknown. Owner refreshed; assistant line disappeared, layout visually unchanged. Full lifecycle and baseline fingerprint reload remain unverified.
- Recovery 0.2.1: persistent extension test window, read-only baseline preflight, bounded assistant-only readback diagnostics, no relaxed checks or additional permissions. New tests pending exact-head verification.

- [MOCK/STATIC, owner Windows] 44/44 at 485f3b1. [LIVE] 0.2.1 create returned unique assistant ID, 77 original IDs preserved, exact label/price/color/width/style readback. STOPPED because showLabel absent. 0.2.2 permits only absent visibility readback with explicit visual check; present false/malformed remains blocked. Preflight fingerprint bound to lifecycle. P02 not yet accepted.

### P02 v0.2.2 live programmatic verification

All nine owner-requested programmatic checks passed at cfc75d6; reload matched original 77-ID fingerprint and temporary ID absent. CI run 49478121809 successful. Final visual acceptance received 2026-12-15: owner confirmed orange dashed labelled line before refresh and unchanged original layout afterward; see [P02 live verification](P02_LIVE_VERIFICATION.md). No P03 code, no merge.

## P03 implementation checkpoint

Separate `p03/` MV3 extension; explicit actions, synthetic fixture only, original P02 untouched. Durable metadata-only registry and pre-injection pending latch, original ID-set SHA-256, chart generation digest, verified returned IDs plus random label marker, category filtering, bounded readback, explicit restore after reload. No provider data or payload persistence. P02 legacy A/B and dedicated mock-browser gaps remain. No live or automated test result claimed until exact-head evidence. See [consolidated practice acceptance](manual-tests/P03_DRAWINGS.md). P04 contextual handoff read at trade-alerts `12f9a183d0bd6485d4fa9e69c7acc7e9343a533d`; no upstream edits. P04 must use independent sidecar eligibility and lease, never strategy scenarios or stale union; synthetic IDs here are not upstream canonical IDs.

P03 first implementation `56de9f1b8fced9074b0d082fe52fba3fdd969e64`: [CI 49615235418](https://github.com/jenozu/topstep/actions/runs/49615235418) job completed successfully (MOCK/STATIC Node and Python, existing MOCK-BROWSER fixtures). Follow-up adds panel storage-journal and response-validation tests, strict UUID validation and local lease status; final-head CI remains pending until independently checked. No live P03 acceptance claimed.


### P03 live acceptance interruption (2026-12-16)

- [LIVE, owner reported] Step 1 accepted at 1aaac118822fe7d3e6151ded37d6d89966fdc868 (60 Node / 7 Python; PR CI 49622499787 and push CI 49622489299 passed). Extension opened; initial read-only Inspect returned INVALID_REGISTRY. No mutation commands performed. Step 3 blocked; preserve chart and storage.
- Root-cause hypothesis: Chromium argument conversion may strip explicit null registry. Prior mocks bypassed the real boundary. P03 0.3.1 uses JSON string transport and rejects malformed present storage; registry schema and ownership verification unchanged. New Node and real MV3 mock-browser regressions require exact-head CI and owner confirmation. P04 agent: hold; transport now string; no upstream edits or P04 work.

## P04 B05 isolated offline checkpoint (2026-12-16)

P03 baseline f5f2e574; independent mock-only context adapter and reconciliation on feat/live-first-p04-contextual-sync. See [P04 handoff](P04_CONTEXTUAL_SYNC_HANDOFF.md). No actual activation; B06 blocked by P03 owner acceptance, accepted upstream publication/lease metadata and scoped transport authorization. P05 not started. Exact-head CI required; earlier full P04 workflow 49844215399 succeeded at 73d703a4. The earlier P03 hold remains applicable to actual browser integration, not this owner-authorized offline branch.


## B06-B lifecycle/privacy synthetic correction (2026-12-17)
Owner-approved D01/D04/D05/D06 correction isolated from PR5; see [B06-B handoff](B06B_LIFECYCLE_HANDOFF.md). Exact-head CI and integrated B06-A/B/C verification remain open. No actual chart/transport/permissions/merge authorization.

## B06 integration candidate (2026-12-17)
[MOCK] B06-B and B06-C merged and wired on contract v2; see [B06 integration](B06_INTEGRATION.md). Independent review, hosted CI and browser verification open.
