// Static security audit of the diagnostic extension (no browser involved).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIAG = path.join(__dirname, '../diagnostic');
const manifest = JSON.parse(fs.readFileSync(path.join(DIAG, 'manifest.json'), 'utf8'));
const jsFiles = fs.readdirSync(DIAG).filter((f) => f.endsWith('.js'));
// Comments are stripped so documentation of what we do NOT do doesn't trip the audit.
const stripComments = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const source = jsFiles.map((f) => stripComments(fs.readFileSync(path.join(DIAG, f), 'utf8'))).join('\n');

test('manifest is MV3 with only the scripting permission', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['scripting']);
  assert.equal(manifest.optional_permissions, undefined);
  assert.equal(manifest.background, undefined, 'no background worker needed');
  assert.equal(manifest.content_scripts, undefined, 'no always-on content scripts');
});

test('host permissions are restricted to TopstepX', () => {
  assert.deepEqual(manifest.host_permissions, ['https://topstepx.com/*', 'https://*.topstepx.com/*']);
});

test('no network, storage-snooping or order-related code in diagnostic sources', () => {
  const forbidden = [
    /\bfetch\s*\(/, /XMLHttpRequest/, /WebSocket/, /sendBeacon/, /\blocalStorage\b\s*\./,
    /sessionStorage/, /document\.cookie/, /userapi\.topstepx/i, /api\.topstepx/i,
    /projectx/i, /Authorization/i, /Bearer/, /placeOrder|cancelOrder|modifyOrder|setPositionBrackets/i
  ];
  for (const re of forbidden) assert.ok(!re.test(source), 'forbidden pattern found: ' + re);
});

test('no remote code or external URLs loaded by the popup', () => {
  const html = fs.readFileSync(path.join(DIAG, 'popup.html'), 'utf8');
  assert.ok(!/src="https?:/i.test(html));
  assert.ok(!/href="https?:/i.test(html));
  assert.ok(!/\beval\s*\(|new Function/.test(source));
});


for (const [directory, permissions] of [['p02', ['scripting']], ['p03', ['scripting', 'storage']]]) {
  test(directory + ' manifest retains narrow extension capabilities', () => {
    const m = JSON.parse(fs.readFileSync(path.join(__dirname, '..', directory, 'manifest.json'), 'utf8'));
    assert.equal(m.manifest_version, 3);
    assert.deepEqual(m.permissions, permissions);
    assert.deepEqual(m.host_permissions, ['https://topstepx.com/*']);
    for (const key of ['optional_permissions', 'optional_host_permissions', 'background', 'content_scripts', 'externally_connectable', 'web_accessible_resources', 'devtools_page']) {
      assert.equal(m[key], undefined, 'unexpected capability: ' + key);
    }
  });
}
