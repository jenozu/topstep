# Offline synthetic preview

**Status:** runnable owner-review preview; fixture-only and not B07, B08, or release acceptance.

## Launch

From the Topstep repository root, start the static server:

```bash
cd /home/ubuntu/work/trade-assignment/topstep
python3 -m http.server 8765
```

Open [`http://127.0.0.1:8765/live_first/demo.html`](http://127.0.0.1:8765/live_first/demo.html) in a browser. Do not open the HTML directly from `file://`; the dashboard loads its accepted local fixtures with `fetch`.

The dashboard is a real interactive page, not a JSON-only preview. It renders the existing `live_first/fixtures/ready.json` fixture and the generated projection under `docs/offline-preview/`. The owner can load or refresh the local report, advance the deterministic fixture clock by 30 seconds, inspect six timeframe SNR cards, review the premarket scenario and session level, and exercise the explicit in-memory drawing controls.

## Drawing review flow

The page starts with one separate manual user line. The assistant projection is not applied automatically. To review it:

1. Click **Enable synthetic drawing sync**.
2. Click **Apply snapshot** with the locally loaded projection.
3. Confirm that `ASSISTANT REF | Example swing high` at `20029.75` appears while `USER LINE` at `20015.00` remains visible.
4. Use **Refresh lines** or **Clear assistant lines** to review the approved in-memory lifecycle.

Import accepts only a small local JSON file and keeps the projection pending until explicit Apply. Invalid or oversized files are rejected and do not mutate the chart.

## Safety boundary

The existing `live_first/sync.js` controller remains the only drawing controller. This preview has no provider, account, order, extension, socket, TopstepX, or external chart connection; it performs no live mutations and has no persistence. All chart lines are synthetic in-memory references. The page labels the report as a synthetic manual example rather than engine output.

## Deterministic fixture and projection

The projection payload is [`offline-preview/synthetic-projection.json`](offline-preview/synthetic-projection.json). It was generated from the existing fixture with:

```bash
python3 live_first/export.py live_first/fixtures/ready.json \
  --contract-id SYNTH:MNQ:2026-12 \
  --contract-name MNQZ26 \
  --rollover-id synthetic-2026-12 \
  --trading-date 2026-12-10 \
  --now 2026-12-10T14:28:00Z \
  --max-age 90
```

The generated payload SHA-256 is `4e79971e89264370ab2864d0ff26bd33ef4556d6d5601975a46ab15c5d41e011`. It contains one assistant-owned line, `drawing:example:high` at `20029.75`; together with the separate manual line, the visible fixture contains two lines. The payload expires at `2026-12-10T14:29:30+00:00` under the explicit 90-second synthetic bound.

## Verification record

The upgraded page was checked with `node --check live_first/demo.js`, Python compilation of `live_first/export.py`, HTTP `200` checks for all six local assets, and an actual sandbox-browser interaction. The browser verification observed the expected report, SNR cards, session level, clock advance to `2026-12-10T14:28:30Z`, and explicit Apply producing one assistant-owned line plus the preserved manual line. This is owner-review verification only; it does not claim B07 integrated acceptance, live parity, structural authority, eleven-line behavior, B08 Windows acceptance, or B09 release readiness.
