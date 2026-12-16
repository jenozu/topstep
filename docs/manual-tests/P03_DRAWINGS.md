# P03 consolidated live acceptance — synthetic practice only

P02's nine live checks are accepted. P03 must have successful exact-head CI before starting this owner procedure. Scope: one apex TopstepX tab, one chart, MNQH27 only, practice context owner-attested. Do not use funded/live accounts. No provider feed or trade access. Disable old P01/P02 extensions.

## PowerShell
```powershell
Set-Location "$env:USERPROFILE\topstep-p01"
git status --short
git fetch origin feat/live-first-topstepx-drawings
git switch feat/live-first-topstepx-drawings
git merge --ff-only origin/feat/live-first-topstepx-drawings
git rev-parse HEAD
python -m pip install -r requirements.txt
npm test
python -m unittest discover -s live_first -p 'test_*.py' -v
```
Stop if dirty, conflict, wrong HEAD or any test fails. Compare HEAD with the PR's tested commit. The fast-forward affects only your local checkout.

## Chrome
After initial INVALID_REGISTRY, keep storage intact. Reload the existing extension (0.3.1 only after exact-head CI approval), never reinstall or reset storage. First Inspect with blank anchor; no mutations until READY and baseline verified. INVALID_REGISTRY_STORAGE means stop and report, not initialize anew.

Open chrome://extensions, Developer mode, disable P01/P02, Load unpacked the **p03** folder. If already installed, Reload the extension; do not remove/reinstall or clear its storage. Details: scripting/storage and only https://topstepx.com/*; incognito/file access off. Pin the extension. On the original practice chart confirm MNQH27, one chart, no second tab editing it. Keep the original drawings. Click extension then Open drawing panel; keep panel open. Check practice confirmation. Do not change charts or user drawings during tests.

1. Inspect: READY; record baseline count (77 if unchanged since P02) and baselineDigest (compare P02 evidence if unchanged). Enter a visible quarter-point anchor (e.g. 26400 only if appropriate to chart); variant A, all categories checked. Apply: 11 created, total baseline+11, labels explicitly TEST. Visually verify all category colours/labels; note offscreen lines using chart navigation only.
2. Refresh twice: 11 unchanged, zero creates/updates/removes, count unchanged. Select B and Apply at same anchor: one update (PDH +0.25, orange dashed width 3, UPDATED), 10 unchanged, no new ID. Visually verify.
3. Uncheck London and Refresh: two removed, nine unchanged. Recheck and Refresh: two created, nine unchanged. User drawings remain. Complete steps within five minutes of Apply; if expired, fresh explicit Apply, not Refresh.
4. Clear: 11 removed, original count and visual layout unchanged. Inspect and Apply A again. Normally reload original chart with Ctrl+R; return to same panel, reconfirm practice. Inspect: RESTORE_REQUIRED, original count. Refresh must stop without mutation (fresh explicit Apply required or explicit Restore required). Restore with visible anchor and variant A: 11 created. Refresh: 11 unchanged. If any old line survives or baseline differs, STOP; do not adopt/delete by label.
5. Wait until the five-minute test lease has expired (or perform other non-chart work). Refresh must reject without mutation. Clear still works and original layout/count remain. Inspect again if continuing. Wrong contract/ambiguous layout tests are synthetic only; do not switch live chart mid-test.
6. Copy each bounded JSON result and note visual confirmations, original count/layout, no unexpected changes. In DevTools Network verify extension initiates no network requests; don't capture account details. Disable P03 after Clear. If STOPPED after attempted mutation, no retry; retain storage, reload original chart normally, Inspect. Only a matching baseline and disappearance of all registered IDs permits explicit Restore or Clear; otherwise stop and report. Do not remove storage or manually delete uncertain drawings.

Limits: showLabel omitted by observed platform, visual verification still required; chart generation is iframe ID plus blob URL digest, same-tab binding and exact MNQH27, not a durable cross-device chart ID. Reload recovery assumes disableSave as P02 observed; persistent or regenerated user IDs block recovery. Stale visual lines may remain until explicit Clear; no background actions. If tab is lost with registry present, stop and report; no cross-tab adoption. No provider payload or price persistence. P04 must review exact canonical publication, freshness lease, stable IDs, available levels and explicit local import; do not integrate until P03 live acceptance.
