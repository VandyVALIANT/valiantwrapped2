"""Turn raw Scopus CSV rows into clean Publication records."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

DOI_PREFIX = re.compile(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", re.IGNORECASE)
WS = re.compile(r"\s+")

from .doctypes import CONFERENCE_PAPER_TYPES, is_research


def clean(value: object) -> str:
    """Collapse whitespace; treat None as empty."""
    if value is None:
        return ""
    return WS.sub(" ", str(value)).strip()


def split_list(value: object, sep: str = ";") -> list[str]:
    """Split a Scopus multi-value cell ("a; b; c") into a list, dropping blanks."""
    return [part for part in (clean(p) for p in clean(value).split(sep)) if part]


def to_int(value: object, default: int = 0) -> int:
    text = clean(value).replace(",", "")
    try:
        return int(float(text))
    except ValueError:
        return default


def normalize_doi(value: object) -> str:
    """Lower-case DOI with any URL or ``doi:`` prefix removed."""
    text = DOI_PREFIX.sub("", clean(value))
    return text.lower().rstrip(".")


def normalize_scopus_id(value: object) -> str:
    """Digits only, leading zeros stripped. Empty if the value is not an ID."""
    digits = re.sub(r"\D", "", clean(value))
    return digits.lstrip("0")


@dataclass
class Publication:
    eid: str
    title: str
    year: int
    source_title: str
    document_type: str
    cited_by: int
    doi: str = ""
    link: str = ""
    publisher: str = ""
    publication_stage: str = ""
    open_access: list[str] = field(default_factory=list)
    authors: list[str] = field(default_factory=list)
    author_full_names: list[str] = field(default_factory=list)
    author_ids: list[str] = field(default_factory=list)
    author_keywords: list[str] = field(default_factory=list)
    index_keywords: list[str] = field(default_factory=list)
    affiliations: list[str] = field(default_factory=list)
    conference_name: str = ""
    conference_date: str = ""  # Scopus text, e.g. "17 February 2026 through 19 February 2026"
    conference_location: str = ""
    # Filled in by roster matching: roster record ids of VALIANT members on this paper.
    member_ids: list[str] = field(default_factory=list)

    @property
    def is_open_access(self) -> bool:
        return bool(self.open_access)

    @property
    def is_conference(self) -> bool:
        return self.document_type.lower() in CONFERENCE_PAPER_TYPES

    @property
    def is_research(self) -> bool:
        """Research paper (see pipeline/doctypes.py), not an editorial, note or letter."""
        return is_research(self.document_type)

    @property
    def author_count(self) -> int:
        return len(self.author_ids) or len(self.authors)


def parse_row(row: dict[str, str]) -> Publication:
    """Build a Publication from one Scopus CSV row (column names as Scopus exports them)."""
    get = lambda name: row.get(name, "")  # noqa: E731
    return Publication(
        eid=clean(get("EID")),
        title=clean(get("Title")),
        year=to_int(get("Year")),
        source_title=clean(get("Source title")),
        document_type=clean(get("Document Type")),
        cited_by=to_int(get("Cited by")),
        doi=normalize_doi(get("DOI")),
        link=clean(get("Link")),
        publisher=clean(get("Publisher")),
        publication_stage=clean(get("Publication Stage")),
        open_access=split_list(get("Open Access")),
        authors=split_list(get("Authors")),
        author_full_names=split_list(get("Author full names")),
        author_ids=[i for i in (normalize_scopus_id(x) for x in split_list(get("Author(s) ID"))) if i],
        author_keywords=split_list(get("Author Keywords")),
        index_keywords=split_list(get("Index Keywords")),
        affiliations=split_list(get("Affiliations")),
        conference_name=clean(get("Conference name")),
        conference_date=clean(get("Conference date")),
        conference_location=clean(get("Conference location")),
    )
