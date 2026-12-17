# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

- B06 integration candidate (synthetic): contract v2, manual Sync wired to the lifecycle with a recheck before every mutation; see [B06 integration](B06_INTEGRATION.md). No permission changes.

- P04 B05 isolated offline contextual projection and mock reconciliation; canonical PR39 validator pinned separately, original deadlines retained, lifecycle/ordering/ownership and real mock MV3 serialization regressions. B06 transport and actual practice chart acceptance remain gated; no permission changes.

- P03 0.3.1: preserve explicit null registry via JSON string injection; malformed present storage fails closed; new real MV3 mock-browser Inspect regression. Live acceptance pending.

- Declared the Python test dependency `tzdata==2026.6` in requirements.txt (needed on Windows to resolve America/New_York); CI and Windows setup instructions now run `python -m pip install -r requirements.txt`.

- P03 isolated synthetic practice drawing manager: multiple lines, stable fixture IDs, exact identity, metadata-only ownership and recovery latch, explicit apply/refresh/restore/clear and categories. Automated and live acceptance pending.

- P01 accepted for MNQ; isolated P02 controlled drawing harness, safety tests and owner instructions. Nine owner-requested live checks passed at cfc75d6, with final visual acceptance confirmed 2026-12-15; legacy A/B and dedicated browser test remain separately unverified. See P02_LIVE_VERIFICATION.md.

- Isolated Live First synthetic drawing checkpoint, canonical application adapter and fixture, lifecycle and adversarial tests, browser demo, CI and handoff. No live extension capability added; P01 remains open.

## [0.0.1] - 2026-12-10: P00 planning + P01 diagnostic

### Added
- Planning docs: `AGENTS.md`, `CLAUDE.md`, `README.md`, `docs/PRD.md`, `docs/MASTER_PLAN.md`,
  `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/REFERENCE_REPO_ANALYSIS.md`,
  `docs/TEST_PLAN.md`, `docs/PROGRESS.md`, `docs/CHANGELOG.md`.
- `THIRD_PARTY_NOTICES.md` with the reference project's MIT licence notice.
- P01 read-only compatibility diagnostic: `diagnostic/` (MV3 extension, `scripting` permission only),
  `diagnostic/probe.js`, generated `diagnostic/console-snippet.js`.
- Manual test guide `docs/manual-tests/P01_COMPATIBILITY.md`.
- Mocked unit and static tests (`npm test`) and a mocked-page Chromium check.

### Not included (by design)
- No drawing code yet (P02). No live compatibility claimed.


### B06-B synthetic correction (2026-12-17)
- Retain stale drawings; separate verified owner Clear; metadata-only restart guard; fresh owner Sync and local authority checks. See B06B_LIFECYCLE_HANDOFF.md. Acceptance remains open.
