"""Check a site/data/ folder is complete and consistent before it is published or deployed."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

from .ingest import ValidationError

REQUIRED_SUMMARY_KEYS = {"year", "publications", "citations", "document_types", "authors_per_paper"}
FEATURE_STATUSES = {"ready", "coming_soon", "unavailable"}


def validate_data_dir(path: Path) -> dict:
    path = Path(path)
    manifest_path = path / "manifest.json"
    if not manifest_path.exists():
        raise ValidationError(f"{manifest_path} missing")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    for name, digest in manifest.get("files", {}).items():
        f = path / name
        if not f.exists():
            raise ValidationError(f"{name} listed in manifest but missing")
        if hashlib.sha256(f.read_bytes()).hexdigest() != digest:
            raise ValidationError(f"{name} does not match its manifest hash")
    summary = json.loads((path / "summary.json").read_text(encoding="utf-8"))
    missing = REQUIRED_SUMMARY_KEYS - summary.keys()
    if missing:
        raise ValidationError(f"summary.json missing keys: {sorted(missing)}")
    if summary["publications"] <= 0:
        raise ValidationError("summary.json reports no publications")
    for feature, status in manifest.get("features", {}).items():
        if status not in FEATURE_STATUSES:
            raise ValidationError(f"{feature}: unknown status {status!r}")
        if f"{feature}.json" not in manifest["files"]:
            raise ValidationError(f"{feature}.json not in manifest")
    return manifest
