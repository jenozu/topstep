/* global tsxalProbe, chrome */
'use strict';

// Runs the read-only probe in both the page's MAIN world and the extension's
// ISOLATED world so we can see empirically which one can reach the chart API.

const ALLOWED_HOST = /(^|\.)topstepx\.com$/;
const VERDICT_TEXT = {
  COMPATIBLE_CANDIDATE: ['ok', 'Chart drawing API found (createShape / removeEntity / getShapeById).'],
  API_INCOMPLETE: ['warn', 'Chart API found but some drawing functions are missing.'],
  API_NOT_FOUND: ['bad', 'Chart iframe accessible, but no tradingViewApi object.'],
  CROSS_ORIGIN: ['bad', 'Chart iframe is cross-origin: its API cannot be reached.'],
  NO_CHART_IFRAME: ['bad', 'No TradingView chart iframe found. Is a chart open and fully loaded?'],
  UNKNOWN: ['warn', 'Unknown result.']
};

const $ = (id) => document.getElementById(id);

async function runIn(tabId, world) {
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId }, world, func: tsxalProbe });
    return res ? res.result : { error: 'No result returned' };
  } catch (e) {
    return { error: String(e && e.message ? e.message : e) };
  }
}

function row(label, value) {
  const tr = document.createElement('tr');
  const a = document.createElement('td');
  const b = document.createElement('td');
  a.textContent = label;
  b.textContent = value;
  tr.append(a, b);
  return tr;
}

function render(main, isolated) {
  const box = $('summary');
  box.replaceChildren();
  if (main.error) {
    const d = document.createElement('div');
    d.className = 'verdict bad';
    d.textContent = 'Could not run in page: ' + main.error;
    box.append(d);
    return;
  }
  const [cls, text] = VERDICT_TEXT[main.verdict] || VERDICT_TEXT.UNKNOWN;
  const v = document.createElement('div');
  v.className = 'verdict ' + cls;
  v.textContent = main.verdict + ' — ' + text;
  box.append(v);

  const t = document.createElement('table');
  const c = main.iframes.candidates[0];
  t.append(row('Host', main.hostname));
  t.append(row('Iframes / chart candidates', main.iframes.total + ' / ' + main.iframes.candidates.length));
  if (c) {
    t.append(row('Chart iframe src scheme', c.srcScheme + (c.srcHost ? ' (' + c.srcHost + ')' : '')));
    t.append(row('Iframe accessible (same-origin)', String(c.contentWindowAccessible)));
    t.append(row('tradingViewApi present', String(c.hasTradingViewApi)));
    if (c.api) {
      const m = c.api.chartMethods || {};
      t.append(row('createShape / removeEntity / getShapeById',
        [m.createShape, m.removeEntity, m.getShapeById].map(String).join(' / ')));
      t.append(row('getAllShapes', String(m.getAllShapes)));
      t.append(row('Charts in layout / active index', c.api.chartsCount + ' / ' + c.api.activeChartIndex));
      t.append(row('Symbol (class)', (c.api.symbol || '?') + ' (' + c.api.symbolClass + ')'));
      t.append(row('Existing drawings (count only)', String(c.api.shapeCount)));
    }
    t.append(row('Library version', String(c.libraryVersion)));
  }
  const isoReach = !isolated.error && isolated.verdict === 'COMPATIBLE_CANDIDATE';
  t.append(row('Reachable from ISOLATED world', isolated.error ? 'error: ' + isolated.error : String(isoReach)));
  t.append(row('MAIN world required', String(main.verdict === 'COMPATIBLE_CANDIDATE' && !isoReach)));
  box.append(t);
  for (const n of main.notes) {
    const p = document.createElement('p');
    p.textContent = 'Note: ' + n;
    box.append(p);
  }
}

$('run').addEventListener('click', async () => {
  $('summary').textContent = 'Running…';
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let host = '';
  try { host = new URL(tab && tab.url).hostname; } catch (e) { /* no url = no host permission */ }
  if (!tab || !ALLOWED_HOST.test(host)) {
    $('summary').textContent = 'Open your TopstepX chart tab first, then click Run diagnostic.';
    return;
  }
  const main = await runIn(tab.id, 'MAIN');
  const isolated = await runIn(tab.id, 'ISOLATED');
  const full = { main, isolated };
  render(main, isolated);
  $('raw').textContent = JSON.stringify(full, null, 2);
  $('raw-wrap').hidden = false;
  $('copy').hidden = false;
});

$('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText($('raw').textContent);
  $('copy').textContent = 'Copied';
  setTimeout(() => { $('copy').textContent = 'Copy report'; }, 1500);
});
