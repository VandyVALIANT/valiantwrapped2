"""Load the VALIANT member roster and tag publications with the members on them.

The roster is private: it is read from data/raw/ (gitignored) and never written to site/data/.
Expected columns (case-insensitive): record_id, first_name, last_name, scopus, orcid.
The scopus cell may hold several IDs separated by ';', ',' or '|'.
"""

from __future__ import annotations

import csv
import re
from dataclasses import dataclass, field
from pathlib import Path

from .normalize import Publication, clean, normalize_scopus_id


@dataclass
class Member:
    record_id: str
    first_name: str
    last_name: str
    scopus_ids: list[str] = field(default_factory=list)
    orcid: str = ""

    @property
    def display_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()


@dataclass
class Roster:
    members: list[Member]

    def __post_init__(self) -> None:
        self.by_scopus_id: dict[str, Member] = {}
        for m in self.members:
            for sid in m.scopus_ids:
                self.by_scopus_id[sid] = m
        self.by_record_id = {m.record_id: m for m in self.members}

    @property
    def with_scopus_id(self) -> int:
        return sum(1 for m in self.members if m.scopus_ids)


def load_roster(path: Path) -> Roster:
    text = Path(path).read_text(encoding="utf-8-sig")
    reader = csv.DictReader(text.splitlines(keepends=True))
    members: list[Member] = []
    for i, row in enumerate(reader, start=1):
        row = {(k or "").strip().lower(): v for k, v in row.items()}
        ids = [normalize_scopus_id(x) for x in re.split(r"[;,|]", clean(row.get("scopus", "")))]
        members.append(
            Member(
                record_id=clean(row.get("record_id")) or str(i),
                first_name=clean(row.get("first_name")),
                last_name=clean(row.get("last_name")),
                scopus_ids=[x for x in ids if len(x) >= 6],
                orcid=clean(row.get("orcid")),
            )
        )
    return Roster(members)


def tag_members(pubs: list[Publication], roster: Roster) -> None:
    """Set pub.member_ids to the distinct roster members among each paper's authors."""
    for pub in pubs:
        seen: list[str] = []
        for sid in pub.author_ids:
            m = roster.by_scopus_id.get(sid)
            if m and m.record_id not in seen:
                seen.append(m.record_id)
        pub.member_ids = seen
