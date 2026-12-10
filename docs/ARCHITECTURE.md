# Architecture

Status: **proposed** (P00). Parts marked *(pending P01/P02)* depend on live browser results.

## 1. Constraints that shape the design

- The chart is an embedded TradingView Charting Library instance inside a **same-origin `blob:` iframe** (`iframe[id^="tradingview_"]`). It exposes a JavaScript global `tradingViewApi` *(per the reference repo; pending P01 confirmation)*.
- JavaScript globals of the page are visible **only from the MAIN world**. An ISOLATED-world content script sees the DOM but not `tradingViewApi`. A mocked Chromium check (`tests/browser/mock-page-check.js`) confirms this world-isolation behaviour on a fake page.
- MAIN-world code has **no access to `chrome.*` APIs**, and page scripts can see it and interfere with it. So all storage and UI stay in extension contexts, and MAIN-world code is kept small and does drawing only.

## 2. Components (target for P03)

```
┌──────────────── Extension (trusted, ISOLATED/extension contexts) ────────────────┐
│ popup/            UI: paste levels, preview, plot/update/remove/clear, styles     │
│ src/core/         Pure logic (unit-tested in Node):                               │
│   parser.js         "LABEL, PRICE" lines → {label, price} | errors                │
│   validate.js       tick (0.25) check, range sanity, duplicate labels/prices      │
│   styles.js         label → default colour/style (PDH/PDL gold, …)                │
│   registry.js       ownership registry: our drawing IDs per chart                 │
│   diff.js           desired levels vs plotted → create / update / remove ops      │
│ src/storage.js    chrome.storage.local wrapper (presets, prefs, registry)         │
└───────────────┬───────────────────────────────────────────────────────────────────┘
                │ chrome.scripting.executeScript({ world: 'MAIN', func, args })
                ▼
┌──────────────── Page MAIN world (untrusted environment) ─────────────────────────┐
│ src/page/chart-adapter.js  (self-contained function, injected on demand)          │
│   findChart() → tradingViewApi.activeChart() / chart(i)                           │
│   applyOps(ops) → createShape / getShapeById().setProperties / removeEntity(id)   │
│   Only touches IDs that the caller passes in AND that it created with our tag.    │
│   Returns: { created: {key: id}, removed: [...], missing: [...], errors: [...] }  │
└───────────────────────────────────────────────────────────────────────────────────┘
```

### Why on-demand `executeScript` instead of always-on MAIN content scripts

- Code runs only when the user clicks something. Nothing runs in the background, there are no listeners in the page, and there is less exposure.
- No `postMessage` bridge to secure. Arguments and results go through Chrome's structured-clone channel.
- Permissions: `scripting` plus host permission for TopstepX only.
- **Trade-off:** the extension cannot automatically re-plot after a page reload unless the popup is open. *(Decision for P03: either (a) a "Restore levels" prompt when the popup opens, or (b) a tiny MAIN-world content script that only re-plots from a payload the ISOLATED world provides. Option (a) is the default because it keeps the smallest footprint.)*

## 3. Drawing ownership model

1. Every drawing we create gets recorded in the registry: `{chartKey, levelKey, entityId, price, style, createdAt}`.
2. **Removal is only by registry ID.** The adapter never lists drawings to decide what to delete. `getAllShapes()` is used read-only, to check whether a registered ID still exists.
3. A second safeguard *(pending P02 feasibility)*: our labels carry an invisible-to-user ownership marker. Before `removeEntity`, the adapter re-reads the shape's text or properties and refuses if the marker is absent. If TopstepX does not let us read properties back, the registry alone applies and is documented as such.
4. `disableSave: true` means our drawings are not saved into the user's TradingView layout. After a reload they are gone, so the registry for that chart is cleared and levels are re-plotted from storage on request.
5. "Clear" iterates over **our registry only**. `removeAllShapes` is banned and checked by a static test.

`chartKey` = iframe id + chart index + symbol class (`NQ`/`MNQ`). A symbol switch or iframe re-creation invalidates the registry entries for that key.

## 4. Data model (chrome.storage.local)

```js
{
  version: 1,
  prefs:   { defaultWidth: 1, styleByCategory: {...}, confirmReplace: true },
  presets: { "<name>": { text: "PDH, 25450.00\n...", updatedAt } },
  active:  { levels: [{ key, label, price, color, width, style, visible }] },
  registry:{ "<chartKey>": { "<levelKey>": { entityId, price, sig } } }
}
```

No trade, account or price-feed data is ever stored. Prices stored are only the levels the user typed.

## 5. Line style mapping

TradingView `linestyle`: `0` solid, `1` dotted, `2` dashed (per the reference and the TV LineStyle enum). Width: 1–4.

## 6. Default colours

| Category | Labels | Colour | Style |
|---|---|---|---|
| Prior day | PDH, PDL | Gold `#D4AF37` | solid |
| London/overnight | LOH, LOL | Purple `#9B59B6` | solid |
| Premarket | PMH, PML | Blue `#3498DB` | solid |
| Support | S1, S2, … | Green `#2ECC71` | solid |
| Resistance | R1, R2, … | Red `#E74C3C` | solid |
| Entry | ENTRY | Orange `#F39C12` | solid |
| Stop loss | SL | Red `#E74C3C` | dashed |
| Take profit | TP | Green `#2ECC71` | dashed |
| Other | anything else | Grey `#95A5A6` | solid |

*Note:* "Entry/SL/TP" are **just labelled lines** the user types. They are never linked to orders.

## 7. Error handling

| Condition | User-facing message |
|---|---|
| Active tab not TopstepX | "Open your TopstepX chart tab first." |
| No chart iframe | "No chart found. Open a chart and wait for it to load." |
| Iframe cross-origin / API missing | "This TopstepX version doesn't expose the chart drawing API. Extension can't draw." |
| Symbol not NQ/MNQ | Warn, and require explicit confirmation |
| Price off-tick | Line-level validation error, with the nearest valid prices suggested |
| Registered ID no longer exists | Mark as "not on chart" and offer re-plot |

## 8. Files (current, P01)

```
diagnostic/manifest.json     MV3, permissions: scripting; hosts: topstepx.com
diagnostic/popup.{html,css,js}
diagnostic/probe.js          read-only probe (single source)
diagnostic/console-snippet.js  generated from probe.js
scripts/build-snippet.mjs
tests/*.test.js              Node built-in test runner, mocked
tests/browser/mock-page-check.js  Chromium + fake page (mocked)
```
