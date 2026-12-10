# Product Requirements: TopstepX Auto Levels

## 1. Problem

Each session the owner draws 6–12 key levels (prior-day high/low, London high/low,
premarket high/low, support/resistance) by hand on the TopstepX chart. This is slow
and error-prone, and the levels are lost or mislabelled across chart reloads.

## 2. Goal

A lightweight, personal Chrome extension. The owner pastes a list of
`LABEL, PRICE` lines, previews them, and plots them as labelled horizontal lines
on the TopstepX NQ/MNQ chart in one click. Updating, removing and clearing
are safe.

## 3. Non-goals (out of scope, permanently)

Order placement or editing, reading positions/account/P&L/market data, ProjectX
Gateway use, token access, automated trading, telemetry, paid services, and
touching drawings the extension did not create.

## 4. Users

A single user (the repository owner), on desktop Chrome, logged in to TopstepX,
trading NQ/MNQ. Tested on a practice account first.

## 5. Functional requirements

| ID | Requirement | Phase |
|---|---|---|
| FR-01 | Paste multi-line input `LABEL, PRICE` (comma, optional spaces; blank lines and `#` comments ignored) | P03 |
| FR-02 | Parse and validate: numeric price, positive, ≤ 2 decimals, multiple of **0.25** | P03 |
| FR-03 | Preview table of parsed levels with per-line errors before plotting | P03 |
| FR-04 | Plot all valid levels as labelled horizontal lines | P03 |
| FR-05 | Update existing levels (price, label, style) in place or by safe replace | P03 |
| FR-06 | Remove an individual level | P03 |
| FR-07 | Clear all extension-created levels (never others) | P03 |
| FR-08 | Prevent duplicates: same label twice → error. Same price twice → warning. Re-plot never stacks a second copy | P03 |
| FR-09 | Confirmation before replacing an existing plotted set | P03 |
| FR-10 | Meaningful error if no chart, API unavailable, wrong tab | P03 |
| FR-11 | Survive chart reloads: detect lost drawings and offer one-click restore | P03/P05 |
| FR-12 | Default colour scheme by label category (ARCHITECTURE §6) | P03 |
| FR-13 | Customise colour, thickness (1–4), style (solid/dashed/dotted) per category and per level | P04 |
| FR-14 | Toggle visibility of individual levels | P04 |
| FR-15 | Save, load and delete named presets | P04 |
| FR-16 | Import/export levels (text/JSON file) | P04 |
| FR-17 | Remember preferences across sessions (`chrome.storage.local`) | P04 |
| FR-18 | Warn when the active chart symbol is not NQ/MNQ | P03 |

### Input format

```
PDH, 25450.00
PDL, 25120.00
R1, 25475.00
```
Labels: 1–16 characters, `[A-Za-z0-9 _\-/.]`, case-insensitive for duplicate checks.
Prices: `^\d+(\.\d{1,2})?$` after trimming. Thousands separators are rejected
(they would be ambiguous with the comma delimiter).

### Tick validation

NQ and MNQ tick = 0.25. Validation uses integer cents to avoid floating-point
errors: `Math.round(price * 100) % 25 === 0`. Invalid prices are rejected, and the
two nearest valid ticks are shown.

## 6. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-01 | Manifest V3, vanilla JS/HTML/CSS, no runtime dependencies |
| NFR-02 | Permissions: `scripting`, `storage`, TopstepX host only |
| NFR-03 | Zero network requests made by the extension |
| NFR-04 | Plotting 20 levels completes in < 1 s on a loaded chart |
| NFR-05 | Pure logic covered by automated tests using mocked chart interfaces |
| NFR-06 | No claim of live compatibility without the owner's manual confirmation |

## 7. Success criteria

The owner can paste 8 levels and plot them in under 10 seconds. Update/Clear
leave user-made drawings untouched in 100 % of manual tests. No network activity
from the extension appears in DevTools.
