// MOCKED tests for the P01 read-only probe. These run against hand-built fake
// DOM / TradingView objects in Node. They prove the probe's logic and safety
// contract only; they say NOTHING about live TopstepX compatibility.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { tsxalProbe } = require('../diagnostic/probe.js');

const MUTATORS = ['createShape', 'createMultipointShape', 'removeEntity', 'removeAllShapes',
  'setProperties', 'setPoints', 'bringToFront', 'hideAllDrawingTools'];

function makeChart({ symbol = 'CON.F.US.MNQ.H27', shapes = [{ id: 'user-1', name: 'trend_line' }], omit = [] } = {}) {
  const calls = [];
  const shapeApi = {};
  for (const m of ['getPoints', 'getProperties']) shapeApi[m] = () => { calls.push('shape.' + m); return []; };
  for (const m of ['setPoints', 'setProperties', 'bringToFront']) {
    shapeApi[m] = () => { calls.push('MUTATE shape.' + m); throw new Error('mutator called'); };
  }
  const chart = {
    symbol: () => { calls.push('symbol'); return symbol; },
    getAllShapes: () => { calls.push('getAllShapes'); return shapes; },
    getShapeById: (id) => { calls.push('getShapeById'); return shapes.some((s) => s.id === id) ? shapeApi : null; },
    onDataLoaded: () => ({}), onSymbolChanged: () => ({}), dataReady: () => true
  };
  for (const m of MUTATORS) chart[m] = function (a, b) { calls.push('MUTATE ' + m); throw new Error('mutator called'); };
  for (const m of omit) delete chart[m];
  return { chart, calls };
}

function makeApi(chart, { chartsCount = 1 } = {}) {
  return {
    activeChart: () => chart,
    chart: () => chart,
    chartsCount: () => chartsCount,
    activeChartIndex: () => 0
  };
}

function makeWin(iframes, extra = {}) {
  return Object.assign({
    location: { hostname: 'topstepx.com', pathname: '/trade/SECRET-ACCOUNT-123', search: '?acct=999' },
    document: { querySelectorAll: (sel) => (sel === 'iframe' ? iframes : []) },
    localStorage: { getItem: () => 'SECRET_TOKEN_abc', token: 'SECRET_TOKEN_abc' }
  }, extra);
}

function sameOriginFrame(contentWindow, id = 'tradingview_ab12', src = 'blob:https://topstepx.com/1234-uuid') {
  return { id, src, contentWindow: Object.assign({ document: {} }, contentWindow) };
}

function crossOriginFrame() {
  const cw = new Proxy({}, { get() { const e = new Error('Blocked'); e.name = 'SecurityError'; throw e; } });
  return { id: 'tradingview_x', src: 'https://s.tradingview.com/widget', contentWindow: cw };
}

test('no iframes -> NO_CHART_IFRAME', () => {
  const r = tsxalProbe(makeWin([]));
  assert.equal(r.verdict, 'NO_CHART_IFRAME');
  assert.equal(r.iframes.total, 0);
});

test('unrelated iframes are ignored', () => {
  const r = tsxalProbe(makeWin([{ id: 'intercom', src: 'https://widget.intercom.io', contentWindow: {} }]));
  assert.equal(r.iframes.total, 1);
  assert.equal(r.iframes.candidates.length, 0);
  assert.equal(r.verdict, 'NO_CHART_IFRAME');
});

test('cross-origin chart iframe -> CROSS_ORIGIN', () => {
  const r = tsxalProbe(makeWin([crossOriginFrame()]));
  assert.equal(r.verdict, 'CROSS_ORIGIN');
  assert.equal(r.iframes.candidates[0].contentWindowAccessible, false);
  assert.equal(r.iframes.candidates[0].accessError, 'SecurityError');
  assert.equal(r.iframes.candidates[0].srcHost, 's.tradingview.com');
});

test('same-origin iframe without tradingViewApi -> API_NOT_FOUND', () => {
  const r = tsxalProbe(makeWin([sameOriginFrame({})]));
  assert.equal(r.verdict, 'API_NOT_FOUND');
});

