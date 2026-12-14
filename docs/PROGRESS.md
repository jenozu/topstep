# Progress

_Last updated: 2026-12-10_

## Current phase

**P01: Chart compatibility. ⏸ Awaiting the owner's live browser test (P01-05).**

## Phase summary

| Phase | Status | Notes |
|---|---|---|
| P00 Research & planning | ☑ Complete | Evidence below |
| P01 Chart compatibility | ◐ Diagnostic ready, live test pending | Mocked tests pass. **No live compatibility claimed** |
| P02 Proof of concept | ☐ Not started | Blocked by P01-05 |
| P03–P06 | ☐ Not started | none |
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
| Live TopstepX | **Not run** | LIVE: pending owner |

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

1. **P01-05:** live diagnostic report from the owner (practice account).

## Live First isolated synthetic checkpoint (2026-12-14)

P01-05 remains open. The newer assignment permits a synthetic fallback only; see [handoff](LIVE_FIRST_DRAWING_HANDOFF.md). No real chart adapter, host permission changes, or P02 acceptance. Initial Actions run 49390626169: upstream blob pins, 35 Node tests, seven Python tests and canonical projection passed; browser install failed on ubuntu-26.04 with the old Playwright pin. Runner pinned to ubuntu-24.04 and browser dependency updated; final-head result pending.
