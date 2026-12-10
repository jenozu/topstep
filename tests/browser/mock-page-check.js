// MOCKED BROWSER CHECK — not a TopstepX test.
// Loads the diagnostic extension into real Chromium, serves a FAKE page at
// https://topstepx.com/ (Playwright request interception; nothing reaches the
// real site), which builds a blob: iframe containing a FAKE tradingViewApi,
// then runs the same executeScript calls the popup makes in MAIN and ISOLATED
// worlds. This verifies browser-level mechanics (same-origin blob iframe
// access, world isolation), not that TopstepX's real chart behaves this way.
//
// Usage: node tests/browser/mock-page-check.js
'use strict';
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { chromium } = require('playwright');

const EXT = path.join(__dirname, '../../diagnostic');

const FAKE_PAGE = `<!DOCTYPE html><html><body><h1>FAKE TopstepX (mock)</h1><script>
const inner = '<!DOCTYPE html><html><body><script>' +
  'window.__mutations = 0;' +
  'const chart = {' +
  '  symbol: () => "CON.F.US.MNQ.H27",' +
  '  getAllShapes: () => [{ id: "user-drawing-1", name: "trend_line" }],' +
  '  getShapeById: () => ({ getPoints(){}, setPoints(){ window.__mutations++; }, getProperties(){}, setProperties(){ window.__mutations++; } }),' +
  '  createShape: () => { window.__mutations++; return "x"; },' +
  '  removeEntity: () => { window.__mutations++; },' +
  '  removeAllShapes: () => { window.__mutations++; }' +
  '};' +
  'window.tradingViewApi = { activeChart: () => chart, chartsCount: () => 1, activeChartIndex: () => 0 };' +
  '<\\/script></body></html>';
const url = URL.createObjectURL(new Blob([inner], { type: 'text/html' }));
const f = document.createElement('iframe');
f.id = 'tradingview_mock01';
f.src = url;
document.body.appendChild(f);
</script></body></html>`;

(async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tsxal-'));
  const ctx = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium', // full Chromium (new headless) — headless-shell cannot load extensions
    headless: true,
    args: ['--headless=new', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
  });
  try {
    await ctx.route('https://topstepx.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: FAKE_PAGE }));

    const page = await ctx.newPage();
    await page.goto('https://topstepx.com/trade');
    await page.waitForFunction(() => {
      const f = document.getElementById('tradingview_mock01');
      return f && f.contentWindow && f.contentWindow.tradingViewApi;
    });

    // Unpacked extension ids are deterministic: sha256(absolute path), first 32 hex
    // digits mapped 0-f -> a-p. (No background worker exists to read the id from.)
    const hex = require('node:crypto').createHash('sha256').update(EXT).digest('hex').slice(0, 32);
    const extId = [...hex].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');

    const popup = await ctx.newPage();
    const popupErrors = [];
    popup.on('pageerror', (e) => popupErrors.push(String(e)));
    await popup.goto(`chrome-extension://${extId}/popup.html`);

    const result = await popup.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ url: 'https://topstepx.com/*' });
      const run = async (world) => (await chrome.scripting.executeScript({ target: { tabId: tab.id }, world, func: tsxalProbe }))[0].result;
      return { main: await run('MAIN'), isolated: await run('ISOLATED') };
    });
    const mutations = await page.evaluate(() => document.getElementById('tradingview_mock01').contentWindow.__mutations);

    const summary = {
      mainVerdict: result.main.verdict,
      isolatedVerdict: result.isolated.verdict,
      iframeScheme: result.main.iframes.candidates[0] && result.main.iframes.candidates[0].srcScheme,
      symbolClass: result.main.iframes.candidates[0] && result.main.iframes.candidates[0].api && result.main.iframes.candidates[0].api.symbolClass,
      mutationsOnFakeChart: mutations,
      popupErrors
    };
    console.log(JSON.stringify(summary, null, 2));
    const pass = summary.mainVerdict === 'COMPATIBLE_CANDIDATE' && summary.isolatedVerdict !== 'COMPATIBLE_CANDIDATE' &&
      mutations === 0 && popupErrors.length === 0;
    console.log(pass ? 'MOCK BROWSER CHECK: PASS' : 'MOCK BROWSER CHECK: FAIL');
    process.exitCode = pass ? 0 : 1;
  } finally {
    await ctx.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
