# B06 — offline publication validation and consumer adapter (synthetic)

Status: offline/synthetic only. No transport, pairing, manifest change, real chart or ProjectX access.

## Files
- `p04/publication-envelope.js` — pure envelope validation (`validateHeader`, `validateCurrent`, `canonical`, `effectiveDeadline`) and `createConsumer`, an owner-initiated adapter wrapping the existing P04 mock controller.
- `tests/fixtures/p04-fixtures.js` — P04 `publication()`/`setup()` mock-chart fixtures extracted unchanged from `tests/p04-sync.test.js` for reuse (B07).
- `tests/fixtures/b06-envelopes.js` — signed synthetic envelopes (ephemeral in-process ECDSA P-256 key, `ieee-p1363` encoding), invalidation envelopes, nonce factory.
- `tests/b06-envelope.test.js` — 10 tests.

## Rules enforced (fail closed, stable error codes)
- Envelope: exact key set, `schema_version=1`, `purpose=current_contextual_projection`, pinned issuer/key_id, instance_id, audience, single-use adapter-issued nonce, signature over canonical bytes (sorted keys, signature excluded). A digest is never provenance.
- Clocks: original `serverLeaseExpiresAt`, `providerExpiresAt`, `completedExpiresAt` each required and strictly `now <` (equality expired); `originalExpiresAt` must equal their min; response `at <= now < expiresAt`, response cannot extend original; publication not in future.
- Effective deadline = min(all original bounds, response, payload); never extended. `refresh` re-applies the accepted publication and the P04 journal keeps the earlier shorter expiry.
- Ordering: `publication_event_seq` must not regress per instance; same event with a different snapshot rejected; signed noncurrent envelope latches invalidation and clears only verified owned drawings; canonical `sequence/revision/supersedes_id` chain enforced by existing P04 `plan()`.
- Final freeze: completed final levels are persisted in the journal (`finals: {scope, levels}`) keyed by contract_id|rollover_id|session_id|trading_date; changes are rejected after restart; a missing/mismatched record with earlier syncs in scope fails closed (`FINALS_RECORD_MISSING`), a corrupt one stops (`INVALID_FINALS_RECORD`).
- Identity: exact symbol, namespace, data_source, metadata_verified, contract, contract_id, rollover_id, session_id, trading_date vs independently expected identity; chart generation checked by existing mock adapter.
- Owner-initiated only: `sync` requires `ownerInitiated:true` and a nonce from `requestNonce()`; no polling, no auto-retry.

## Producer fields B02 must expose
Header: `schema_version`, `purpose`, `issuer`, `key_id`, `instance_id`, monotonic `publication_event_seq` (per committed publication/invalidation, not per GET), echoed `request_nonce`, `audience`, `context_current`, `reason`, `signature`.
meta (P04): `snapshot_id session_id contract_id contract symbol namespace data_source metadata_verified rollover_id trading_date asOf analysisAt sequence revision supersedes_id issuedAt providerObservedAt completedAt providerExpiresAt serverLeaseExpiresAt completedExpiresAt originalExpiresAt digest` (epoch ms, original values only).
`response.at`, `response.expiresAt`; `payload`, `states`, `unavailable`, `unsupported_zones` as P04.

## Limitations
Synthetic `payload.source` only; signature scheme, canonical encoding and key pinning are proposals pending owner/security review (Trade Brain PR6 §5–6), not a live trust decision. No cross-language golden vectors yet. Pre-existing failure: `tests/p04-sync.test.js` "derived adapter preserves exact pinned P03 implementation" fails on Windows CRLF checkout, identical on base SHA.


## Superseding owner decisions (2026-12-17)
The D01/D04/D05/D06 correction in [B06-B handoff](B06B_LIFECYCLE_HANDOFF.md) supersedes the cached refresh, automatic removal and persisted raw final prices described above. Historical documentation retained for provenance; do not use the old lifecycle as an implementation contract.
