// Generates diagnostic/console-snippet.js from diagnostic/probe.js so the
// DevTools snippet and the extension always run identical probe code.
// Usage: node scripts/build-snippet.mjs   (tests fail if the snippet is stale)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export function buildSnippet() {
  const probe = readFileSync(join(root, 'diagnostic/probe.js'), 'utf8')
    .replace(/\r\n/g, '\n')
    .replace(/\nif \(typeof module[\s\S]*$/, '\n');
  return `// TopstepX Auto Levels — P01 READ-ONLY console diagnostic (generated; do not edit).
// Paste into the DevTools Console of your TopstepX chart tab (top frame).
// It draws nothing and reads no orders, positions, account data or prices.
(function () {
${probe}
  var r = tsxalProbe(window);
  console.log('[TSXAL] verdict:', r.verdict);
  console.log('[TSXAL] report JSON (copy this):\\n' + JSON.stringify(r, null, 2));
  return r.verdict;
})();
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(join(root, 'diagnostic/console-snippet.js'), buildSnippet());
  console.log('wrote diagnostic/console-snippet.js');
}
