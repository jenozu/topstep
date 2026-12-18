# B07 reconciliation and dependency handoff

Task B07/P05, partial. Topstep draft PR9, branch qa/b07-synthetic-harness-recovery. Parent 5372cd5f456e9ce99d1fa49a630147a6778e3f13. Master checklist still has B06 and B07 unchecked. No coordinator-approved integrated producer/extension pair identified. Producer preparation branch exists, but existence is not approval. Existing README explicitly gates bridge execution on coordinator approval of both checkpoints. Do not bypass this gate.

Hosted failure reconciliation (actual logs):
- 50209565025 at 829fc6c644e18a81276c5080211bc8f54ec3c160: 231/231 Node tests.
- 50209757426 job 154851078998 at 5372cd5f456e9ce99d1fa49a630147a6778e3f13: 230/231, test 36 failed.
- 50209754980 job 154851070365 at 5372cd5f456e9ce99d1fa49a630147a6778e3f13: 229/231, tests 36 and 37 failed.
- tests/b06-integration.test.js:256 expected INSPECT_REQUIRED, actual LIFECYCLE_UNSETTLED; :266 expected 1 mutation, actual 0. Timing sensitivity suspected, not proven. Refer to B06 owner; do not alter production or B06 tests. Previous evidence-only commit did not modify tests.

Counts for acceptance matrix: registered 54, authored bounded 42 (unverified), integrated adapter gates 12, bounded rig executed 0, passed 0, failed 0, dependency-blocked 54 under existing approval gate. Normalized application observations verified 0. Legacy Node tests are distinct from matrix cases. No expected traces used.

Runner now requires explicit approved pins for bridge probes, validates exact candidate SHA formats and exact unique 54-case observation inventory, and separates probe actions, errors, bounded passes and normalized conformance. This is runner preparation, not complete adapter or raw normalization. No claim that authored probes are correct. Known fixture API mismatches and full variants remain open. No actual chart, provider, merge or activation.

Resume: coordinator supplies exact approved synthetic producer and extension pins and runtime adapter; clean worktrees, network-denied sandbox, existing README commands. Execute each eligible probe, fix B07-only harness defects, retain actual raw evidence, normalize from observed facts only, independently verify all 54 cases. B06 owner investigates timeout tests. No human decision beyond existing approval gates requested. No final acceptance.
