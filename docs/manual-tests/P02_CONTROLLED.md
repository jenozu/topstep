# P02 controlled practice-chart acceptance (nine live checks and visual confirmation passed)
 
Owner accepted P01 and explicitly approved controlled P02 on 2026-12-15. Evidence: MNQH27, apex host, one chart, same-origin blob iframe, MAIN compatible candidate, ISOLATED API_NOT_FOUND, 77 existing drawings; owner confirmed unchanged. Written support reply dated 2026-12-09 approves visual horizontal levels without access to trade data or interaction with orders. Screenshot not committed. Ineligible Combine used by owner for practice; account status is owner-attested only, never read by extension. NQ/multi-chart untested.
 
## Windows (CMD)
```cmd
cd /d "%USERPROFILE%\topstep-p01"
git fetch origin feat/live-first-topstepx-drawings
git merge --ff-only origin/feat/live-first-topstepx-drawings
git rev-parse HEAD
npm test
```
The local fast-forward updates only the checkout; no remote merge. Stop if Git reports a conflict or tests fail. Chrome: disable the old P01 extension; load unpacked the p02 folder, check only https://topstepx.com/* site access, turn file URLs and incognito off. Pin it. Use one TopstepX tab, one chart, exact MNQH27, same practice context; don't change chart or draw during the test. Keep the 77 existing drawings. Do not use funded/live account. No account API connection required.
 
1. Open popup. Confirm practice checkbox. Enter two distinct 0.25-tick prices visible in chart range, not fetched by extension. Confirm temporary reload line. Click Run controlled lifecycle once; keep popup open, don't switch tabs. Copy full sanitized report. If STOPPED, do not rerun, do not delete anything automatically. Inspect chart for clearly labelled test line; report before attempting cleanup.
2. RELOAD_REQUIRED means initial test created, read back, updated price and label/style, duplicate call reused ID, removed exact owned ID, 77 original IDs remained; second labelled orange dashed test line is intentionally present (78 total). Visually confirm label and style; take cropped chart-only screenshot if desired. Creation passes only after ID delta and ownership marker readback. Both text placements were supplied identically; which placement is necessary is still unknown.
3. Reload same tab normally (Ctrl+R). Verify practice account and MNQH27 still selected, candles loaded, existing drawings intact. Reopen popup; confirm practice checkbox, paste first report, click Check reload (read-only). Copy report. Pass requires exact same baseline ID fingerprint, 77 shapes, reload test ID absent, and visual confirmation of no test line. If IDs are regenerated on reload, count alone is insufficient; stop. If test line persists, do not rerun; only owner may manually remove the precisely identified test line after reporting. No automatic restore or post-reload deletion.
4. Return both reports and visual confirmations. Never share account details. Remove/disable P02 when done.
 
No automatic plotting yet. Label/property normalization and chart wrapper stability are unverified live and intentionally fail closed. IDs remain in memory; only assistant test ID and SHA-256 fingerprint of sorted original IDs are exported. A chart ID set is not proof of unchanged user drawing properties; the code never calls getters or mutators on original shapes, and owner confirms visually. No platform persistence guarantees. No automated account identification by design. One browser transaction only; no parallel tabs. P03 requires owner acceptance of P02; P04 remains customization in original master plan, contextual level integration separately requires updated canonical contract pin, independent validated levels and explicit import/refresh design. No trade-alerts changes.

## 0.2.1 recovery and persistent test window

[LIVE, owner reported] Initial 0.2.0 blue INITIAL line at 26400 visually rendered; popup closed before report was saved, exact stop reason unknown. Owner refreshed; test line disappeared and layout appeared unchanged. No complete lifecycle or fingerprint reload acceptance claimed. 42/42 Node tests passed on Windows at 6c0371e.

Reload the unpacked extension after updating. Click its icon from the exact practice chart, then Open test window. This opens an extension-owned window targeting the original tab; no additional permissions, storage, background or network. Keep that window open throughout; closing it still loses the report. Confirm practice context and do not change the target chart. Click Check baseline (read-only) first; proceed only if PREFLIGHT_READY (77 drawings). Then enter prices and authorize the temporary line; run once. The window retains the report while you inspect or refresh the chart; do not close it. Copy the report even if STOPPED. Never rerun after STOPPED until reviewed. The bounded readback diagnostics describe only the newly returned assistant ID and its known drawing fields, not original shapes. No ownership or style checks relaxed. On success the reload receipt is prefilled; after chart refresh confirm the context again and click Check reload in the same window.

## 0.2.2 observed horizontal-line readback compatibility

[LIVE, owner report] 0.2.1 returned STOPPED / STYLE_READBACK_MISMATCH in create. Exact MNQH27, one chart, baseline 77; returned assistant ID GNwRk7 was unique and enumerated, 78 expected/actual, all original IDs present. Exact label, price 26400, color #00aaff, width 2, style 0 and single point read back; showLabel absent. No updates or removal attempted. Windows 44/44 tests passed. Baseline digest c6fcd940eb303316f08c1f2ccc9567ff518b2342c648238a3311b1a0105dfc33. Refresh to clear the temporary line and confirm original layout before retry; compare preflight digest to this prior digest and stop if different. No adoption or cleanup mutation of previous test ID.

0.2.2 distinguishes unavailable showLabel from a false or invalid value. Exact unique ID, original ID set, exact text, price, color, width and style remain mandatory. If showLabel is absent, visual label confirmation is explicitly required, not an automated visibility pass; any present value other than true stops. Verify the orange dashed RELOAD label visually before refresh. The popup passes the preflight digest to lifecycle; a changed ID set even with count 77 blocks creation. No permissions changed. Full live acceptance pending.

## Live results

See [P02 live verification](../P02_LIVE_VERIFICATION.md) for the nine successful programmatic checks and owner visual acceptance (2026-12-15).
