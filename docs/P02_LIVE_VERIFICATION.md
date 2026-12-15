# P02 live verification — MNQH27, 2026-12-15

Tested code: cfc75d6c54a7caf31f69af4b69f80639a107375c, extension 0.2.2. Owner-reported live JSON in the development conversation; sanitized evidence below. Practice context owner-attested, not read by code. Apex host, single chart index zero, exact MNQH27. No other account, contract or layout accepted.

| Owner acceptance test | Result | Evidence |
|---|---|---|
| P02-01 creation | LIVE programmatic pass | q8RHZH, horizontal_line |
| P02-02 readback | LIVE programmatic pass, visibility manual | 26400, exact unique text, #00aaff, width 2, style 0 |
| P02-03 price update | LIVE pass | 26425 |
| P02-04 style/label update | LIVE programmatic pass, visibility manual | UPDATED label, #ff8800, width 3, style 2 |
| P02-05 duplicate prevention | LIVE pass within one transaction | same ID, count 78 |
| P02-06 owned removal | LIVE pass | q8RHZH absent |
| P02-07 ownership | LIVE ID-set pass | original 77 IDs unchanged |
| P02-08 identity | LIVE pass | MNQH27, single chart, index 0 |
| P02-09 reload | LIVE read-only pass | RELOAD_REQUIRED then RELOAD_CHECK_PASSED, temporary dOZMFu absent, 77 original IDs and exact fingerprint, zero reload mutations |

Baseline SHA-256 c6fcd940eb303316f08c1f2ccc9567ff518b2342c648238a3311b1a0105dfc33. Reload iframe changed from tradingview_1df78 to tradingview_a4034. Final expected/actual count 77. No assistant line remains by ID-set evidence. Prior initial blue line visually confirmed and earlier reload visually preserved the layout; the owner also confirmed on 2026-12-15 that the final orange dashed RELOAD line and label rendered as described before refresh and that the original chart looked unchanged afterward. showLabel unavailable in readback; exact text required. Both text placements were supplied, individual necessity not established.

CI [49478121809](https://github.com/jenozu/topstep/actions/runs/49478121809) completed success for tested code. This is mock/static and existing synthetic-browser evidence, not a dedicated P02 browser fixture or live CI test.

## Gate and next steps

All nine owner-requested P02 acceptance checks passed, including final visual confirmation. The live owner checkpoint is closed for this single MNQH27 practice chart. Original master-plan label-placement A/B and dedicated P02 fake-browser check were not independently completed and remain separately tracked; no claim that every legacy checklist item is complete. Retain both text placements for compatibility; resolve the remaining legacy checks or explicitly approve their deferral before broader release. No P03 code started. No automatic plotting, no merge, no trade-alerts changes.

Shortest path: P03 exact-contract chart identity and owned-only registry/diff, explicit apply/refresh/clear and reload restore; mock and owner acceptance. Then review newer canonical application contract and independent contextual-level readiness, connect local validated context-only payload via explicit import/refresh without network or strategy entry/stop/target, test stale/mismatch/unavailable data and ownership. P04 styling/customization remains defined in original plan; external integration requires scoped approval and contract review.
