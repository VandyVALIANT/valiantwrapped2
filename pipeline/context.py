"""Shared inputs every metric and feature module receives."""

from __future__ import annotations

import json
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

    @property
    def year(self) -> int:
        return int(self.config["year"])

    @property
    def top_n(self) -> int:
        return int(self.config.get("top_n", 5))

    def has_column(self, name: str) -> bool:
        return name in self.columns
