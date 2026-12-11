"""Run the whole pipeline and publish site/data/ atomically."""

from __future__ import annotations

import hashlib
import json
import shutil
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from . import __version__
from .context import BuildContext, load_config
from .dedupe import dedupe
from .facts import build_facts
from .features import FEATURES
from .ingest import ValidationError, read_export
from .metrics import summary as build_summary
from .normalize import parse_row
from .roster import load_roster, tag_members
from .validate import validate_data_dir


def _dump(path: Path, obj: object) -> str:
    text = json.dumps(obj, indent=2, ensure_ascii=False) + "\n"
    path.write_text(text, encoding="utf-8")
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def build(
    export_paths: list[Path],
    out_dir: Path,
    roster_path: Path | None = None,
    config_path: Path | None = None,
    export_date: str | None = None,
    now: datetime | None = None,
) -> dict:
    """Build every output into a staging folder, validate it, then swap it into out_dir.

    Any exception leaves out_dir exactly as it was. Returns the manifest.
    """
    config = load_config(config_path)
    batch = read_export(export_paths)
    warnings = list(batch.warnings)

    parsed = [parse_row(r) for r in batch.rows]
    unique, report = dedupe(parsed)
    warnings += report.warnings

    year = int(config["year"])
    excluded = {t.lower() for t in config.get("exclude_document_types", [])}
    other_year = [p for p in unique if p.year != year]
    if other_year:
        warnings.append(f"{len(other_year)} publications not from {year} were left out.")
    excluded_type = [p for p in unique if p.year == year and p.document_type.lower() in excluded]
    if excluded_type:
        warnings.append(f"{len(excluded_type)} publications of excluded document types were left out.")
    pubs = [p for p in unique if p.year == year and p.document_type.lower() not in excluded]
    if not pubs:
        raise ValidationError(f"no {year} publications left after filtering")

    roster = load_roster(roster_path) if roster_path else None
    if roster:
        tag_members(pubs, roster)
    else:
        warnings.append("No roster given; member-based metrics are skipped.")

    ctx = BuildContext(config=config, publications=pubs, roster=roster, columns=batch.columns, warnings=warnings,
                       export_date=export_date)
    outputs: dict[str, object] = {"summary": build_summary(ctx)}
    outputs["facts"] = {"facts": build_facts(outputs["summary"])}
    for feature in FEATURES:
        outputs[feature.NAME] = feature.build(ctx)

    now = now or datetime.now(timezone.utc)
    input_hash = hashlib.sha256("".join(f.sha256 for f in batch.files).encode()).hexdigest()
    out_dir = Path(out_dir)
    out_dir.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".data-staging-", dir=out_dir.parent))
    try:
        files = {f"{name}.json": _dump(staging / f"{name}.json", obj) for name, obj in outputs.items()}
        manifest = {
            "schema_version": 1,
            "pipeline_version": __version__,
            "dataset_version": f"{now:%Y%m%d%H%M%S}-{input_hash[:8]}",
            "generated_at": now.isoformat(timespec="seconds"),
            "year": year,
            "source": {
                "kind": "scopus_csv_export",
                "export_date": export_date,
                "files": [{"name": f.name, "sha256": f.sha256, "rows": len(f.rows)} for f in batch.files],
            },
            "counts": {
                "rows_read": report.input_rows,
                "duplicate_eids": report.duplicate_eids,
                "duplicate_dois": report.duplicate_dois,
                "publications": len(pubs),
            },
            "features": {f.NAME: outputs[f.NAME].get("status") for f in FEATURES},
            "warnings": ctx.warnings,
            "files": files,
        }
        _dump(staging / "manifest.json", manifest)
        validate_data_dir(staging)

        backup = out_dir.with_name(out_dir.name + ".previous")
        if backup.exists():
            shutil.rmtree(backup)
        if out_dir.exists():
            out_dir.rename(backup)
        staging.rename(out_dir)
        if backup.exists():
            shutil.rmtree(backup)
        return manifest
    finally:
        if staging.exists():
            shutil.rmtree(staging)
