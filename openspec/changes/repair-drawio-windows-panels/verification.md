# Draw.io Windows panel verification

The local candidate is on `codex/drawio-windows-panels`. The original Windows baseline is `8afd9bcc8ce614f97e0ab3525927e4e5d49acacb`. The full matrix ran at `fb01c9f1d0bc08f47d3ac1c5e1b1df09d843527e` and the lower-state supplement used the identical Desktop source and binary. [Baseline Windows CI](https://github.com/leonmaks/frade/actions/runs/50847106802/job/156934114759)

## OpenSpec scorecard

| Dimension | Evidence |
|---|---|
| Completeness | The local implementation, runtime verification, POST and checkpoint tasks are complete. Existing capability requirements apply. The schema deliberately skips new spec deltas. |
| Correctness | All 30 scenarios passed on the exact built candidate. Six lower scenarios passed again with the added state checks. Byte-for-byte equivalence establishes the remaining 24 against the same source and binary. |
| Coherence | Presentation changes live in the Desktop Draw.io bridge and its raster reference. Exact predecessor recovery lives with the historical origin consumer. The routing engine, vendor resources and publication controls stay outside the implementation diff. |

## Existing requirement coverage

| Contract | Verification |
|---|---|
| Source-derived controls and explicit appearance ownership | Both P01-UPPER-017 families verify actual raster bytes, resource leases, canonical control colors, exact colors/channels, negative controls and contrast. P01-UPPER-018 verifies original actions, capability and ownership. The reference explicitly accepts an upstream transparent target only at exact zero alpha with a separately verified opaque backing. |
| Interaction, focus and accessible presentation | P01-LOWER-matrix verifies actual active page options glyph paint and contrast, original popup/actions, focus, bounds and targets. P01-UPPER-031 verifies actual complete rounded contours, exact channel sets and negative masks, 28 px fine and 44 px coarse targets, neighboring controls, keyboard and modal behavior. The reference uses pinned Draw.io Light palette and geometry outside forced colors and system colors in forced colors. |
| Theme and density isolation | The selected Windows matrix covers all five families in Light, Dark and High Contrast × compact and comfortable. The extended raster and focus cases retain their viewport, text zoom, forced colors and motion checks. |
| Document and action preservation | Existing E2E semantic/file/undo comparisons and exact ownership checks remain active. The diff changes mask paint, the independent reference, and its historical provenance consumer. |
| Verified source closure | The origin consumer verifies actual on-disk bytes before reversing two pinned source deltas. It restores exact baseline hashes and then performs the existing raw historical replay. Negatives exercise drift, wrong physical bytes, a tampered record and invalid byte forms. |

## Executed controls

- Baseline Windows 11 Pro on Intel Core i9‑9880H and the exact built Desktop source reproduced five failures in 65.8 seconds. The same build path recorded two passing repaired focus representatives in 76.2 seconds. [Source-bound reproduction and focus results](evidence/baseline-and-focus.json)
- `pnpm --filter @frade/desktop build` passed on the candidate. It checked the 2,851 pinned Draw.io assets, ran Desktop typecheck and built main, preload, renderer and utility. [Build output](evidence/windows-desktop-build.txt)
- From `apps/desktop`, `node node_modules/@playwright/test/cli.js test ui-contract-theme.spec.ts --grep 'P01-(LOWER-matrix|UPPER-017|UPPER-018|UPPER-031)' --reporter=list,json` passed 30/30 on Windows 11 Pro with the standard single worker. Run time was 45 minutes 40 seconds. No skips or retries were recorded. The result identifies all five families in the six mode/density pairs and records the raw product source, test source and built main SHA-256. [Matrix evidence](evidence/matrix-01.json) · [Raw Playwright report](evidence/matrix-01-playwright.json.gz) · [Raw output](evidence/matrix-01-stdout.log.gz)
- POST-01 identified an evidence gap for the pressed lower control. The original matrix and baseline test bytes remain available. The added default, hover and pressed checks reuse the same actual glyph raster measurements. A trial mistakenly expected a menu after the held pointer gesture. The final test measures the pointer paint separately and retains the original keyboard-focus and popup assertions. `node node_modules/@playwright/test/cli.js test ui-contract-theme.spec.ts --grep P01-LOWER-matrix --reporter=list,json` passed 6/6 in 3 minutes 40 seconds on the same build. The six cases captured qualifying pixels in all four states across five viewport and media configurations. SHA-256 verification matched the built main and bridge bytes, and exact comparison of the source before and after the lower test block retained the preceding 24 results. This avoided a redundant 45-minute rerun. [Supplement and equivalence evidence](evidence/lower-02.json) · [Raw lower report](evidence/lower-02-playwright.json.gz) · [Original test bytes](evidence/matrix-01-test.ts.gz)
- `pnpm --filter @frade/desktop exec vitest run tests/unit/drawio-theme.test.ts tests/unit/drawio-theme-idempotence.test.ts tests/unit/drawio-focus.test.ts tests/unit/drawio-appearance.test.ts` passed 103/103.
- `pnpm --filter @frade/ui-workspace exec vitest run tests/ui-contract/drawing-pages-origin.test.ts tests/ui-contract/presentation-staging-origin.test.ts` passed 42/42, including seven new tests. The initial local checkout had four LF-pinned files materialized with CRLF. Their unmodified Git blobs were restored in this worktree before rerunning the origin and generated-source checks. The history and generated files have no content changes in the candidate. After the lower supplement, the updated test-source pin passed 42/42 again. [Final origin output](evidence/origin-checks-final.txt)
- `pnpm --filter @frade/ui-workspace typecheck`, ESLint for the four changed TypeScript files, `node scripts/check-workbench-boundaries.mjs`, and `node scripts/ui/drawio-editor-style.mjs --check` passed.
- `node --test tests/ui-contract/light-diagram-editor.test.mjs tests/ui-contract/drawing-pages-vendor-checkout.test.mjs` passed 14/14, including tests proving the guards reject deliberate corruption.
- `openspec validate repair-drawio-windows-panels --strict` passed after the supplement. No correctness or scope blocker was found in the local OpenSpec verification. [Strict validation](evidence/strict-verify-final.txt)

## Release and visual state

This report covers the isolated Desktop change and its provenance consumer. Human visual acceptance, publication-profile reattestation and publication are outside the current checkpoint. POST-01 recorded the missing state evidence. The revised tests and source bindings passed POST-02 on `166316615` with unchanged candidate and packet. [Architecture verdict](evidence/post-02-result.md) · [Review provenance](evidence/post-02-provenance.json)
