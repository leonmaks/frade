# Variant B CI proof repair

## Purpose

Recover normal CI on the published Variant B code while preserving immutable historical results and current evidence requirements.

## ADDED Requirements

### Requirement: Windows uses the complete checkout

The hosted Windows workflow SHALL configure Git long-path support before the ordinary complete checkout and retain the existing CI commands and assertions.

#### Scenario: An existing tracked artifact has a long path

- **WHEN** Windows Git checks out an evidence path beyond its default path limit
- **THEN** the complete file is available at its original path and all existing CI steps execute

### Requirement: Historical origin follows one exact successor

The theme test's reviewed fixture-source change SHALL be accepted only by a closed exact successor-to-predecessor mapping before the existing historical-origin checks.

#### Scenario: Current and historical source origins are intact

- **WHEN** the current theme test matches the reviewed successor in an admitted checkout form
- **THEN** the exact preceding source is recovered and the original historical assertions validate the same pinned inputs

#### Scenario: A source, inverse or predecessor changes

- **WHEN** bytes outside the exact adoption, the mapping or the historical authority drift
- **THEN** source verification fails

### Requirement: Fresh CI evidence matches the adopted tree

The current clean runtime verifier SHALL require a unique pinned profile with exact path closure and admitted file bytes. A new profile SHALL retain all existing command, tool, source, output, report and case invariants separately from immutable earlier profiles.

#### Scenario: Variant B is checked on both destinations

- **WHEN** the same scoped repair reaches main and the Universal Model attestation branch
- **THEN** all three unchanged CI jobs report success for those exact commits and the matching fresh source-bound runtime results are available


### Requirement: Backend readiness targets the status bar

Desktop consumer tests SHALL assert the unchanged exact backend-ready status within the application's status bar when another live status is visible.

#### Scenario: Window restoration shows two accessible status nodes

- **WHEN** a transient theme notice and the backend status are present together
- **THEN** the test requires the unique backend status to display `Backend: ready` and retains every subsequent interaction and assertion