test('full mocked API -> COMPATIBLE_CANDIDATE with method map', () => {
  const { chart } = makeChart();
  const r = tsxalProbe(makeWin([sameOriginFrame({ tradingViewApi: makeApi(chart) })]));
  assert.equal(r.verdict, 'COMPATIBLE_CANDIDATE');
  const c = r.iframes.candidates[0];
  assert.equal(c.srcScheme, 'blob');
  assert.equal(c.srcHost, 'topstepx.com');
  assert.equal(c.api.chartMethods.createShape, true);
  assert.equal(c.api.chartMethods.removeEntity, true);
  assert.equal(c.api.chartMethods.getShapeById, true);
  assert.equal(c.api.shapeCount, 1);
  assert.equal(c.api.shapeApiMethods.setProperties, true);
  assert.equal(c.api.symbolClass, 'MNQ');
});

test('missing removeEntity -> API_INCOMPLETE', () => {
  const { chart } = makeChart({ omit: ['removeEntity'] });
  const r = tsxalProbe(makeWin([sameOriginFrame({ tradingViewApi: makeApi(chart) })]));
  assert.equal(r.verdict, 'API_INCOMPLETE');
});

test('SAFETY: probe never calls a mutating chart or shape method', () => {
  const { chart, calls } = makeChart({ shapes: [{ id: 'a' }, { id: 'b' }] });
  tsxalProbe(makeWin([sameOriginFrame({ tradingViewApi: makeApi(chart) })]));
  assert.deepEqual(calls.filter((c) => c.startsWith('MUTATE')), []);
  // Shape API is inspected with typeof only: no shape method is invoked at all.
  assert.deepEqual(calls.filter((c) => c.startsWith('shape.')), []);
});

test('SAFETY: report contains no token, path, query or storage content', () => {
  const { chart } = makeChart();
  const r = tsxalProbe(makeWin([sameOriginFrame({ tradingViewApi: makeApi(chart) })]));
  const json = JSON.stringify(r);
  for (const secret of ['SECRET_TOKEN', 'SECRET-ACCOUNT', 'acct=999', '/trade']) {
    assert.ok(!json.includes(secret), 'leaked ' + secret);
  }
  assert.equal(r.hostname, 'topstepx.com');
});

test('symbol classification: NQ, ENQ, MNQ, other', () => {
  const cases = [
    ['CON.F.US.ENQ.H27', 'NQ'], ['NQH7', 'NQ'], ['/NQ', 'NQ'], ['CME_MINI:NQ1!', 'NQ'],
    ['CON.F.US.MNQ.H27', 'MNQ'], ['MNQH7', 'MNQ'],
    ['CON.F.US.EP.H27', 'other'], ['ES', 'other'], ['', 'unknown']
  ];
  for (const [sym, want] of cases) {
    const { chart } = makeChart({ symbol: sym });
    const r = tsxalProbe(makeWin([sameOriginFrame({ tradingViewApi: makeApi(chart) })]));
    assert.equal(r.iframes.candidates[0].api.symbolClass, want, sym);
  }
});

test('multi-chart layout and multiple iframes produce notes', () => {
  const { chart } = makeChart();
  const r = tsxalProbe(makeWin([
    sameOriginFrame({ tradingViewApi: makeApi(chart, { chartsCount: 2 }) }, 'tradingview_1'),
    sameOriginFrame({ tradingViewApi: makeApi(chart) }, 'tradingview_2')
  ]));
  assert.equal(r.verdict, 'COMPATIBLE_CANDIDATE');
  assert.ok(r.notes.some((n) => n.includes('multi-chart')));
  assert.ok(r.notes.some((n) => n.includes('More than one chart iframe')));
});

test('throwing activeChart() does not crash the probe', () => {
  const api = { activeChart: () => { throw new Error('not ready'); }, chartsCount: () => 1 };
  const r = tsxalProbe(makeWin([sameOriginFrame({ tradingViewApi: api })]));
  assert.equal(r.verdict, 'API_INCOMPLETE');
});

test('probe source is self-contained (no free references beyond window/URL/Date)', () => {
  // executeScript serialises the function; re-evaluating its source in isolation must work.
  const fn = new Function('return ' + tsxalProbe.toString())();
  const { chart } = makeChart();
  assert.equal(fn(makeWin([sameOriginFrame({ tradingViewApi: makeApi(chart) })])).verdict, 'COMPATIBLE_CANDIDATE');
});

test('console snippet is up to date with probe.js', async () => {
  const { buildSnippet } = await import('../scripts/build-snippet.mjs');
  const onDisk = readFileSync(path.join(__dirname, '../diagnostic/console-snippet.js'), 'utf8');
  assert.equal(onDisk.replace(/\r\n/g, '\n'), buildSnippet(), 'run: node scripts/build-snippet.mjs');
});
