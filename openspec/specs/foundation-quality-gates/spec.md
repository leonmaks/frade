# foundation-quality-gates Specification

## Purpose

Establishes executable evidence that the monorepo foundation and migrated Draw editor remain buildable, type-safe, behaviorally compatible, and visually stable.

## Requirements

### Requirement: Layered automated verification

The foundation SHALL provide independently invocable unit, BDD, browser interaction, visual regression, typecheck, lint, and production-build checks. The complete verification gate MUST include every required non-interactive layer.

#### Scenario: Run a focused Draw unit check

- **WHEN** a developer invokes the Draw unit-test command
- **THEN** document, graph, connection, routing, attachment, segment-editing, persistence, and lifecycle tests execute without requiring a browser server

#### Scenario: Run the complete gate

- **WHEN** a developer invokes the documented complete verification command
- **THEN** all required static, unit, behavior, browser, and build checks execute or are explicitly reported as environment-gated

### Requirement: Executable BDD traceability

Every foundation Gherkin scenario SHALL map to executable automated evidence or to an explicitly documented manual or future-phase verification boundary. Automated mappings MUST fail when a referenced feature, scenario identifier, or implementation assertion is missing.

#### Scenario: Detect an unmapped critical scenario

- **WHEN** a critical foundation or retained Draw scenario has no executable mapping and no approved boundary record
- **THEN** the BDD traceability check fails

### Requirement: Production-equivalent browser evidence

Browser verification SHALL exercise the production Draw graph and routing configuration in Chromium. Geometry validity MUST be asserted from logical routes in addition to screenshots, and deterministic baseline comparisons SHALL cover retained visual regressions.

#### Scenario: Verify live segment drag

- **WHEN** a browser test captures an edge while a segment drag remains active
- **THEN** the actual rendered edge is visible with semantic styling, its logical route is valid, and the corresponding visual assertion is evaluated

### Requirement: Actionable failure artifacts

Browser and visual failures SHALL retain sufficient artifacts to diagnose the graph state, route validity, rendered path, interaction trace, and visual difference when the test runner supports those artifacts.

#### Scenario: Retain evidence for a visual failure

- **WHEN** a deterministic browser visual assertion fails in CI
- **THEN** the job exposes the relevant trace, screenshot or image diff, and test diagnostics as retained artifacts

### Requirement: Clean-environment CI

Continuous integration SHALL check out the exact candidate and install from its committed lockfile in a clean supported environment. CI MUST reject lockfile drift and report checkout, runtime, installation, and native prerequisite failures explicitly. Branch pushes and pull requests SHALL run checks scoped to affected packages and contracts. Complete workspace verification SHALL run only for an explicitly selected release candidate.

#### Scenario: Verify a proposed change in CI

- **WHEN** a branch push or pull request presents an identifiable candidate and comparison base
- **THEN** CI records those revisions, performs a frozen installation where needed, and runs the selected package, regression, consumer, and boundary checks
- **AND** the development result fails if any selected check fails, is cancelled, or leaves required evidence missing

#### Scenario: Verify a change without package test impact

- **WHEN** comparison proves that the change affects only documentation, specifications, or evidence with no package test impact
- **THEN** CI runs applicable document or specification checks and records why no package tests are required

### Requirement: Auditable development CI scope

Development CI SHALL record changed paths, their package or contract owners, and explicit test targets with reasons. Scope MUST be derived from the event revisions, both sides of renames, and applicable workspace, dependency, and consumer contracts. Supplier packages MAY be built when their artifacts are required. Development CI MUST NOT invoke unfiltered workspace tests or full application regressions.

#### Scenario: Verify a public contract or dependency change

- **WHEN** a change alters a public contract or the resolved dependency graph of one or more packages
- **THEN** CI selects the affected package checks and the relevant consumer or boundary scenarios, and records the evidence for each selection

#### Scenario: Reject an unresolved scope

- **WHEN** a comparison revision, path owner, or applicable test selection cannot be established
- **THEN** the development result fails with the unresolved inputs and does not report an empty or successful selection

### Requirement: Explicit full release verification

Full release CI SHALL require an explicit release invocation identifying an immutable candidate commit. It MUST cover all packages and applications, including cross-package integration, end-to-end, visual, build, and architecture checks. Failed, skipped, or missing mandatory release evidence MUST block release readiness.

#### Scenario: Verify the selected release candidate

- **WHEN** an authorized release operator requests verification of an immutable candidate commit
- **THEN** CI checks out and verifies that commit, runs the complete release inventory, and reports the result of every mandatory check against that commit

#### Scenario: Process a normal push or pull request

- **WHEN** GitHub processes a normal push or pull request
- **THEN** it starts no full release verification

### Requirement: Diagnosable Windows checkout

Windows CI SHALL verify the complete candidate tree with its historical evidence and distinguish checkout failures from subsequent installation and test failures. Checkout diagnostics SHALL remain available when checkout fails before dependency installation.

#### Scenario: Verify a candidate containing long evidence paths

- **WHEN** a Windows job checks out a candidate containing historical evidence under long paths
- **THEN** the expected tracked tree is available and the job records the candidate, effective checkout configuration, and checkout result

#### Scenario: Report a checkout failure

- **WHEN** checkout fails on Windows
- **THEN** CI retains the checkout stage and actionable path diagnostics and treats the package checks as unexecuted
