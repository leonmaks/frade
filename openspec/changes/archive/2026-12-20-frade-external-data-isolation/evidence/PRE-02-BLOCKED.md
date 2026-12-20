# Second independent PRE

The shared review runner prepared the revised packet from candidate `4d55091d87031c4d3d33c6f8efe5e61906b07467`. The offline confinement probe and packet preparation succeeded. After a reconnect, the transport rejected model `gpt-6.2-sol` with HTTP 400 `model_not_found` and subreason `model_not_in_accessible_catalog`. Its event stream ended with `turn.failed`. The outer runner exited 2 with status BLOCKED and reported the absent result file. There was no reviewer verdict or model attestation.

The original raw files are in the Git common release run store at `frade-workflow/runs/2026-12-20T17-39-13-564Z-82ed4bb9-8824-4db6-872a-52c7ab2e674c`. Keep that directory intact. The approved plan SHA-256 for the second run was `2c50537a6410ae86ed9742132a4c65d7ec3e0411c7ca7a909990d93aab32a1cb`.

The existing Desktop build separately passed a smoke test with copies of the cleaned local profiles. The settings restored an empty repository workspace. Explicit Open KA with the first-party flows fixture loaded nine objects and persisted the synthetic data and metadata paths. That smoke test made no source changes and does not stand in for package regression checks or independent review.
