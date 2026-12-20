# Variant B CI proof repair

## Why

CI for both published Variant B commits failed. Windows Git checkout cannot materialize long paths already present in the published evidence. A changed Desktop fixture test is outside the frozen historical origin chain. The clean runtime evidence predates two added and eleven changed inputs, so its closure cannot attest the current tree.

## What changes

- Configure Windows Git to support the existing long paths before the full checkout.
- Bind the exact Variant B theme-test source to its immediate reviewed predecessor before replaying the immutable historical origin assertions.
- Produce and pin a fresh clean runtime profile using the existing eight-role producer and verifier, while preserving the previous profile bytes and the working profile.
- Verify unchanged CI checks on both authorized remote branches.

## Impact

The Windows workflow, historical UI origin consumer and exact runtime publication control are affected. Product code, original UI behavior, test assertions, test budgets, package and lockfile configuration, the prior archives and the original local branches remain fixed. Current Variant B fixture inputs and user detachment stay in effect.
