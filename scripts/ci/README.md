# Development CI scope selector

The selector uses committed Git objects and prints a JSON plan. Run it from the repository root with Node 24, Git, and the repository's existing YAML dependency installed as declared by packages/adapter-yaml. It invokes Git without a shell. It does not fetch objects, execute selected tests, modify the checkout, or start a release workflow.

```text
node scripts/ci/select.mjs plan <push|pull_request> <candidate-sha> <event-json>
node scripts/ci/select.mjs inventory <base-sha> <candidate-sha>
node scripts/ci/select.mjs documents <base-sha> <candidate-sha>
node scripts/ci/select.mjs verify-results <plan-json> <outcomes-json>
node --test tests/ci/select.test.mjs
```

For push, the event supplies ref, before and after. On a new branch, created and commits must identify a complete, single-parent chain ending at after. If the event is truncated or no unique first parent can be established, the selector stops with an error. For PR, the candidate must be pull_request.merge_commit_sha and its parents must equal the payload's base and head. Callers must make missing objects available and retry with the same input SHAs. Tags and deleted refs return an explicit ignored result.

Plan checks contain an ID, owner, platform, allowlisted argv array, required builds, contracts and reasons. A driver must run checks against the candidate checkout and pass argv as arguments. Build entries name workspace artifacts that must be prepared before the check. The Desktop Playwright driver needs a built Electron application. Setup checks use the committed pnpm and Node pins and a frozen install on the designated platform. Each executed check reports one { id, candidate, status } result. The verifier requires success for every expected ID on the same candidate and rejects missing, stale, duplicate, skipped, cancelled and failed results.

## Maintaining the map

- Workspace owners are read from pnpm-workspace.yaml and package manifests on both revisions. Scope entries use those directory names. A trailing slash denotes a directory. Prefer a specific rule for a subarea and list the exact focused unit, boundary or browser checks that cover it.
- Map exported contracts to concrete checks of direct workspace consumers. Add consumer entries alongside new public contracts and workspace edges. Request a dependency build only when the consumer check needs the artifact. Use changed test files directly when they still exist.
- Map shared controls by the checks they affect. Mark a root dependency with rootDependency when its lockfile closure influences shared tooling. Files with executable consumers under docs belong in the explicit shared map.
- The lockfile inventory compares each importer's reachable snapshots, resolution records and workspace links. Provider dev dependencies are confined to the provider. The setup document produces separate toolchain checks. An unsupported graph or unmapped owner/path stops selection with a diagnostic.
- Add a fixture whenever a mapping or selector rule grows a new behavior. Run the selector fixture entry point and inventory the applicable exact Git inputs. Do not select all product suites as a fallback.

C1 provides selection and result verification. Workflow triggering and job dispatch belong to C3. The windows-checkout signal records a changed long path for the future Windows checkout work. It does not run checkout diagnostics.
