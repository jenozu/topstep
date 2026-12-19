'use strict';

const $ = id => document.getElementById(id);
const ctl = LF.controller({
  symbol: 'MNQ',
  contract_id: 'SYNTH:MNQ:2026-12',
  contract_name: 'MNQZ26',
  rollover_id: 'synthetic-2026-12',
  trading_date: '2026-12-10',
  source: 'synthetic'
});

let fixture = null;
let pending = null;
let projection = null;
const timeframes = ['1m', '5m', '15m', '30m', '1h', '4h'];
const clock = () => Date.parse($('clock').value);
const titleCase = value => String(value ?? '—').replace(/_/g, ' ').replace(/\b\w/g, x => x.toUpperCase());

function setStatus(text, kind = '') {
  const el = $('status');
  el.textContent = text;
  el.className = `status ${kind}`.trim();
}

function renderReport() {
  if (!fixture) return;
  const instrument = fixture.instrument;
  $('instrument-title').textContent = `${instrument.contract_name} · ${instrument.contract_id}`;
  $('session-meta').textContent = `Trading date ${fixture.session_et.trading_date} · ${titleCase(fixture.session_et.phase)} · ${fixture.feed.connection} / ${fixture.feed.freshness}`;
  $('report-title').textContent = fixture.warnings?.[0] || 'Synthetic premarket report';
  $('setup-state').textContent = titleCase(fixture.setup_state);
  $('setup-state').className = `pill ${fixture.setup_state === 'READY' ? 'ready' : 'warn'}`;
  $('htf-context').textContent = titleCase(fixture.htf_context);
  $('ltf-momentum').textContent = titleCase(fixture.ltf_momentum);
  $('alignment').textContent = titleCase(fixture.alignment);
  $('analysis-origin').textContent = titleCase(fixture.provenance?.analysis_origin);

  const scenario = fixture.preferred_scenario;
  $('scenario-direction').textContent = scenario ? titleCase(scenario.direction) : 'Unavailable';
  $('scenario-copy').textContent = scenario
    ? `${titleCase(scenario.family)} scenario · entry ${scenario.entry_zone.lower.toFixed(2)}–${scenario.entry_zone.upper.toFixed(2)} · stop ${scenario.stop_loss.toFixed(2)} · target ${scenario.targets?.[0]?.label ?? '—'}`
    : 'No preferred scenario is available in this fixture.';
  $('scenario-tags').replaceChildren();
  for (const tag of [scenario?.state, ...(scenario?.confirmations ?? []).map(x => `${x.description}: ${x.status}`), ...(scenario?.risk_warnings ?? [])].filter(Boolean)) {
    const el = document.createElement('span'); el.textContent = titleCase(tag); $('scenario-tags').append(el);
  }
}

function renderLevels() {
  const levels = fixture?.levels ?? fixture?.liquidity ?? [];
  $('level-count').textContent = `${levels.length} level${levels.length === 1 ? '' : 's'}`;
  const root = $('levels'); root.replaceChildren();
  if (!levels.length) { root.innerHTML = '<p class="muted">No validated session levels in this fixture.</p>'; return; }
  for (const level of levels) {
    const row = document.createElement('div'); row.className = 'level-row';
    const label = document.createElement('div');
    label.innerHTML = `<strong>${level.label}</strong><span>${titleCase(level.kind)} · ${level.timeframe} · ${titleCase(level.status)}</span>`;
    const value = document.createElement('strong'); value.textContent = Number(level.zone.lower).toFixed(2);
    row.append(label, value); root.append(row);
  }
}

function renderSnr() {
  const root = $('snr-grid'); root.replaceChildren();
  for (const timeframe of timeframes) {
    const snr = fixture?.timeframes?.[timeframe]?.snr ?? {};
    const available = snr.availability === 'available' && Number.isFinite(snr.value);
    const card = document.createElement('div'); card.className = `snr-item ${available ? 'available' : 'warmup'}`;
    const value = available ? Number(snr.value).toFixed(2) : 'Warmup';
    card.innerHTML = `<span class="tf">${timeframe.toUpperCase()}</span><strong class="snr-value">${value}</strong><span class="direction">${available ? titleCase(snr.direction) : titleCase(snr.availability || 'unavailable')}</span>`;
    root.append(card);
  }
}

