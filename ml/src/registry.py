"""Immutable model artifact registry with checksum, schema, approval, and rollback."""

from __future__ import annotations

from dataclasses import dataclass
import hashlib
import json
from pathlib import Path
from typing import Any

import joblib

from src.calibration import CalibratedPredictor, RiskBandConfig
from src.config import ARTIFACTS_DIR, FEATURE_SCHEMA_VERSION

ARTIFACT_MODEL_FILENAME = "model.joblib"
ARTIFACT_MANIFEST_FILENAME = "manifest.json"
REGISTRY_INDEX_FILENAME = "registry_index.json"


class ModelRegistryError(RuntimeError):
    """Base error for model registry loading and verification failures."""


class ModelUnavailableError(ModelRegistryError):
    """Raised when no approved model artifact is configured or present."""


class ArtifactIntegrityError(ModelRegistryError):
    """Raised when checksum, schema, or artifact structure verification fails."""


def compute_sha256(file_path: Path) -> str:
    """Compute hex SHA-256 checksum of a file."""
    hasher = hashlib.sha256()
    with file_path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


@dataclass(frozen=True)
class LoadedModelArtifact:
    """Verified, approved model bundle loaded by ModelRegistry."""

    model_version: str
    feature_schema_version: str
    predictor: CalibratedPredictor
    risk_config: RiskBandConfig
    manifest: dict[str, Any]
    artifact_dir: Path


class ModelRegistry:
    """Manages approved, checksum-verified model artifacts and rollbacks."""

    def __init__(self, artifacts_dir: Path | str = ARTIFACTS_DIR) -> None:
        self.artifacts_dir = Path(artifacts_dir)
        self.index_path = self.artifacts_dir / REGISTRY_INDEX_FILENAME

    def _read_index(self) -> dict[str, Any]:
        if not self.index_path.exists():
            return {"active_version": None, "approved_versions": []}
        return json.loads(self.index_path.read_text(encoding="utf-8"))

    def _write_index(self, payload: dict[str, Any]) -> None:
        self.artifacts_dir.mkdir(parents=True, exist_ok=True)
        self.index_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    def _manifest_path(self, version: str) -> Path:
        return self.artifacts_dir / version / ARTIFACT_MANIFEST_FILENAME

    def _read_manifest(self, version: str) -> dict[str, Any]:
        m_path = self._manifest_path(version)
        if not m_path.exists():
            raise ModelUnavailableError(f"Manifest not found for version '{version}' at {m_path}.")
        return json.loads(m_path.read_text(encoding="utf-8"))

    def _verify_artifact_dir(self, version: str, *, require_approved: bool = True) -> tuple[dict[str, Any], Path]:
        manifest = self._read_manifest(version)
        if manifest.get("model_version") != version:
            raise ArtifactIntegrityError(
                f"Manifest model_version '{manifest.get('model_version')}' does not match '{version}'."
            )
        if manifest.get("feature_schema_version") != FEATURE_SCHEMA_VERSION:
            raise ArtifactIntegrityError(
                f"Incompatible feature schema '{manifest.get('feature_schema_version')}'; "
                f"expected '{FEATURE_SCHEMA_VERSION}'."
            )
        if require_approved and manifest.get("approval_status") != "APPROVED":
            raise ModelUnavailableError(
                f"Model version '{version}' is not approved "
                f"(status={manifest.get('approval_status')})."
            )

        model_filename = manifest.get("artifact_file", ARTIFACT_MODEL_FILENAME)
        model_path = (self.artifacts_dir / version / model_filename).resolve()
        expected_dir = (self.artifacts_dir / version).resolve()
        if expected_dir not in model_path.parents:
            raise ArtifactIntegrityError("Invalid artifact_file path escaping version directory.")
        if not model_path.exists():
            raise ModelUnavailableError(f"Artifact binary missing at {model_path}.")

        expected_checksum = manifest.get("checksum_sha256")
        actual_checksum = compute_sha256(model_path)
        if not expected_checksum or actual_checksum != expected_checksum:
            raise ArtifactIntegrityError(
                f"Checksum mismatch for '{version}': expected {expected_checksum}, got {actual_checksum}."
            )
        return manifest, model_path

    def approve_version(self, version: str, *, set_active: bool = True) -> dict[str, Any]:
        """Explicitly mark an exported artifact as APPROVED after review."""
        manifest, _ = self._verify_artifact_dir(version, require_approved=False)
        manifest["approval_status"] = "APPROVED"
        self._manifest_path(version).write_text(json.dumps(manifest, indent=2), encoding="utf-8")

        index = self._read_index()
        approved = list(index.get("approved_versions", []))
        if version not in approved:
            approved.append(version)
        index["approved_versions"] = approved
        if set_active:
            index["active_version"] = version
        self._write_index(index)
        return manifest

    def rollback(self, target_version: str) -> LoadedModelArtifact:
        """Roll back the active version to a previously approved artifact."""
        index = self._read_index()
        approved = index.get("approved_versions", [])
        if target_version not in approved:
            raise ModelUnavailableError(
                f"Cannot roll back to '{target_version}': not in approved_versions {approved}."
            )
        loaded = self.load_version(target_version)
        index["active_version"] = target_version
        self._write_index(index)
        return loaded

    def load_version(self, version: str) -> LoadedModelArtifact:
        """Load and verify a specific APPROVED model version."""
        manifest, model_path = self._verify_artifact_dir(version, require_approved=True)
        bundle = joblib.load(model_path)
        if not isinstance(bundle, dict) or "predictor" not in bundle or "risk_config" not in bundle:
            raise ArtifactIntegrityError(f"Malformed artifact bundle in '{model_path}'.")

        predictor = bundle["predictor"]
        risk_config = bundle["risk_config"]
        if not isinstance(predictor, CalibratedPredictor) or not isinstance(risk_config, RiskBandConfig):
            raise ArtifactIntegrityError("Artifact bundle contains unexpected object types.")
        if bundle.get("feature_schema_version") != FEATURE_SCHEMA_VERSION:
            raise ArtifactIntegrityError("Bundle internal feature_schema_version mismatch.")
        if bundle.get("model_version") != version:
            raise ArtifactIntegrityError("Bundle internal model_version mismatch.")

        return LoadedModelArtifact(
            model_version=version,
            feature_schema_version=FEATURE_SCHEMA_VERSION,
            predictor=predictor,
            risk_config=risk_config,
            manifest=manifest,
            artifact_dir=self.artifacts_dir / version,
        )

    def load_current(self) -> LoadedModelArtifact:
        """Load the currently active approved model artifact."""
        index = self._read_index()
        active_version = index.get("active_version")
        if not active_version:
            raise ModelUnavailableError("No active approved model version configured in registry.")
        return self.load_version(str(active_version))

    def describe(self) -> dict[str, Any]:
        """Return safe metadata summary for /internal/v1/metadata/models."""
        index = self._read_index()
        active = index.get("active_version")
        active_manifest: dict[str, Any] | None = None
        if active:
            try:
                active_manifest = self._read_manifest(str(active))
            except ModelRegistryError:
                active_manifest = None

        return {
            "active_version": active,
            "approved_versions": list(index.get("approved_versions", [])),
            "feature_schema_version": FEATURE_SCHEMA_VERSION,
            "baseline_fallback_available": True,
            "active_manifest": active_manifest,
        }
