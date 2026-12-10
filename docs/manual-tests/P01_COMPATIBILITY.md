# Manual Test: P01 Chart Compatibility (read-only)

**What it does:** checks whether the TopstepX chart exposes the drawing functions we need.
**What it does NOT do:** it draws nothing, deletes nothing, reads no orders,
positions, account data, tokens or prices, and sends nothing over the network.

Use a **practice (combine/practice) account** with a chart open. Use desktop Chrome.

---

## Option A (recommended): diagnostic extension

1. Get the code on your computer:
   ```
   git clone https://github.com/jenozu/topstep.git
   cd topstep
   git checkout claude/topstepx-auto-levels-917jaj
   ```
2. Open Chrome → go to `chrome://extensions`.
3. Turn on **Developer mode** (top-right switch).
4. Click **Load unpacked** → select the **`diagnostic`** folder inside the repo (not the repo root).
5. Check the card shows "TopstepX Auto Levels — Compatibility Diagnostic (P01)" with no red "Errors" button.
   Click **Details** and confirm the site access shows only `topstepx.com`.
6. Open TopstepX in a normal tab, log in, open the trading page with an **NQ or MNQ chart**.
   Wait until candles are visible.
7. Optional but useful: draw **one horizontal line of your own** on the chart (so the
   probe can report that one existing drawing is present).
8. Click the puzzle-piece icon → pin the diagnostic → click it → **Run diagnostic**.
9. Note the coloured verdict line, then click **Copy report** and paste the JSON back to me.
10. Repeat steps 8–9 once with **MNQ** if you started on NQ (or vice versa).
11. Optional: if you use a multi-chart layout, run it once in that layout too.
12. When finished you can remove the diagnostic extension from `chrome://extensions`.

## Option B: DevTools console snippet (no install)

1. On the TopstepX chart tab press **F12** → **Console** tab.
2. Make sure the context dropdown (top-left of the console) says **top**.
3. Open `diagnostic/console-snippet.js` from the repo, copy all of it, paste it into the console, press Enter.
   (Chrome may ask you to type `allow pasting` first. That is a standard Chrome safeguard.)
4. Copy the JSON printed after `[TSXAL] report JSON` and send it to me.

Option B tests the MAIN world only. Option A also tests the ISOLATED world, which answers
"is MAIN-world execution required?".

---

## What to send back

- The verdict line (e.g. `COMPATIBLE_CANDIDATE`).
- The copied JSON (it contains the hostname `topstepx.com`, iframe info, method availability,
  symbol, drawing **count**: no account details, no paths). Look it over before sending.
- Which account type (practice) and instrument(s) were open.
- Anything odd (errors on the extension card, chart flicker, etc.: none are expected).

## How to read the verdict

| Verdict | Meaning | Next step |
|---|---|---|
| `COMPATIBLE_CANDIDATE` | Iframe is same-origin and `createShape` / `removeEntity` / `getShapeById` exist | Proceed to P02 (after your OK) |
| `API_INCOMPLETE` | API found, some drawing functions missing | I'll investigate alternatives |
| `API_NOT_FOUND` | Iframe readable but no `tradingViewApi` (TopstepX may have renamed it) | Investigate other globals (read-only) |
| `CROSS_ORIGIN` | Chart is served from another origin: unreachable | Approach not viable as-is. Stop and reassess |
| `NO_CHART_IFRAME` | No chart found | Make sure the chart is fully loaded and retry |

Expected (based on the reference repo, **not yet confirmed**): `COMPATIBLE_CANDIDATE` in MAIN,
`API_NOT_FOUND` in ISOLATED, so "MAIN world required: true".
