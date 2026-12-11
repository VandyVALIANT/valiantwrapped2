"""Shared inputs every metric and feature module receives."""

from __future__ import annotations

import json
from datetime import date
from dataclasses import dataclass, field
from pathlib import Path

from .normalize import Publication
from .roster import Roster

DEFAULT_CONFIG = {
    "year": 2026,
    "center_name": "VALIANT",
    # Document types left out of every count (case-insensitive).
    "exclude_document_types": ["Erratum", "Retracted"],
    "top_n": 5,
}


def load_config(path: Path | None) -> dict:
    config = dict(DEFAULT_CONFIG)
    if path and Path(path).exists():
        config.update(json.loads(Path(path).read_text(encoding="utf-8")))
    return config


@dataclass
class BuildContext:
    config: dict
    publications: list[Publication]
    roster: Roster | None
    columns: set[str]
    warnings: list[str] = field(default_factory=list)
    # Date the Scopus export was made (YYYY-MM-DD), if known. Sets the span for weekly rates.
    export_date: str | None = None

    @property
    def year(self) -> int:
        return int(self.config["year"])

    @property
    def top_n(self) -> int:
        return int(self.config.get("top_n", 5))

    def has_column(self, name: str) -> bool:
        return name in self.columns

    @property
    def research(self) -> list[Publication]:
        """Research papers only: no editorials, notes or letters (see pipeline/doctypes.py)."""
        return [p for p in self.publications if p.is_research]

    @property
    def weeks_covered(self) -> float:
        """Weeks of the year the export covers: Jan 1 through the export date, at most 52.

        Without an export date, or when the export was made after the year ended, the whole
        year (52 weeks) is used.
        """
        if self.export_date:
            try:
                end = date.fromisoformat(self.export_date)
            except ValueError:
                end = None
            if end and end.year == self.year:
                days = (end - date(self.year, 1, 1)).days + 1
                return round(min(52.0, days / 7), 2)
        return 52.0
