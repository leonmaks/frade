# Variant B CI proof verification

The implementation candidate is `b6e401220978bad74ba1e7176136fc8486125d5f`. The freshly executed source set has SHA-256 `11b809d61bffb7de8b0984ea4266b4cd8817baf031fe29b74c3ffe2e96cd46c6`. The selected clean profile manifest has SHA-256 `19de234c4aef84803f60d0c78398335cff0ac4fdabb32934f5038357e05d1860`. The generated pin is the existing separately reviewed bootstrap file. Its two predecessor profile pins remain byte-identical.

## Completeness and correctness

| Requirement | Actual verification |
| --- | --- |
| Complete Windows checkout | Real Git reproduced failure at a 381-character path with the setting disabled and restored the exact blob when enabled. The workflow retains every command and job, with only Windows Git runtime configuration added. The hosted check remains a publication result. |
| Exact historical origin | The scoped inputs and inverse preserve both the previous selector and fixture stages. All 47 focused origin checks and all 11 frozen historical LDE callbacks passed. Existing mixed-line, partial, authority and tamper negatives passed. |
| Fresh exact profile | `node scripts/ui/drawing-pages-publication-run.mjs batch clean variant-b-ci` and `pin clean variant-b-ci` passed. Build and all seven test roles passed across 680 exact inputs. The 919 tests include all 50 presentation cases. Separate local `pnpm ui:compliance` exited 0 with 78 tests and the normal control and checkout commands. |
| Backend readiness | The previously failed native Desktop case passed in isolation and in the full profile. The two-status probe demonstrates the exact assertion still fails for a wrong backend value. All 22 changed readiness sites match the approved source hashes, keeping the original test count and text. |

The full scope and exit codes are in [fresh profile](fresh-clean-profile.json). Recomputed p95 on the 100 measured requests was 103.59999999403954 ms against the original 150 ms. Strict OpenSpec validation, scoped ESLint and both affected Desktop and ui-workspace typechecks exited 0. No product, dependency, pre-existing archive or profile files changed. Staged-selector, partial-profile and earlier review failures are retained.

## Coherence and remaining checks

The proposal, design, cases and test implementation align. The complete historical role and report verifier remains in place and the new evidence is selected by the same source-byte closure requirements. No product user-interface behavior or routing changed. The actual 50-case presentation plan was run, including the supplied theme, density and keyboard coverage. Verification is complete for the local implementation. POST and the two exact hosted results remain explicit upcoming workflow gates.