function renderChart(message = '') {
  const view = ctl.view();
  $('drawing-mode').textContent = view.enabled ? 'Sync enabled' : 'Sync disabled';
  $('drawing-mode').className = `pill ${view.enabled ? 'ready' : 'neutral'}`;
  const root = $('chart'); root.replaceChildren();
  const lines = [...view.manual, ...view.owned];
  if (!lines.length) { root.innerHTML = '<div class="chart-empty">No lines in memory.</div>'; }
  else {
    const prices = lines.map(x => x.price);
    const lo = Math.min(...prices) - 10, hi = Math.max(...prices) + 10;
    for (const line of lines) {
      const el = document.createElement('div'); el.className = 'line';
      el.style.top = `${((hi - line.price) / (hi - lo) * 100)}%`;
      el.style.borderColor = line.color;
      el.style.borderTopStyle = line.dashed ? 'dashed' : 'solid';
      el.textContent = `${line.label}  ${line.price.toFixed(2)}`;
      root.append(el);
    }
  }
  $('line-summary').textContent = `${view.manual.length} manual user line${view.manual.length === 1 ? '' : 's'} · ${view.owned.length} assistant-owned line${view.owned.length === 1 ? '' : 's'} · in-memory only${message ? ` · ${message}` : ''}`;
  $('list').textContent = lines.map(x => `${x.label} — ${x.price.toFixed(2)}`).join('\n');
}

function paint(message = '') {
  renderReport(); renderLevels(); renderSnr(); renderChart(message);
}

function action(fn) {
  try { fn(); paint(); }
  catch (error) { setStatus(error.message, 'warn'); paint(error.message); }
}

async function loadFixture() {
  try {
    setStatus('Loading local fixture…');
    const [fixtureResponse, projectionResponse] = await Promise.all([
      fetch('fixtures/ready.json', { cache: 'no-store' }),
      fetch('../docs/offline-preview/synthetic-projection.json', { cache: 'no-store' })
    ]);
    if (!fixtureResponse.ok || !projectionResponse.ok) throw new Error('Local fixture files unavailable — launch from the repository HTTP server.');
    fixture = await fixtureResponse.json();
    projection = await projectionResponse.json();
    pending = projection;
    renderReport(); renderLevels(); renderSnr(); renderChart();
    $('last-refresh').textContent = `Loaded ${new Date().toLocaleTimeString()}`;
    setStatus('Fixture loaded — explicit Apply required');
  } catch (error) {
    setStatus(error.message, 'warn');
    $('session-meta').textContent = 'Launch with: python3 -m http.server 8765';
  }
}

function refreshReport() {
  if (!fixture || !projection) throw new Error('Load the local fixture first.');
  pending = JSON.parse(JSON.stringify(projection));
  $('last-refresh').textContent = `Refreshed ${new Date().toLocaleTimeString()}`;
  setStatus('Synthetic report refreshed — explicit Apply required');
  paint();
}

for (const category of LF.categories) {
  const label = document.createElement('label');
  const input = document.createElement('input'); input.type = 'checkbox'; input.value = category; input.checked = true;
  label.append(input, document.createTextNode(category)); $('categories').append(label);
  input.onchange = () => action(() => ctl.categories([...$('categories').querySelectorAll('input:checked')].map(x => x.value)));
}

$('load-fixture').onclick = () => loadFixture();
$('refresh-report').onclick = () => { try { refreshReport(); } catch (e) { setStatus(e.message, 'warn'); } };
$('advance-clock').onclick = () => {
  const next = new Date(clock() + 30000).toISOString().replace('.000Z', 'Z');
  $('clock').value = next;
  action(() => ctl.expire(clock()));
  setStatus(`Fixture clock advanced to ${next}`);
};
$('clock').onchange = () => action(() => ctl.expire(clock()));
$('enable').onchange = () => action(() => ctl.enable($('enable').checked));
$('file').onchange = async () => {
  pending = null;
  try {
    const file = $('file').files[0];
    if (!file || file.size > 200000) throw new Error('Invalid file size');
    pending = JSON.parse(await file.text());
    setStatus('Projection imported — explicit Apply required');
  } catch (error) { setStatus(`Import rejected: ${error.message}`, 'warn'); }
};
$('apply').onclick = () => action(() => ctl.apply(pending, clock()));
$('refresh').onclick = () => action(() => ctl.refresh(clock()));
$('clear').onclick = () => action(() => ctl.clear());

paint();
loadFixture();
