"""Read and validate one or more Scopus CSV export files."""

from __future__ import annotations

import csv
import hashlib
import sys
from dataclasses import dataclass, field
from pathlib import Path

csv.field_size_limit(sys.maxsize)

# Columns the pipeline cannot work without. A file missing any of these blocks the build.
REQUIRED_COLUMNS = [
    "Authors",
    "Author(s) ID",
    "Title",
    "Year",
    "Source title",
    "Cited by",
    "Document Type",
    "EID",
]

# Columns used when present. Missing ones produce a warning and disable the metrics that need them.
OPTIONAL_COLUMNS = [
    "Author full names",
    "DOI",
    "Link",
    "Author Keywords",
    "Index Keywords",
    "Publisher",
    "Publication Stage",
    "Open Access",
    "Affiliations",
]


class ValidationError(Exception):
    """A critical problem with the input. The build stops and published data is untouched."""


@dataclass
class ExportFile:
    name: str
    sha256: str
    rows: list[dict[str, str]]
    columns: list[str]


@dataclass
class ExportBatch:
    files: list[ExportFile] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    @property
    def rows(self) -> list[dict[str, str]]:
        return [row for f in self.files for row in f.rows]

    @property
    def columns(self) -> set[str]:
        cols: set[str] = set()
        for f in self.files:
            cols.update(f.columns)
        return cols


def _decode(raw: bytes, name: str) -> str:
    for encoding in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            return raw.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise ValidationError(f"{name}: could not decode file")  # pragma: no cover


def read_export_file(path: Path) -> ExportFile:
    path = Path(path)
    if path.suffix.lower() != ".csv":
        raise ValidationError(f"{path.name}: expected a .csv file")
    raw = path.read_bytes()
    if not raw.strip():
        raise ValidationError(f"{path.name}: file is empty")
    text = _decode(raw, path.name)
    try:
        reader = csv.DictReader(text.splitlines(keepends=True))
        columns = [c.strip() for c in (reader.fieldnames or [])]
        rows = [{(k or "").strip(): (v or "") for k, v in row.items()} for row in reader]
    except csv.Error as exc:
        raise ValidationError(f"{path.name}: CSV parse error: {exc}") from exc
    missing = [c for c in REQUIRED_COLUMNS if c not in columns]
    if missing:
        raise ValidationError(f"{path.name}: missing required columns: {', '.join(missing)}")
    if not rows:
        raise ValidationError(f"{path.name}: no publication rows")
    return ExportFile(path.name, hashlib.sha256(raw).hexdigest(), rows, columns)


def read_export(paths: list[Path]) -> ExportBatch:
    """Read every file of one export batch. Raises ValidationError on any critical problem."""
    if not paths:
        raise ValidationError("no export files given")
    batch = ExportBatch()
    for p in paths:
        batch.files.append(read_export_file(Path(p)))
    present = batch.columns
    for col in OPTIONAL_COLUMNS:
        if col not in present:
            batch.warnings.append(f"Optional column '{col}' not in export; metrics that need it are skipped.")
    return batch
