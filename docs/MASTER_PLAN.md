# Master Plan

Status legend: ☐ todo · ◐ in progress · ☑ done (evidence required) · ⛔ blocked · ⏸ awaiting owner

**Rule:** a task is ☑ only with evidence (commit, test output, or the owner's written browser confirmation).
**Manual checkpoints (⏸)** stop all work until the owner reports results.

---

## P00: Research & planning

| ID | Task | Depends | Acceptance criteria | Status | Evidence |
|---|---|---|---|---|---|
| P00-01 | Inspect current repo | none | State documented | ☑ | Repo was empty (no commits) on 2026-12-10 |
| P00-02 | Clone and read reference repo | none | All source files reviewed | ☑ | REFERENCE_REPO_ANALYSIS.md (commit `3b178cf`) |
| P00-03 | Verify reference licence | P00-02 | Licence identified, notice preserved | ☑ | MIT. THIRD_PARTY_NOTICES.md |
| P00-04 | Identify chart-drawing functions | P00-02 | Functions listed with line refs | ☑ | REFERENCE_REPO_ANALYSIS.md §4 |
| P00-05 | Identify and exclude trading functionality | P00-02 | Exclusion list. Static bans in tests | ☑ | Analysis §6. `tests/manifest-audit.test.js` |
| P00-06 | Document required permissions | P00-04 | Permission table | ☑ | SECURITY.md §3 |
| P00-07 | Create planning documents | none | All 11 docs exist | ☑ | See CHANGELOG 0.0.1 |
| P00-08 | Identify technical uncertainties | P00-04 | Risk register | ☑ | PROGRESS.md "Risks & uncertainties" |

## P01: Chart compatibility (read-only)

| ID | Task | Depends | Acceptance criteria | Status | Evidence |
|---|---|---|---|---|---|
| P01-01 | Build read-only probe | P00 | Detects iframe, origin, API, method map. Never mutates | ☑ (mocked) | `diagnostic/probe.js`. 13 mocked tests pass |
| P01-02 | Diagnostic MV3 extension | P01-01 | Runs probe in MAIN and ISOLATED worlds, shows verdict | ☑ (mocked) | `diagnostic/`. `tests/browser/mock-page-check.js` PASS on fake page |
| P01-03 | DevTools console snippet alternative | P01-01 | Same probe code, generated | ☑ | `diagnostic/console-snippet.js`. Freshness test |
| P01-04 | Manual test instructions | P01-02 | Step-by-step guide | ☑ | `docs/manual-tests/P01_COMPATIBILITY.md` |
| P01-05 | **Owner runs diagnostic on live TopstepX (practice account)** | P01-04 | Owner returns the JSON report | ☑ (MNQ only) | Owner report 2026-12-15 |
| P01-06 | Record live verdict: iframe access, MAIN-world requirement, method availability, version, hosts | P01-05 | PROGRESS.md updated with real results | ☑ | PROGRESS.md owner report |
| P01-07 | Narrow host permissions to the confirmed origin | P01-06 | Manifest updated | ☐ | none |

**P01 accepted for MNQ by owner.** Historical diagnostic permissions unchanged; new P02 manifest restricted to confirmed apex host. P02 live owner checkpoint closed for the nine owner-requested checks. NQ/multi-chart untested.

## P02: Proof of concept (practice account only)

| ID | Task | Depends | Acceptance criteria | Status |
|---|---|---|---|---|
| P02-01 | Chart adapter `createLine(price, label, color)` (self-contained MAIN function) | P01-06 | Returns entity ID. Mocked tests | ☑ |
| P02-02 | Label placement test: `text` top-level vs inside overrides | P02-01 | Owner reports which one renders | ☐ |
| P02-03 | `removeLine(id)` by our ID only | P02-01 | Mocked ownership tests | ☑ |
| P02-04 | Read-back test: can we read `getProperties()` / `getPoints()` of our shape? | P02-01 | Determines the second ownership safeguard | ☑ |
| P02-05 | PoC popup button "Draw test line" / "Remove test line" | P02-01..03 | Works on a fake page in Chromium | ☐ |
| P02-06 | **Owner: draw → verify → remove. Pre-existing user drawing remains** | P02-05 | Written confirmation | ☑ |

Nine owner-requested live programmatic checks passed at cfc75d6 and the owner confirmed final visual acceptance on 2026-12-15. Label-placement A/B and a dedicated P02 fake-browser test remain separately unverified (P02-02 and P02-05); do not mark them complete or assume their deferral is approved. See [P02 live verification](P02_LIVE_VERIFICATION.md).

## P03: MVP

Owner explicitly approved the drawing-management assignment on 2026-12-15. Isolated synthetic practice extension implemented in `p03/`; see PROGRESS.md and manual-tests/P03_DRAWINGS.md. The original broader parser/presets and legacy P02 checklist items are not silently marked complete. All current P03 live acceptance remains open.

| ID | Task | Depends | Acceptance criteria | Status |
|---|---|---|---|---|
| P03-01 | Extension skeleton (MV3, `scripting`, `storage`, confirmed host) | P02-06 | Loads unpacked without errors | ☐ |
| P03-02 | `parser.js`: FR-01 | none (pure) | Unit tests incl. edge cases | ☐ |
| P03-03 | `validate.js`: tick, range, duplicates (FR-02, FR-08) | P03-02 | Unit tests | ☐ |
| P03-04 | `styles.js`: default categories (FR-12) | none | Unit tests | ☐ |
| P03-05 | `registry.js`: ownership (R10) | none | Unit tests: never yields a non-owned ID | ☐ |
| P03-06 | `diff.js`: desired vs plotted → ops (FR-05/06/08) | P03-05 | Unit tests: no duplicates, minimal ops | ☐ |
| P03-07 | Popup UI: input, preview, plot/update/remove/clear, confirm replace | P03-02..06 | Manual + mocked | ☐ |
| P03-08 | Error handling (FR-10, FR-18) | P03-07 | Each message reachable in mocked tests | ☐ |
| P03-09 | Reload detection and restore (FR-11) | P03-07 | Mocked. Then owner test | ☐ |
| P03-10 | **Owner MVP test on practice account** | P03-01..09 | Written confirmation | ⏸ |

## P04: Customisation

| ID | Task | Acceptance criteria | Status |
|---|---|---|---|
| P04-01 | Colour presets per category | Persisted. Applied on plot | ☐ |
| P04-02 | Line style and thickness | solid/dashed/dotted, width 1–4 | ☐ |
| P04-03 | Visibility toggles (FR-14) | Visibility via property if supported, else remove/re-create | ☐ |
| P04-04 | Saved configurations / presets (FR-15) | CRUD tested | ☐ |
| P04-05 | Import/export (FR-16) | Round-trip tests | ☐ |
| P04-06 | Preference persistence (FR-17) | Storage tests with a mocked `chrome.storage` | ☐ |
| P04-07 | **Owner test** | Confirmation | ⏸ |

## P05: Reliability & security

| ID | Task | Status |
|---|---|---|
| P05-01 | Chart reload test (manual + mocked) | ☐ |
| P05-02 | Multiple chart instances / multi-chart layouts | ☐ |
| P05-03 | NQ and MNQ compatibility (manual) | ☐ |
| P05-04 | Duplicate prevention (automated) | ☐ |
| P05-05 | Invalid input fuzzing (automated) | ☐ |
| P05-06 | Ownership and safe deletion (automated + manual) | ☐ |
| P05-07 | Permission and network audit (SECURITY.md §7) | ☐ |
| P05-08 | Verify no trading functionality (static scan + review) | ☐ |

## P06: Release

| ID | Task | Status |
|---|---|---|
| P06-01 | Finalise docs, installation guide | ☐ |
| P06-02 | Package zip (`npm run package`, no dev files) | ☐ |
| P06-03 | Version tag and GitHub release | ☐ |
| P06-04 | Known limitations | ☐ |
| P06-05 | Maintenance guide (what to do when TopstepX updates break the chart API) | ☐ |

## P07: Future (planning only, needs owner approval to implement)

- Import externally generated premarket analysis (local file/clipboard; no network fetch without approval).
- Scheduled level replacement (would need `alarms` permission and a design review against the scope).
- Integration with the owner's analysis system (likely clipboard/file based to keep zero network).
All of this must stay drawing-only and within Topstep's approved scope.
