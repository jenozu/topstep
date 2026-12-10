# Reference Repository Analysis

**Repository:** https://github.com/cmacha2/topstepx-sl-tp-assistant
**Commit inspected:** `3b178cf44f0bc9aedb5fcf6f87b5ed48cacca1fb` ("docs: Professional README with trader & developer sections")
**Manifest version field:** `4.5.7` (commit history mentions v4.5.8: the manifest lags behind)
**Inspected on:** 2026-12-10
**Method:** full clone, every source file read; key findings below cite file and line.

## 1. Licence (verified)

`LICENSE` is the **MIT License**, "Copyright (c) 2024 TopstepX SL/TP Assistant Contributors".
MIT allows reuse and modification as long as the copyright and permission notice
stay with "all copies or substantial portions". We are **not copying files verbatim**.
Our chart code is written from scratch, but it follows the reference's
chart-access approach and parameter shapes. To be safe we keep the full MIT
notice in [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md).

## 2. Architecture of the reference

| File | Purpose | Category for us |
|---|---|---|
| `manifest.json` | MV3. Permissions `storage`, `activeTab`. Hosts `topstepx.com/*`, `*.tradingview.com/*`. Content scripts in **MAIN** world (`run_at: document_idle`) plus an ISOLATED config bridge | Pattern reference |
| `lib/chart-access.js` | Finds the TradingView iframe and creates/removes horizontal lines | **Reusable (drawing parts only)** |
| `lib/api-client.js` | Reads `localStorage.getItem('token')` and POSTs to `https://userapi.topstepx.com/TradingAccount/setPositionBrackets` with `Authorization: Bearer` | **EXCLUDED: token extraction plus order modification** |
| `lib/network-interceptor.js` | Monkey-patches `window.fetch` and `XMLHttpRequest` to capture order requests and responses | **EXCLUDED: reads trade data** |
| `lib/order-context.js` | Persists the current order (entry, SL/TP) to `localStorage` | **EXCLUDED: trade data** |
| `lib/smart-dom-observer.js` | Scrapes order inputs, order widgets and position indicators from the DOM | **EXCLUDED: trade and position data** |
| `lib/calculations.js`, `lib/instrument-database.js` | Risk/$ calculations, tick sizes and values | Not needed (we only need the 0.25 tick, hard-coded) |
| `content-scripts/main-content-v4.js` | Orchestrator. Includes a **chart watchdog** for SPA re-creation (lines ~282–355) | Watchdog *idea* reusable. The rest is excluded |
| `content-scripts/config-bridge.js` | ISOLATED-world `chrome.storage` ↔ MAIN-world `postMessage` bridge | Pattern reference (we will validate message origin more strictly) |
| `background/service-worker.js` | Default config, logging | Not needed |
| `popup/*` | SL/TP settings UI | Not needed |

The reference has **no automated tests**.

## 3. How it reaches the chart (`lib/chart-access.js`)

1. **Discovery** (`findChart`, lines 52–118). It polls once per second for up to 60 s:
   - `document.querySelectorAll('iframe')`
   - keeps iframes whose `id` starts with `tradingview_` **and** whose `src` contains `blob:`
   - reads `iframe.contentWindow.tradingViewApi`
   - requires `typeof tradingViewApi.activeChart === 'function'`
   - `chart = tradingViewApi.activeChart()` and requires `typeof chart.createShape === 'function'`
2. **Why this works:** the chart iframe is a `blob:` URL made by the TopstepX page,
   so it is **same-origin** with `https://topstepx.com`. Its `contentWindow` can
   be read from the parent page. `tradingViewApi` is a JavaScript global, and an
   ISOLATED-world content script cannot see JavaScript globals, so the script
   must run in the **MAIN world**. The reference gets this with `"world": "MAIN"`
   in the manifest.

## 4. Chart-drawing functions found

