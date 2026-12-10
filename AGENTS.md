# AGENTS.md: rules for any AI/automation agent working in this repo

## Project
TopstepX Auto Levels: a personal Chrome MV3 extension that plots labelled horizontal
price levels on the TopstepX (embedded TradingView) chart. **Drawing only.**

## Hard restrictions (stop and report if any task would violate one)
1. No order placement, modification or cancellation.
2. No access to trade, position, account or market data.
3. No ProjectX Gateway API. No requests to any TopstepX API host.
4. No auth token extraction (`localStorage`, `sessionStorage`, cookies are off-limits).
5. No automated trading.
6. No network requests, telemetry or remote code of any kind.
7. No permissions beyond `scripting`, `storage` and the TopstepX host(s).
8. No paid services or runtime dependencies.
9. Only chart-drawing methods on the allow-list in `docs/SECURITY.md` §4.
10. Never delete or modify drawings the extension did not create. `removeAllShapes` is banned.

## Workflow
- Read `docs/MASTER_PLAN.md` and `docs/PROGRESS.md` first. Work on the current phase only.
- Do not start a phase whose predecessor has an open ⏸ manual checkpoint.
- Mark a task ☑ only with evidence (test output, commit hash, or the owner's written confirmation).
- Label every test result **[MOCK]**, **[STATIC]**, **[MOCK-BROWSER]** or **[LIVE]**. Never present mocked results as live compatibility.
- Update `docs/PROGRESS.md` and `docs/CHANGELOG.md` at the end of each phase.
- Descriptive commits. Never commit secrets, account IDs, screenshots with account details, or `.env` files.
- Preserve `THIRD_PARTY_NOTICES.md`.

## Code conventions
- Vanilla JS (ES2020+), HTML, CSS. No build step except `scripts/build-snippet.mjs`.
- Functions injected via `chrome.scripting.executeScript` must be **self-contained** (no closures or imports). Add a test that re-evaluates them from `toString()`.
- Pure logic lives in `src/core/` and must be unit-testable in Node without a browser.
- Tests: Node built-in runner (`npm test`). No test dependencies.

## Commands
```
npm test                               # mocked + static tests
node scripts/build-snippet.mjs         # regenerate diagnostic/console-snippet.js after editing probe.js
node tests/browser/mock-page-check.js  # mocked Chromium check (needs Playwright)
```
