# Second input-isolation POST

The shared runner returned FAIL and exit 1 on `b25ccb0cbc0b7e0af49819c79eb3fa9d9c0a63b3`, with unchanged candidate and packet. The packet confinement check passed. The requested assignment was `gpt-6.1-sol / high`. Backend and effort remain unattested. Report SHA-256 `5e6ebde75824fe06619656cf4895f6adb51034166e69009ccfd7a5a753629f02`.

The reviewer verified all 28 manifest entries, the hashes of seven tested files, the 33-pass Vitest result, fixture counts, retention of diagnostic behavior and the separation between D19 and future product gates. The two blockers were missing file-by-file recovery and deletion evidence, and missing baseline comparisons of production source, tests and historical evidence. The review did not identify a fixture defect.

`input-isolation-preservation-audit.json` contains the observed recovery hashes and sizes against the original index, the Git deletion audit and pre/post tree identities for product and historical evidence. `input-isolation-test-diff.patch` compares the original and tested scenario sources. This evidence-only repair keeps the tested source hashes and raw Vitest result unchanged.

The original raw events, exits and report reside in the Git common run directory `frade-workflow/runs/2026-12-20T18-32-56-358Z-8128f6ff-72d4-48d2-8bf5-1dead052b046`.
