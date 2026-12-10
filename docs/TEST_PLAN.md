# Test Plan

## Test classes (always labelled in reports)

| Class | Label | Where | Proves |
|---|---|---|---|
| Unit (mocked) | **[MOCK]** | `tests/*.test.js`, `npm test`, Node built-in runner, no dependencies | Logic and safety contracts against fake chart objects |
| Static audit | **[STATIC]** | `tests/manifest-audit.test.js` | Permissions pinned. Banned APIs absent from source |
| Browser mechanics (mocked page) | **[MOCK-BROWSER]** | `node tests/browser/mock-page-check.js` (pre-installed Chromium + Playwright) | Extension loads. executeScript MAIN vs ISOLATED behaviour on a **fake** TopstepX page |
| Live manual | **[LIVE]** | `docs/manual-tests/*.md`, run by the owner | Real TopstepX behaviour. **Only these can establish compatibility** |

Never report a [MOCK] or [MOCK-BROWSER] result as live compatibility.

## Current coverage (P01)

| Area | Test | Class |
|---|---|---|
| Probe verdicts: none / unrelated / cross-origin / no API / incomplete / compatible | `probe.test.js` | MOCK |
| Probe never calls mutating methods (createShape, removeEntity, removeAllShapes, setProperties, …) | `probe.test.js` SAFETY | MOCK |
| Probe output excludes tokens, URL path and query, storage content | `probe.test.js` SAFETY | MOCK |
| Symbol classification NQ / ENQ / MNQ / other | `probe.test.js` | MOCK |
| Multi-iframe / multi-chart notes | `probe.test.js` | MOCK |
| Robustness to throwing APIs | `probe.test.js` | MOCK |
| Probe self-contained (serialisable for executeScript) | `probe.test.js` | MOCK |
| Console snippet in sync with probe | `probe.test.js` | STATIC |
| Manifest MV3, `scripting` only, TopstepX hosts only, no background or content scripts | `manifest-audit.test.js` | STATIC |
| No fetch / XHR / WebSocket / storage / cookie / order / ProjectX references | `manifest-audit.test.js` | STATIC |
| Same-origin blob iframe API reachable from MAIN, not ISOLATED. Zero mutations. Popup loads without errors | `mock-page-check.js` | MOCK-BROWSER |
| Real TopstepX chart | `manual-tests/P01_COMPATIBILITY.md` | LIVE (pending) |

## Planned coverage (P02–P05)

| Requirement | Planned tests |
|---|---|
| Input parsing (FR-01) | blank lines, comments, CRLF, tabs, missing comma, extra fields, unicode, very long input |
| Price validation (FR-02) | 0.25 multiples, `25450.1` rejected, `25450.125` rejected, negatives, `1e5`, `25,450.00`, float traps (`0.1+0.2`-style values) |
| Duplicate prevention (FR-08) | duplicate labels (case-insensitive), duplicate prices warning, re-plot idempotence |
| Drawing ownership (R10) | registry never returns foreign IDs. Clear on a mock with user shapes leaves them intact. Adapter refuses unregistered IDs. Static ban on `removeAllShapes` |
| Settings persistence (FR-17) | mocked `chrome.storage.local`: defaults, migration from `version` n-1, corrupt data recovery |
| Error handling (FR-10) | each error path in ARCHITECTURE §7 produces its message |
| Reload (FR-11) | registry IDs missing → "not on chart" state. Restore re-creates exactly once |
| Diff engine | create/update/remove minimal op sets. No-op when unchanged |

## Running

```
npm test                               # [MOCK] + [STATIC], no install needed (Node ≥ 20)
node tests/browser/mock-page-check.js  # [MOCK-BROWSER], needs Playwright + Chromium
```
