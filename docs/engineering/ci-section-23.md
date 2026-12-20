# Frade CI operation

## Development

Branch pushes and pull requests run the scoped workflow. **CI result** is the stable aggregate check. The planner records the full event-derived Git endpoints, check owners and concrete commands. Linux and Windows run only their selections. A long-path signal can require Windows checkout even when Windows has no package checks. A deleted branch or tag is recorded as ignored. No development event invokes the release suite.

Each attempt has new plan and outcome artifacts. Their SHA, event, run ID and attempt must agree. Rerun **all jobs** when retrying because an earlier attempt's evidence cannot satisfy the new attempt. A failed checkout or setup, missing platform, cancelled job, or missing/stale/failed check prevents a green aggregate. Windows saves the pre-checkout and outcome evidence outside the checkout directory.

pnpm/action-setup uses the commit already adopted by dependency-refresh, and reads the exact pnpm version from the candidate's package.json. Node 24 is checked against the candidate's engines. Installs are frozen. Ordinary package selections install the selected owners, any required suppliers and the selector YAML dependency. An explicit toolchain selection checks full install without running other packages' tests.

## Release verification

An operator with repository write access manually chooses the candidate branch in **Release verification** and enters the full SHA. The SHA must match the commit GitHub dispatched for that branch. Each runner verifies HEAD. The workflow becomes dispatchable after its definition is on the default branch. Successful verification does not publish an artifact as a release. The **Release readiness** job is the required aggregate.

| Group                                            | Platform          | Evidence                                                                                                                                                                                                          |
| ------------------------------------------------ | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All workspace packages                           | Linux             | Workspace lint and typecheck, per-package full Vitest reports, BDD and traceability. The unit inventory compares committed workspace manifests with the raw reports and rejects failed, skipped or missing tests. |
| Cross-package integration, production builds, UI | Linux             | Root boundary contract tests, production build, architecture boundary scripts, UI compliance.                                                                                                                     |
| Routing architecture                             | Linux             | Existing routing architecture gate on the exact candidate and its history.                                                                                                                                        |
| CI and review tooling                            | Linux and Windows | CI selector and coordinator fixtures, existing review tooling checks, real PowerShell checkout fixtures on Windows.                                                                                               |
| Draw                                             | Windows           | Managed Chromium, full Playwright visual/E2E, JSON results and available visual, trace and failure artifacts.                                                                                                     |
| Desktop                                          | Windows           | Full Electron Playwright through the production build entry point, including UI token cascade.                                                                                                                    |
| Standalone native Draw.io consumer               | Windows           | Existing transfer consumer tests executed with the candidate's vendor assets, Playwright and a loopback server.                                                                                                   |

The full inventory includes the coverage of pnpm check:all with its commands separated by platform. Routing architecture, CI/review tooling and the standalone native consumer are explicit additional groups. Each group reports success on the same SHA, run and attempt. Release input, checkout, setup or evidence failure blocks readiness.

KA tests use the fixture contract of the exact candidate. The original C3 baseline reads
approved data and metadata roots when the tests need them. Repository variables
FRADE_KA_LINUX_DATA_ROOT and FRADE_KA_LINUX_META_ROOT, or the corresponding FRADE_KA_WINDOWS_*
variables, can identify available fixture roots for that baseline. A candidate with the
first-party fixture generator runs the same mandatory groups using generated inputs.
Missing inputs on a baseline that needs them fail its mandatory tests and block readiness.