| Call | Location | Notes |
|---|---|---|
| `chart.createShape({time, price}, {shape: 'horizontal_line', overrides, lock, disableSelection, disableSave, disableUndo})` | lines 130–152 | Returns an entity ID. `time = Math.floor(Date.now()/1000)` (ignored for a horizontal line) |
| overrides used: `linecolor`, `linewidth`, `linestyle` (0 solid, 1 dotted, 2 dashed), `showLabel`, `textcolor`, `fontsize`, `bold`, `text` | lines 137–146 | **`text` is put inside `overrides`.** In the public Charting Library docs `text` is a top-level `createShape` option. P02 must test which one renders in TopstepX |
| `disableSave: true` | line 149 | The drawing is not saved into the user's layout, so it **disappears on reload**. Good for us: no orphaned lines. Our own storage is the source of truth |
| `chart.removeEntity(id)` | line 170 | Removes **one** entity by ID |
| `chart.getShapeById(id)` → `.getPoints()[0].price`, `.setProperties({text})` | lines 344–360, 520–540 | Read the current price and change the label in place |
| `tradingViewApi.activeChart()` | line 80 | Only the active chart. Multi-chart layouts are not handled |

**Not used by the reference, but likely available (TradingView Charting Library API; to be confirmed by P01/P02):**
`chart.getAllShapes()`, `tradingViewApi.chartsCount()`, `tradingViewApi.chart(i)`,
`tradingViewApi.activeChartIndex()`, `shape.setPoints()`, `shape.getProperties()`,
`chart.symbol()`, `chart.onSymbolChanged()`, `chart.onDataLoaded()`.
**Never to be used:** `chart.removeAllShapes()`, `hideAllDrawingTools`, or anything
that acts on drawings we did not create.

## 5. Reuse plan

| Reuse | How |
|---|---|
| Iframe discovery heuristic (`tradingview_` id, `blob:` src, `contentWindow.tradingViewApi`) | Re-implemented in `diagnostic/probe.js` (P01). It will be reused in the chart adapter (P02/P03) |
| `createShape` with `shape: 'horizontal_line'` plus overrides | Chart adapter (P02). We will add a label-placement test (`text` top-level vs override) |
| `removeEntity(id)` for our own IDs only | Chart adapter, guarded by the ownership registry |
| `getShapeById(id)` to check an ID still exists, and `setProperties` for in-place updates | Chart adapter |
| Watchdog for chart re-creation (iframe id change) | Re-implemented with backoff. It re-plots from storage |
| MAIN/ISOLATED split | **Changed:** we plan on-demand `chrome.scripting.executeScript({world:'MAIN'})` from the popup instead of always-on MAIN content scripts (see ARCHITECTURE.md). P03 may add a small persistent MAIN script only for reload restore |

## 6. Explicitly excluded (must never appear in our code)

- Reading `localStorage` / `sessionStorage` / cookies (token extraction).
- Any request to `userapi.topstepx.com`, the ProjectX Gateway, or any network endpoint at all.
- Patching `fetch` / `XMLHttpRequest` / `WebSocket`.
- Scraping order, position, P&L or account DOM elements.
- `setPositionBrackets` or any order or bracket modification.
- `chrome.storage.sync` (the reference uses it. We use `chrome.storage.local` so nothing syncs to a Google account).
- The `*.tradingview.com` host permission (not needed for a same-origin blob iframe).

`tests/manifest-audit.test.js` enforces several of these as static checks.

## 7. Observations and risks carried forward

- The reference relies on **undocumented TopstepX internals** (`tradingViewApi` global, iframe id prefix). Either can change without notice.
- `createShape` return type: synchronous ID in older Charting Library versions. Some newer versions return a Promise. Our adapter will `await` the result to handle both.
- The reference sets `disableUndo: false`, so a user's Ctrl+Z can remove our line without the extension knowing. We plan to test `disableUndo: true`.
- Its watchdog only detects iframe-id changes. It does not detect symbol changes inside the same iframe.
