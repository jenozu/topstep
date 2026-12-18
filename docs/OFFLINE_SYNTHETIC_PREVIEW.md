# Offline synthetic preview

**Status:** prepared fixture-only preview; not B07, B08, or release acceptance.

The existing `live_first/demo.html` preview is a local synthetic chart demonstration. It renders one separate manual user line and applies the generated assistant projection only after the user enables synchronization and explicitly clicks Apply. The demo has no TopstepX connection, extension transport, provider access, order/account interface, or persistence; its page route is local and its browser test aborts external HTTP requests.

The deterministic preview payload is [`offline-preview/synthetic-projection.json`](offline-preview/synthetic-projection.json). It was generated from the existing `live_first/fixtures/ready.json` with:

```bash
python3 live_first/export.py live_first/fixtures/ready.json \
  --contract-id SYNTH:MNQ:2026-12 \
  --contract-name MNQZ26 \
  --rollover-id synthetic-2026-12 \
  --trading-date 2026-12-10 \
  --now 2026-12-10T14:28:00Z \
  --max-age 90
```

Observed payload checks passed for synthetic source, exact synthetic MNQ identity, safe quarter-tick pricing, and the expected one assistant projection line (`drawing:example:high`, `20029.75`). Together with the demo’s separate manual line, the visible fixture contains two lines, while only one is assistant-owned. The payload expires at `2026-12-10T14:29:30+00:00` under the explicit 90-second synthetic bound.

The generated payload SHA-256 is `4e79971e89264370ab2864d0ff26bd33ef4556d6d5601975a46ab15c5d41e011`.

This preview is intentionally not a browser acceptance result in the current sandbox because Playwright dependencies are not installed locally. Existing hosted/browser evidence remains separate and is not restated as a new pass. The preview must not be used to claim live parity, structural authority, eleven-line behavior, B08 Windows acceptance, or B09 release readiness.
