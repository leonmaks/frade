# KA fixture implementation verification

The fixture emits 138 invented objects across 19 types and 22 data files. An independent adapter inspection confirms the imported counts, 21 integration objects, pagination, derived references, unresolved-reference diagnostics and SHA-256 for input files. Data, schemas and documentation are generated in disposable directories. Two runs produce byte-identical repository and metamodel files and manifests. The first run of the new regression against the old fixture failed on an unavailable legacy path. The current fixture ignores those legacy environment settings.

The public adapter, file selection, persistence, repository identity, renderer and routing implementation are unchanged. Tests use synthetic IDs and titles in their original interactions. The normal Desktop consumer uses the same workspace path and metadata checks before opening the synthetic fixture and persists edits only to its own test repository. The preservation case verifies every file in an untouched generated copy. Outside repositories and publication records remain available for explicit user attachment.

| Verification | Result |
|---|---|
| Strict OpenSpec validation and independent PRE | PASS. The two unavailable-model attempts remain in the earlier reports. |
| Fixture RED | FAIL as expected. Vitest reported ENOENT on the deliberately missing configured source directory. |
| Affected adapter cases | PASS. Eight tests across fixture independence, load/paging, write, watch and recovery after process interruption, including a final run after the fixture's system status changed. |
| Adapter typecheck, current Desktop build and Desktop typecheck | PASS. The Desktop build used the feature worktree. |
| KA traceability and Workbench boundaries | PASS. 32 requirements and 48 scenarios in the existing KA registry. |
| Desktop primary consumer cases | The first batch passed four diagram cases before a Draw.io focus-count failure. A focused repeat passed without a change. The Frade navigator counterpart passed on the next batch. Both notation cases then reproduced an incorrect synthetic status. After the input record was corrected, 11 remaining diagram, parking and Workbench cases passed in 1.5 minutes with the original assertions. |
| Theme and restore | Seven of eight selected cases passed in the first batch. The remaining test used two ambiguous Dark selectors, exposed in successive runs. Selecting the built-in Dark option by its exact accessible name fixed both sites. The repeated test passed with the original transition and restore assertions. |
| Performance | PASS at p95 132.7 ms with the unchanged 150 ms budget, 20 warmups and 100 requests on the specified Windows hardware. |
| OpenSpec verification | For this branch, the fixture isolation RED/GREEN and absolute-path audit verify self-contained input. The local profile readback and Desktop restore and attachment tests verify detachment and explicit opening. The compatibility paths through public workbench and adapter APIs and both diagram renderers are exercised. Historical evidence stays attached to its original inputs. |
| Remaining requirement | The replacement-corpus requirement and full scope completeness depend on the Universal Model owner. Its amendment is undergoing separate PRE. Feature-wide POST and archive are pending. Full workspace release tests and historical external-source parity were outside this branch's check batch. |

Commands used in this checkpoint include:

```powershell
node --version
pnpm --version
pnpm --filter @frade/adapter-sberea-yaml exec vitest run tests/fixture-isolation.test.ts tests/real-data.test.ts tests/write.test.ts tests/watch.test.ts tests/recovery.test.ts
pnpm --filter @frade/adapter-sberea-yaml typecheck
pnpm --filter @frade/desktop build
pnpm --filter @frade/desktop typecheck
node scripts/check-ka-traceability.mjs
node scripts/check-workbench-boundaries.mjs
openspec validate frade-external-data-isolation --strict
```

The Playwright commands covered 26 selected Workbench, startup, diagram, parking, theme and performance cases, with failures and focused repeats retained. The runtime evidence stays in the worktree's `apps/desktop/test-results`, including `isolation-performance` and the distinct failed outputs. Cases are selected for fixture impact. The startup sample covers built and dev builds, light, dark, high contrast and system modes, compact and comfortable density.

## POST evidence follow-up

The initial scoped POST returned FAIL. The evidence link records the raw outcome. Package verification was repeated with machine-readable output for the selected cases. The adapter report records eight passes. The first 25-case Desktop report records 23 passes and two strict-mode failures. Both failures occurred on restart when the status locator matched both backend readiness and the theme publication notice.

The two affected test locations now identify the backend status by its text prefix while retaining the exact `Backend: ready` assertion. One location serves both diagram engines. The three affected cases passed in the focused report. The 22 unaffected passes from the first report and the three focused passes cover the same 25 selected cases. The performance test was retained from its independent original run because its test and inputs are unchanged. The source binding lists the report hashes and the exact affected test files. Product source trees are byte-identical to the original baseline.
