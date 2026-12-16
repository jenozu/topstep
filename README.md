# TopstepX Auto Levels

A personal Chrome extension (Manifest V3) for plotting labelled horizontal price
levels such as PDH/PDL, LOH/LOL, PMH/PML and R1/S1 on the TopstepX NQ/MNQ chart.
You paste a list and the levels appear on the chart.

> **Status: P01, compatibility diagnostic only.** The levels extension is not built
> yet. Live TopstepX compatibility has **not** been confirmed. See [docs/PROGRESS.md](docs/PROGRESS.md).

## Scope

The extension only draws horizontal lines. It does **not** place, modify or cancel
orders, and it does not read trade, position, account or market data. It makes no
network requests and does not touch drawings it did not create. Topstep support
confirmed on 2026-12-09 that a personal extension limited to this is permitted.
Details: [docs/SECURITY.md](docs/SECURITY.md).

## Input format (planned)

```
PDH, 25450.00
PDL, 25120.00
LOH, 25380.00
R1, 25475.00
S1, 25100.00
```
Prices must be multiples of 0.25, the NQ/MNQ tick size.

## Repository layout

| Path | Contents |
|---|---|
| `diagnostic/` | P01 read-only compatibility diagnostic (load unpacked in Chrome) |
| `docs/` | PRD, plan, architecture, security, reference analysis, test plan, progress, changelog |
| `docs/manual-tests/` | Step-by-step browser test guides for the owner |
| `tests/` | Automated tests (mocked; Node built-in runner) |
| `scripts/` | Small dev scripts |

## Running the P01 diagnostic

Follow [docs/manual-tests/P01_COMPATIBILITY.md](docs/manual-tests/P01_COMPATIBILITY.md).

## Development

```
npm test                               # mocked + static tests (Node ≥ 20, no install)
python -m pip install -r requirements.txt                    # Python test dependency (tzdata; required on Windows)
python -m unittest discover -s live_first -p 'test_*.py' -v  # Live First synthetic Python tests
node tests/browser/mock-page-check.js  # mocked Chromium check (Playwright)
```

Windows has no system time zone database, so the Python tests need the pinned
`tzdata` package from `requirements.txt` to resolve `America/New_York`.

Contributor and agent rules are in [AGENTS.md](AGENTS.md).

## Credits

The chart-access approach is informed by the MIT-licensed
[topstepx-sl-tp-assistant](https://github.com/cmacha2/topstepx-sl-tp-assistant).
See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
