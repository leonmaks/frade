PRE-01 is partially resolved; one blocking provenance issue remains.

[design.md:28](openspec/changes/repair-drawio-windows-panels/design.md#L28) proposes passing reconstructed baseline bytes into the unchanged origin chain. However, `readStagingRefusalOrigin` first requires `safeRead(root, file).equals(live)` in [drawing-pages-origin.ts:274](packages/ui-workspace/tests/ui-contract/drawing-pages-origin.ts#L274). With the final E2E successor on disk, reconstructed predecessor bytes fail that check.

Revise the plan to preserve physical-checkout equality **before** applying the E2E inverse, then replay the exactly verified predecessor through the historical hash/hunk checks. Keep the two-path scope, pinned adoption record, successor hashes, unique reverse hunks and fixed predecessor hashes. Add a negative proving that approved successor bytes supplied as an argument cannot conceal different bytes on disk, alongside the planned old/final LF/CRLF positives.

The remaining revisions resolve the earlier concerns:

- The quoted user approval semantically supports PRE/POST `gpt-6.1-sol / high`.
- Source-bound baseline RED precedes production and oracle edits; final rebuilt verification selects all five families × six mode/density pairs, totaling 30 cases.
- Independent complete raster/channel checks, actual contrast, negative controls, composition guards, leases, actions, accessibility and semantic preservation remain required.
- Scoped consumer checks are appropriate. Preserve publication profile selection and exact input-byte checks unchanged; historical publication reattestation, unrelated Desktop failures and publication remain outside this task.

All 41 packet hashes and both canonical baseline source hashes matched. No runtime tests were executed during this review.

GATE_STATUS: FAIL