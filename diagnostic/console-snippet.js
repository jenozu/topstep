// TopstepX Auto Levels — P01 READ-ONLY console diagnostic (generated; do not edit).
// Paste into the DevTools Console of your TopstepX chart tab (top frame).
// It draws nothing and reads no orders, positions, account data or prices.
(function () {
/*
 * TopstepX Auto Levels — P01 chart compatibility probe (READ-ONLY).
 *
 * This function is injected into the TopstepX page by the diagnostic popup
 * (chrome.scripting.executeScript) or pasted into DevTools via
 * diagnostic/console-snippet.js. It must stay fully self-contained: no
 * closures, no imports, because executeScript serialises the function source.
 *
 * SAFETY CONTRACT (enforced by tests/probe.test.js):
 *   - Never calls createShape, createMultipointShape, removeEntity,
 *     removeAllShapes, setProperties, setPoints or any other mutating method.
 *   - Only uses `typeof` checks plus these read-only calls:
 *     api.activeChart(), api.chartsCount(), api.activeChartIndex(),
 *     chart.getAllShapes() (only the COUNT is reported), chart.symbol()
 *     (classified as NQ / MNQ / other), TradingView.version().
 *   - Never reads localStorage, sessionStorage, cookies, network traffic,
 *     orders, positions, accounts or prices.
 *   - Reports only the page hostname, never the path or query string.
 */
function tsxalProbe(winArg) {
  'use strict';
  var PROBE_VERSION = '0.1.0';
  var win = winArg || window;

  var CHART_METHODS = [
    'createShape', 'createMultipointShape', 'removeEntity', 'getShapeById',
    'getAllShapes', 'symbol', 'onDataLoaded', 'onSymbolChanged', 'dataReady'
  ];
  var API_METHODS = ['activeChart', 'chart', 'chartsCount', 'activeChartIndex'];
  var SHAPE_METHODS = ['getPoints', 'setPoints', 'getProperties', 'setProperties', 'bringToFront'];

  function safe(fn, fallback) {
    try { return fn(); } catch (e) { return fallback; }
  }
  function errName(fn) {
    try { fn(); return null; } catch (e) { return (e && e.name) || 'Error'; }
  }
  function methodMap(obj, names) {
    var out = {};
    for (var i = 0; i < names.length; i++) {
      var n = names[i];
      out[n] = safe(function () { return typeof obj[n] === 'function'; }, false);
    }
    return out;
  }
  function classifySymbol(sym) {
    if (typeof sym !== 'string' || !sym) return 'unknown';
    var s = sym.toUpperCase();
    if (/(^|[^A-Z])MNQ/.test(s)) return 'MNQ';
    if (/(^|[^A-Z])E?NQ/.test(s)) return 'NQ';
    return 'other';
  }
  function srcInfo(src) {
    if (!src) return { scheme: '', host: '' };
    var m = /^([a-z][a-z0-9+.-]*):/i.exec(src);
    var scheme = m ? m[1].toLowerCase() : 'relative';
    var host = '';
    if (scheme === 'http' || scheme === 'https') {
      host = safe(function () { return new URL(src).hostname; }, '');
    }
    if (scheme === 'blob') {
      // blob:https://topstepx.com/<uuid> — report only the embedded origin host.
      host = safe(function () { return new URL(src.slice(5)).hostname; }, '');
    }
    return { scheme: scheme, host: host };
  }

  function inspectApi(api) {
    var r = {
      apiMethods: methodMap(api, API_METHODS),
      chartsCount: null,
      activeChartIndex: null,
      activeChartAvailable: false,
      chartMethods: null,
      shapeCount: null,
      shapeApiMethods: null,
      createShapeArity: null,
      symbolClass: 'unknown',
      symbol: null
    };
    if (r.apiMethods.chartsCount) r.chartsCount = safe(function () { return api.chartsCount(); }, null);
    if (r.apiMethods.activeChartIndex) r.activeChartIndex = safe(function () { return api.activeChartIndex(); }, null);
    if (!r.apiMethods.activeChart) return r;
    var chart = safe(function () { return api.activeChart(); }, null);
    if (!chart) return r;
    r.activeChartAvailable = true;
    r.chartMethods = methodMap(chart, CHART_METHODS);
    if (r.chartMethods.createShape) {
      r.createShapeArity = safe(function () { return chart.createShape.length; }, null);
    }
    if (r.chartMethods.symbol) {
      var sym = safe(function () { return chart.symbol(); }, null);
      r.symbolClass = classifySymbol(sym);
      // Instrument identifier only (as printed in the chart header); truncated.
      r.symbol = typeof sym === 'string' ? sym.slice(0, 40) : null;
    }
    if (r.chartMethods.getAllShapes) {
      var shapes = safe(function () { return chart.getAllShapes(); }, null);
      if (shapes && typeof shapes.length === 'number') {
        r.shapeCount = shapes.length;
        // typeof-only inspection of the first existing shape's API. Nothing is called on it.
        if (shapes.length > 0 && r.chartMethods.getShapeById) {
          var firstId = safe(function () { return shapes[0].id; }, null);
          var shapeApi = firstId != null ? safe(function () { return chart.getShapeById(firstId); }, null) : null;
          if (shapeApi) r.shapeApiMethods = methodMap(shapeApi, SHAPE_METHODS);
        }
      }
    }
    return r;
  }

  var report = {
    probeVersion: PROBE_VERSION,
    timestamp: new Date().toISOString(),
    hostname: safe(function () { return win.location.hostname; }, ''),
    topWindow: {
      hasTradingViewApi: safe(function () { return !!win.tradingViewApi; }, false),
      hasTvWidget: safe(function () { return !!win.tvWidget; }, false),
      hasTradingViewNamespace: safe(function () { return !!win.TradingView; }, false),
      libraryVersion: safe(function () {
        return typeof win.TradingView.version === 'function' ? String(win.TradingView.version()) : null;
      }, null)
    },
    iframes: { total: 0, candidates: [] },
    verdict: 'UNKNOWN',
    notes: []
  };

  var frames = safe(function () { return Array.prototype.slice.call(win.document.querySelectorAll('iframe')); }, []);
  report.iframes.total = frames.length;

  for (var i = 0; i < frames.length; i++) {
    var f = frames[i];
    var id = safe(function () { return f.id || ''; }, '');
    var src = safe(function () { return f.src || ''; }, '');
    var looksLikeTv = id.indexOf('tradingview_') === 0 || /tradingview|charting_library/i.test(src);
    if (!looksLikeTv) continue;
    var si = srcInfo(src);
    var cand = {
      id: id.slice(0, 60),
      srcScheme: si.scheme,
      srcHost: si.host,
      contentWindowAccessible: false,
      accessError: null,
      hasTradingViewApi: false,
      libraryVersion: null,
      api: null
    };
    var cw = safe(function () { return f.contentWindow; }, null);
    if (cw) {
      // Touching a property of a cross-origin window throws a SecurityError.
      cand.accessError = errName(function () { return cw.document; });
      cand.contentWindowAccessible = cand.accessError === null;
      if (cand.contentWindowAccessible) {
        var api = safe(function () { return cw.tradingViewApi; }, null);
        cand.hasTradingViewApi = !!api;
        cand.libraryVersion = safe(function () {
          return typeof cw.TradingView.version === 'function' ? String(cw.TradingView.version()) : null;
        }, null);
        if (api) cand.api = inspectApi(api);
      }
    } else {
      cand.accessError = 'NoContentWindow';
    }
    report.iframes.candidates.push(cand);
  }

  // Verdict
  var c = report.iframes.candidates;
  var ok = false, incomplete = false, crossOrigin = false, noApi = false;
  for (var j = 0; j < c.length; j++) {
    var a = c[j].api;
    if (!c[j].contentWindowAccessible) { crossOrigin = true; continue; }
    if (!c[j].hasTradingViewApi) { noApi = true; continue; }
    if (a && a.activeChartAvailable && a.chartMethods.createShape && a.chartMethods.removeEntity && a.chartMethods.getShapeById) {
      ok = true;
    } else {
      incomplete = true;
    }
  }
  if (ok) report.verdict = 'COMPATIBLE_CANDIDATE';
  else if (incomplete) report.verdict = 'API_INCOMPLETE';
  else if (noApi) report.verdict = 'API_NOT_FOUND';
  else if (crossOrigin) report.verdict = 'CROSS_ORIGIN';
  else report.verdict = 'NO_CHART_IFRAME';

  if (report.topWindow.hasTradingViewApi) report.notes.push('tradingViewApi exists on the top window as well.');
  if (c.length > 1) report.notes.push('More than one chart iframe found: multi-chart handling is required.');
  for (var k = 0; k < c.length; k++) {
    if (c[k].api && c[k].api.chartsCount > 1) report.notes.push('Iframe ' + c[k].id + ' hosts a multi-chart layout (' + c[k].api.chartsCount + ' charts).');
    if (c[k].api && c[k].api.symbolClass === 'other') report.notes.push('Active chart symbol not recognised as NQ/MNQ.');
  }
  return report;
}


  var r = tsxalProbe(window);
  console.log('[TSXAL] verdict:', r.verdict);
  console.log('[TSXAL] report JSON (copy this):\n' + JSON.stringify(r, null, 2));
  return r.verdict;
})();
