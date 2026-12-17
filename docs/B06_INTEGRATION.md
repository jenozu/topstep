# B06 integration candidate (synthetic / mock only)

Status: awaiting independent review; not accepted. No transport, chart, installed permission or
live access.

Contract version 2 lives in Trade Alerts `preparation/b06_a/CONTRACT.md`. The vectors in
`tests/fixtures/b06-contract-vectors.json` are an identical copy of the producer's
`contract_vectors.json`; regenerate them there, never edit them here.

Wiring: `p04/b06c/protocol.js` (manual Sync) -> `p04/b06c/lifecycle.js` -> `p04/mock-sync.js`
(ownership, journal, mutation gate). `p04/b06c/wire.js` holds pairing and request authentication.
`p04/b06c/panel.html` does not load any of the Node modules; no runtime binding is installed.

Where this differs from the B06-B and B06-C handoffs, this document is current: re-pair keeps each
producer instance's watermark; a hung lifecycle call times out; a disconnect requires a new
Inspect; every chart mutation is preceded by a recheck. The B06-B consumer adapter
(`createConsumer`) has no recheck port; one response bounds all its mutations.

Still open: a renamed final pair is accepted; after a restart a moved developing level stays
blocked, even after Clear; watermarks for more than one instance are not durable; a port call other
than lifecycle apply, clear and inspect has no timeout; if it never settles, recreate the service.
