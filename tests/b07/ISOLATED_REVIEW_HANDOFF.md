# B07 isolated review checkpoint

All twelve previously adapter-gated IDs now have named isolated regression coverage, reusing existing tests where possible. Five additional tests were authored in tests/b07-safety.test.js. See isolated-coverage.json. These are bounded legacy consumer tests, not implementations of the integrated runtime actions. The 12 integrated adapter gates remain explicit. The existing 42 bounded rig probes are not claimed executable or passing. No acceptance matrix change.

Run from a clean worktree: node tests/b07/check-inventory.cjs; node tests/b07/run-isolated.cjs ../b07-isolated-results.json. The runner executes only Node synthetic regressions, writes sanitized test names/status and counts, and returns nonzero on failure. No actual chart or provider. Existing CI may execute the test file through npm test. No local clone available: GitHub DNS failed in the execution environment. Results remain unexecuted until actual runner/CI evidence is retrieved.

B06 accepted integrated checkpoint, full variants, runtime adapter, normalized raw trace evidence, and owner decisions remain required. Do not merge. Prior audit: 9b8d6a78343d2ae8f5927b3dd26c1b78a28796c2. Reference Trade Brain PR11 d0ed49af16b4f651b5986b01dddebb6463dfb469.
