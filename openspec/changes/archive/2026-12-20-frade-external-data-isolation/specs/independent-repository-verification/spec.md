# Independent repository verification

## Purpose

Frade's repository and metamodel verification is portable and preserves import compatibility using first-party inputs.

## ADDED Requirements

### Requirement: Default verification is self-contained

Required adapter, Desktop consumer and metamodel tests SHALL use deterministic first-party data available from the source checkout or generated from its fixtures. They MUST NOT require files, user settings or services belonging to previously connected repositories or their metamodels.

#### Scenario: An isolated development checkout

- **WHEN** a checkout has its normal build dependencies and none of the previously connected repository directories, metadata directories, catalogs or test environment overrides
- **THEN** the affected verification suites can exercise repository and metamodel behavior with their own fixtures

### Requirement: Empty profiles preserve explicit attachment

Desktop SHALL allow a workspace with no roots or project catalog registrations. Detachment MUST preserve source repositories and the ability to attach a supported repository and select its metadata explicitly.

#### Scenario: Workspace detachment persists

- **WHEN** the inventoried roots, metadata sets and project registrations are detached and Desktop restores its profile
- **THEN** those connections are absent and no removed source is opened as part of restore

#### Scenario: A user explicitly attaches a supported fixture

- **WHEN** a user opens a supported repository and selects its metadata from an empty workspace
- **THEN** the current importer validates the selection and exposes the repository via the existing adapter

### Requirement: Replacement preserves coverage and evidence

The source tree SHALL exclude the supplied external data snapshots from active acceptance inputs. Their replacement MUST maintain the behavior and meaningful assertions of the affected regression and conformance cases. Original measured parity, earlier findings and historical hashes MUST remain distinguishable from results produced with first-party inputs.

#### Scenario: Universal Model sources are generated for verification

- **WHEN** the acceptance scenarios run on the replacement corpora
- **THEN** they verify multiplicity, diagnostics, overlay state, concurrent profile isolation, configurable onboarding and service semantics with explicit expectations
- **AND** passing those tests does not confer original external-source parity
