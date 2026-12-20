# Original-owner Variant B verification

The original owner adopted the complete reviewed supplier `52aa4dbe8593be46ed777ed2b05c04d13e3b4c9c` in merge `553882870dda39bf2efe58576504abbfaed05e5e`. `pre-transfer-recovery.json` records 48 file-by-file matches between the original checkout export, the historical index and the outside recovery copy. `integrated-source-audit.json` records the resulting 48 deletions and identical adopted supplier inputs, apart from the intended owner-only controls and documentation. No active code or test path references the retired export.

The previous capacity POST-02 identified false structural credit for generator steps and unchecked requirement-like Examples tags. On the original checker, retention of the original 47 controls and one new positive case produced 48 passes. Fifteen new negative cases reproduced the omissions. The fix rejects generator callbacks before linking a scenario, validates Examples tags before family dispatch, and rejects requirement tags at Examples because execution binds requirements at Feature or Scenario. An ordinary Examples annotation still supports expansion and legacy dispatch.

| Verification | Actual result |
|---|---|
| Strict OpenSpec validation and independent PRE | PASS. The runner verified unchanged candidate and packet. |
| Focused control RED | 48 passed, 15 failed as expected, exit 1. See `control-red.tap`. |
| Focused control GREEN before and after transfer | 63 passed, zero failed or skipped. See `control-repair-green.tap` and `control-integrated-green.tap`. |
| Metamodel-domain quality unit and BDD | 33 passed, zero failed or pending after the export was removed. See `metamodel-quality-result.json`. |
| Typecheck and portable consumer | PASS for metamodel-domain. |
| Scoped lint and formatting | PASS. Initial format detection was caused by CRLF in the fresh checkout of three TypeScript files. The formatter restored LF, Git confirmed no blob changes, and the affected quality test command was repeated. |
| Structural traceability | PASS, including 19 expanded Universal cases across 11 requirements and six features. The existing CORE, legacy and native v2 linkage counts remain unchanged. |
| Supplier and baseline audit | 346 unchanged original seals, 12 scoped changes, 19 unchanged raw POST-02 artifacts, and identical production and historical measurement tree IDs. |

Commands executed include `node --test --test-reporter=tap tests/contract/universal-traceability.test.mjs`, `pnpm --filter @frade/metamodel-domain exec vitest run tests/universal/quality.test.ts tests/bdd/universal-quality.test.ts --reporter=json`, `pnpm --filter @frade/metamodel-domain typecheck`, targeted ESLint and Prettier, `node scripts/check-repo-traceability.mjs` and `openspec validate frade-repo-core-universal-model --strict`. The output bindings point to the exact tests and control sources.

This verification covers the original-owner adoption of Variant B and its two blocking traceability findings. KA and Desktop evidence is reused on unchanged inputs. Historic capacity measurements retain their original scope, dispositions and failure, including Large as NOT_ACCEPTED. Full capacity acceptance, later numbered stages, original-source parity and Universal Model archival are outside this adoption.
