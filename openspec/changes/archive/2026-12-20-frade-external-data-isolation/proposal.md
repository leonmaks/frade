# Proposal

## Why

The local Frade profiles included external architecture repositories and the development tests default to real KA data and schemas. The Universal Model worktree also tracks an external reference export. Frade needs to run and verify its supported behavior with first-party inputs.

## What Changes

- Detach the inventoried KA roots and their metadata sets, Projects catalog and project workspace root from the local application profiles. Retain recovery copies outside the active profiles.
- Provide first-party synthetic repository and metamodel fixtures for self-contained adapter and Desktop checks. Replace machine-specific test defaults and examples.
- Move the untracked export out of the main checkout. In the Universal Model owner, replace the tracked export and mandatory acceptance inputs through a reviewed amendment that preserves the behavior under test and the provenance of the original evidence.
- Keep explicit connection and import available using the existing adapter and metamodel contracts. Preserve source repositories, remote refs, and published architecture records.

## Capabilities

### New Capabilities

- `independent-repository-verification` covers the source independence of normal repository and metamodel verification and the contract for replacing mandatory external acceptance data.

### Modified Capabilities

No product API changes are required. The in-flight Universal Model acceptance input amendment belongs to its owning branch and must be approved and validated there.

## Impact

`scripts/ka-fixtures.mjs`, adapter-sberea-yaml tests, affected Desktop consumer tests, current setup documentation, and the separately owned Universal Model acceptance specs and metamodel-domain tests. Local profile changes are limited to the identified connections. Routing algorithms, application UI, and public adapter contracts are outside the implementation scope.
