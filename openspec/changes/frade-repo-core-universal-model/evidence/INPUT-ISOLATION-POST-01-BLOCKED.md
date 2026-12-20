# First input-isolation POST attempt

The shared runner returned BLOCKED and exit 2 on `2dc103b867aa2d98d7a747b1ab7e60400a20d5e8` for `gpt-6.1-sol / high`. Preparation rejected an existing report path because the request used Windows separators. The transport did not dispatch an independent reviewer.

The raw preparation record and outer receipt remain in the Git common run directory `frade-workflow/runs/2026-12-20T18-29-54-385Z-4e1448a4-da31-4df4-87ae-c1f9f13b3fd9`. Preserve the blocked result. Retrying with normalized, tracked repository-relative paths changes only review evidence and request construction. The executed package tests and underlying source inputs remain the same.
