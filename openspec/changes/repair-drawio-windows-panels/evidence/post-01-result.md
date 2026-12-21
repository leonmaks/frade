Blocking verification gap: [design.md:16](openspec/changes/repair-drawio-windows-panels/design.md:16) requires real-pixel validation of lower page options in default, hover, pressed and focus states. The selected [LOWER-matrix checks](apps/desktop/tests/e2e/ui-contract-theme.spec.ts:2975) exercise focus and hover-focus, but never capture the lower control while pressed. The 30/30 result therefore does not complete the approved coverage.

The remaining audit supports the repair:

- All 56 packet hashes match. Current source/test bytes match the tested implementation’s bindings; decompressed report/stdout hashes match, with 30 passes and no skips or retries.
- Both exact successor inverses restore the fixed baseline hashes. The E2E historical replay also reconstructs the original raw bytes and Git blob identity.
- Disk equality precedes inversion on both paths. Record pins, unique reverse hunks, LF/CRLF restrictions, predecessor guards and protected historical-source checks remain fail closed.
- The diff preserves contrast thresholds, complete contour/channel checks, negative controls, resource leases, focus/visibility checks and semantic preservation.

Add the missing lower-state raster evidence within the existing scoped family and refresh affected bindings before renewed POST. Historical publication closure and human visual approval remain outside this verdict. No new runtime tests were executed during review.

GATE_STATUS: FAIL