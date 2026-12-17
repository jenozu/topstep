# Live First v1.3 drawing integration — synthetic checkpoint

## Audit and gate
Parent 556d75c3a20916a72b3e6db57f70d53eaed93dd8 is the current original branch head, P01 only. Existing read-only diagnostic, 17 historical mock/static passes and mock browser evidence are preserved. AGENTS, CLAUDE, MASTER_PLAN, SECURITY, ARCHITECTURE, PROGRESS, reference analysis and test plan were reviewed. P01-05 remains open; the undocumented platform chart global is not a supported interface merely because a reference repo uses it. The repo records narrow written support permission, but the original message and actual live findings are not available. No P02+ platform code, extension permissions, real chart access or network bridge is added. This isolated synthetic work implements the newer assignment's explicit synthetic fallback without marking the original phase complete.

Application PR #34 head 027108f2ab62acfc59a7cb6c97bf6b51968882ec, draft. Its dependency manifest is captured in live_first/dependencies.json; no application files or PRs modified. Canonical validator, schema and ready fixture are exact pinned copies to keep CI independent of cross-repository private access; blob hashes are verified by CI. Update pins only after review. Python calls validate_snapshot and topstep_lines directly; no strategy calculation. The JSON projection is a transport wrapper for the existing line list, not a new analysis schema. Synthetic manual examples only; production input intentionally refused. Browser validation is defense in depth, not proof of provenance; arbitrary edited JSON is not authorized for a live chart.

## Windows offline demonstration
Clone the repository and check out feat/live-first-topstepx-drawings. From its root in PowerShell, with Python 3.11+ and Node 20+:
```powershell
python -m pip install -r requirements.txt
npm test
python -m unittest discover -s live_first -p 'test_*.py' -v
python live_first/export.py live_first/fixtures/ready.json --contract-id SYNTH:MNQ:2026-12 --contract-name MNQZ26 --rollover-id synthetic-2026-12 --trading-date 2026-12-10 --now 2026-12-10T14:28:00Z --max-age 90 | Set-Content -Encoding ascii synthetic-projection.json
Start-Process (Resolve-Path live_first/demo.html)
```
Enable the fixture, choose synthetic-projection.json, Apply. A white user line and assistant reference line appear. Reapply (no duplicate), clear (user line remains), refresh, change fixture clock past expiry, or reload (disabled, reimport explicitly). No real market data is stored; no browser extension or brokerage connection. All state is in memory; restart recovery is explicit reimport, not persisted registry recovery.

Manual fallback: in trade-alerts, call the existing canonical validate_snapshot and topstep_lines with a verified exact contract and fresh analysis, check actual time and trading date, then manually mark eligible lines in the chart. Do not transfer stale or invalidated scenario lines. The synthetic exporter also accepts --manual for a labelled reference list. No automatic import is currently approved or proven.

## Traceability
| Assignment area | Synthetic implementation | Outstanding |
|---|---|---|
| Contract, exact source and eligibility | export.py, pinned canonical validator, schema and helper | Real validated publication transport and chart mapping |
| Identity, rollover, freshness | explicit contract/name/rollover/date, actual supplied fixture clock, expiry | Real chart identification, current clock and exchange session authority |
| Lifecycle, revision, ownership | sync.js, private synthetic registry, diff, clear, invalidation exclusion | Real shape ownership readback and partial failure recovery |
| User controls | demo.html/js, disabled default, apply, refresh, categories, clear, status | Approved extension popup wiring |
| Visual conventions | Existing colours for prior day, overnight, premarket, entry/stop/target; conservative neutral fallback | Explicit semantic categories not present in topstep_lines; label-prefix mapping is display-only, no invented levels |
| Tests | Python, Node, browser fixture and existing diagnostic regression workflow | CI final-head evidence and live acceptance |
| Safety | No live adapter, no host permissions added, no actual order capability | Owner P01/P02 and later checkpoints |
| Restart | explicit reimport on new fixture instance | persisted real chart registry not implemented |

## Acceptance and limitations
Run original docs/manual-tests/P01_COMPATIBILITY.md on personal practice chart and return sanitized results; confirm exact chart identifier, iframe/API, host, layout, and authorization. Only after P01 accepted may an actual drawing adapter be considered: verify supported interface, labels, update/removal readback, ownership collisions, manual drawing survival, reload, exact contract and rollover, error handling and no extension requests. Do not bypass restrictions. Current demo uses a controlled fixture clock and fixed fixture identity; it is deliberately not a production synchronization service. Missing or unsupported payload fails closed; errors clear synthetic assistant lines but preserve user line. No actual platform compatibility, no final CI claim until observed. No merge.

Initial verification [run 49390626169](https://github.com/jenozu/topstep/actions/runs/49390626169): exact blob pins, 35 Node tests (zero failures), seven Python tests, canonical fixture export passed. Browser setup failed because the floating runner selected Ubuntu 26.04, unsupported by Playwright 1.51.1; pin Ubuntu 24.04 and update Playwright to 1.58.2 (test-only). Rejection is now latched until a valid explicit apply; refresh cannot resurrect a previously accepted plan after a rejected import. Final-head results must be checked separately.
