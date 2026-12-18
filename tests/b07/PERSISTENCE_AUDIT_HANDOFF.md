# B07/P05 retrospective persistence audit and coordinator handoff

Status: PARTIAL / HOLD ACCEPTANCE. Audit of accessible sources only; no assertion that inaccessible local files do not exist.

## Checkpoints
- Trade Brain draft PR 11: d0ed49af16b4f651b5986b01dddebb6463dfb469, open at audit. Specification, oracle and README present.
- Topstep recovery baseline: 448d624ccf44d342190be808dd30ec85374422c6.
- Topstep first recovery: 919556233f868b2aff1e57ec3fba970fc337961e.
- Topstep follow-up: ec64200104e6f31b10d5162ffe1de57124512291, verified remote branch qa/b07-synthetic-harness-recovery. No PR for this branch at audit.
- This audit is documentation-only, on the same authorized branch. Its commit is identified by Git history.

## Reconciliation
Remote tree contains tests/b07-safety.test.js, tests/b07/{README.md,FOLLOWUP.md,bindings.js,bindings-extra.js,check-inventory.cjs,run.cjs,producer_bridge.py}, lib/{bridge,chart,loader,netguard,pubs,rig}.js and oracle/{README.md,scenarios.json,verify-trace.cjs}. Trade Brain specification and verifier were fetched and compared byte-for-byte as returned UTF-8 text with Topstep oracle copies: identical. No duplicate code or specification added.

Conversation-only coordinator handoff consolidated here: 54 IDs registered, 22 original probes retained, 20 additional bounded probes, 12 adapter placeholders. Zero actual candidate executions or verified passes in these recovery checkpoints. Earlier reported 54 expected traces accepted and 16 corrupted traces detected are oracle sanity claims only; raw run evidence not recovered in this audit, not independently verified. Do not count as integrated passes.

Conversation inventory and current mounted workspace contain only original user reference files; no generated B07 Markdown, ZIP, CSV, PowerShell or Python downloads found. Prior conversation retrieval did not surface exact missing downloadable files. Library search was limited; historical sandboxes, desktop worktrees and uncommitted changes are inaccessible. No claim of exhaustive recovery. Do not publish original trading references or personal paths. Existing README contains reproduction commands; no redundant scripts recovered.

## Known defects / outstanding
12 adapter placeholders: P05 P08 A01 A02 A06 A13 A15 T09 T14 F04 F09 F10. Static inspection shows deferred detection in bindings-extra.js searches function source for candidateAction; verify actual behavior before running. Other probes are unvalidated and may have incorrect fixture APIs, status expectations or incomplete variants. No runtime adapter, complete normalized actual traces, independent executable validation or approved candidate acceptance established. No tests run in this audit. No raw evidence fabricated.

Owner decisions: retain existing approved design choices; exact runtime endpoint/manifest, capability boundary, chart mapping/practice attestation remain subject to coordinator/owner review. No live provider, browser installation, chart mutation, merge or production changes authorized.

## Resume
Fetch qa/b07-synthetic-harness-recovery; use clean isolated worktree at verified audit commit. Run node tests/b07/check-inventory.cjs; review actual APIs and repair harness defects before execution. Run inventory and probe commands in README only with explicit coordinator-approved synthetic candidate pins and network-denied environment. Complete all variants and runtime adapter, preserve raw evidence, normalize actual observations, run independent oracle. Keep B07 unchecked until coordinator acceptance. If historical desktop artifacts become accessible, compare against remote tree before recovering sanitized missing files. No further workstreams authorized by this audit.
