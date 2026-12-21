# Draw.io panel regressions on Windows

## Why

Windows Desktop CI on `8afd9bcc8` reported 30 failures in the embedded Draw.io upper and lower panel tests. The panel bridge and parts of the raster reference disagree with the bundled Draw.io Light presentation contract.

## What Changes

- Restore canonical glyph paint for leased upper controls and readable glyph paint for the active page options control.
- Bind the independent raster references to pinned editor presentation and accessibility roles.
- Verify all 30 cases across the three external theme modes and two densities.

## Capabilities

The existing `diagram-editor-presentation` requirements remain authoritative. This is a conformance repair with no new or changed requirements.

## Impact

Desktop Draw.io panel projection and its E2E reference in the separate local `codex/drawio-windows-panels` branch. Authorization covers the 30 panel failures. The CI workflow, runner, Variant B, main, Universal Model branch, benchmark, and failures outside these test families are outside scope. Publication requires a separate instruction.
