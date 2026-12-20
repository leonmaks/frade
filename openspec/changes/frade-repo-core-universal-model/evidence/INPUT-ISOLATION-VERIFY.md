# Universal Model input isolation verification

The amendment covers the active metamodel-domain quality fixtures and removal of the external checkout export. The 48 historical source files matched the size and SHA-256 recorded in `repository-applicability-20261113/analysis.json` before removal. All 48 corresponding recovery files matched the same historical index. Original repositories, remote refs and historical evidence are outside this source change.

| Check | Result |
|---|---|
| Strict OpenSpec validation and confined PRE | PASS on the D19 contract. Earlier capacity outcomes remain separately owned. |
| Missing-source RED | Temporarily renamed the exact tracked export directory in this checkout and ran the two quality suites. Four tests failed with ENOENT on the old metamodel path and 28 unaffected cases passed. Restored the export directory after the run. |
| Missing-source GREEN | Regenerated first-party synthetic metadata and observations, repeated the same probe with the directory absent, and passed all 33 tests. Restored the checkout directory before staging its removal. |
| Final unit and BDD | 33 passed, zero failed or pending after removing the 48 tracked export files. The raw Vitest result is `input-isolation-quality-results.json`. |
| Package and consumer typecheck, package build, targeted lint and format | PASS. |
| Repository linkage | Structural traceability PASS, including 19 expanded Universal Model cases across 11 requirements and six features. The initial checker invocation could not resolve TypeScript. Installing the repository-application tool dependencies resolved it. No repository-application tests were run. |
| Product sources and active input paths | The source tree comparison is recorded in `input-isolation-source-binding.json`. The active package, app and script search for the retired export returned no matches. |

The replacement projects typed source attributes and governance declarations into the existing quality policy. The tests retain 784 observations, 309 missing required slots, 21 findings on seven systems, conflict values with distinct origins for 19 enum declarations, literal dotted-key behavior and the absence of a false native-readiness result. An additional test checks deterministic, independent generation. No production model or importer change is required.

OpenSpec verification is scoped to D19 and section 9. The source change satisfies the fixture replacement, provenance and active-export removal parts of the amendment. The not-yet-executed full A/B configurations, sample DTOs and third structure remain product acceptance tasks. This checkpoint does not record original-source parity, cumulative Universal Model acceptance or a new capacity verdict.

Commands used after the source change:

```powershell
pnpm --filter @frade/metamodel-domain exec vitest run tests/universal/quality.test.ts tests/bdd/universal-quality.test.ts --reporter=json --outputFile <evidence-report-path>
pnpm --filter @frade/metamodel-domain typecheck
pnpm --filter @frade/metamodel-domain build
pnpm exec eslint packages/metamodel-domain/tests/universal/quality-fixture.ts packages/metamodel-domain/tests/universal/quality.test.ts packages/metamodel-domain/tests/bdd/universal-quality.test.ts
pnpm exec prettier --check packages/metamodel-domain/tests/universal/quality-fixture.ts packages/metamodel-domain/tests/universal/quality.test.ts packages/metamodel-domain/tests/bdd/universal-quality.test.ts
node scripts/check-repo-traceability.mjs
openspec validate frade-repo-core-universal-model --strict
```
