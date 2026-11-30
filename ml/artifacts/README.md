# Model Artifacts

This directory stores versioned, immutable model artifacts exported by `training/export.py` and loaded by `src/registry.py`.

## Rules

- Do not commit raw patient data or unapproved experimental binaries.
- Every approved artifact must include a manifest with:
  - `model_version`
  - `feature_schema_version` (`missed_dose_features_v1`)
  - `checksum` (SHA-256)
  - `training_window`
  - `dependency_versions`
  - `evaluation_metrics`
  - `approval_status`
- Artifacts are never auto-promoted.
