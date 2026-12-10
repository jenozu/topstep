# Security & Compliance

## 1. Authorisation scope

On 2026-12-09 Topstep support confirmed in writing that the owner may use a personal
Chrome extension that **draws horizontal price levels** without accessing trade
data or interacting with orders. Everything below keeps the project inside that scope.
(The written confirmation is not stored in this repository.)

## 2. Hard restrictions (non-negotiable)

| # | Restriction | How it is enforced |
|---|---|---|
| R1 | No order placement, modification or cancellation | No order APIs referenced. Static test bans `placeOrder`/`cancelOrder`/`modifyOrder`/`setPositionBrackets` |
| R2 | No trade, position, account or market data access | Probe and adapter read only chart-drawing objects. No DOM scraping outside the chart iframe |
| R3 | No ProjectX Gateway API | Static test bans `projectx`, `userapi.topstepx`, `api.topstepx` |
| R4 | No auth token extraction | Static test bans `localStorage.`, `sessionStorage`, `document.cookie`, `Authorization`, `Bearer` |
| R5 | No automated trading | No order code exists |
| R6 | No external telemetry | Static test bans `fetch(`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`. No remote scripts |
| R7 | Minimal permissions | Manifest test pins the permission list |
| R8 | No paid services | None used |
| R9 | Chart-drawing functionality only | Adapter allow-list of chart methods (see §4) |
| R10 | Never delete drawings we did not create | Ownership registry. No `removeAllShapes`. Removal only by registered ID (see ARCHITECTURE §3) |

If a proposed implementation conflicts with any row, work stops and the conflict is reported to the owner.

## 3. Permissions

### P01 diagnostic extension (`diagnostic/manifest.json`)

| Permission | Why |
|---|---|
| `scripting` | Inject the read-only probe into the TopstepX tab on click |
| host `https://topstepx.com/*`, `https://*.topstepx.com/*` | Limits injection to TopstepX. The subdomain wildcard is there because the exact chart host is unverified. It will be narrowed after P01 |

No `storage`, `tabs`, `activeTab`, `webRequest`, `cookies`, background worker or content scripts.

### Planned MVP extension (P03)

| Permission | Why |
|---|---|
| `scripting` | Inject the chart adapter into the MAIN world on demand |
| `storage` | `chrome.storage.local` for presets and preferences (local only, no sync) |
| host: TopstepX origin(s) confirmed in P01 | Restrict injection |

**Not requested:** `*.tradingview.com` (the reference requests it, but the chart is a same-origin blob iframe), `tabs`, `webRequest`, `cookies`, `<all_urls>`, `unlimitedStorage`.

## 4. Chart API allow-list

| Method | Allowed use |
|---|---|
| `tradingViewApi.activeChart()`, `.chart(i)`, `.chartsCount()`, `.activeChartIndex()` | Locate the chart |
| `chart.createShape(point, {shape:'horizontal_line', ...})` | Create **our** line (P02+) |
| `chart.getShapeById(id)` | Only IDs in our registry |
| `shape.setProperties()`, `shape.setPoints()`, `shape.getPoints()`, `shape.getProperties()` | Only on shapes in our registry |
| `chart.removeEntity(id)` | Only IDs in our registry |
| `chart.getAllShapes()` | Read-only existence check / count. Never used to pick deletion targets |
| `chart.symbol()` | Instrument identifier, used only to classify NQ / MNQ / other |
| **Banned** | `removeAllShapes`, `hideAllDrawingTools`, any trading, order, position, account, data-feed or study API |

## 5. Data handling

- Stored locally only (`chrome.storage.local`): user-typed level text, presets, style preferences, our own drawing IDs.
- Never stored or transmitted: tokens, account IDs, order or position data, P&L, price feed, page URL paths.
- The P01 probe reports the page **hostname only** (no path or query) and the chart symbol string (the instrument identifier shown in the chart header, which is public). See `tests/probe.test.js` "SAFETY" cases.

## 6. MAIN-world exposure

Code in the page's MAIN world runs alongside TopstepX's own scripts. Mitigations:
- Inject only on user action, with self-contained functions and no persistent listeners (P01–P03 default).
- Never pass secrets into the page (there are none to pass).
- Treat any value returned from the page as untrusted. Validate its type before storing.

## 7. Audit checklist (run before each release: P05)

- [ ] `npm test` passes (includes static bans and manifest pinning)
- [ ] Manual grep: `grep -rnE "fetch|XMLHttpRequest|WebSocket|localStorage|cookie|order|position" src diagnostic`
- [ ] DevTools Network tab with the extension active shows **no requests initiated by the extension**
- [ ] `chrome://extensions` → Details shows only the expected permissions
- [ ] Manual test: a user-made drawing survives Plot, Update, Remove and Clear

## 8. Reporting

This is a personal project. Report any concern directly to the repository owner.
