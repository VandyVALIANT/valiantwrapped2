"""Remove duplicate publications: by Scopus EID first, then by normalized DOI."""

from __future__ import annotations

from dataclasses import dataclass, field

from .normalize import Publication


@dataclass
class DedupeReport:
    input_rows: int = 0
    duplicate_eids: int = 0
    duplicate_dois: int = 0
    missing_eid: int = 0
    warnings: list[str] = field(default_factory=list)


def dedupe(pubs: list[Publication]) -> tuple[list[Publication], DedupeReport]:
    """Keep the first record of each publication. Citation counts are never summed.

    Records with the same EID are the same paper (exported twice, e.g. across files);
    a conflicting citation count is reported and the higher value kept, since Scopus
    counts only grow and the lower one is the staler copy.
    Records with different EIDs but the same DOI are reported and the later one dropped.
    """
    report = DedupeReport(input_rows=len(pubs))
    by_eid: dict[str, Publication] = {}
    order: list[Publication] = []
    for pub in pubs:
        if not pub.eid:
            report.missing_eid += 1
            report.warnings.append(f"Row without EID skipped: {pub.title[:80]!r}")
            continue
        kept = by_eid.get(pub.eid)
        if kept is None:
            by_eid[pub.eid] = pub
            order.append(pub)
            continue
        report.duplicate_eids += 1
        if kept.cited_by != pub.cited_by:
            report.warnings.append(
                f"{pub.eid}: duplicate rows disagree on citations ({kept.cited_by} vs {pub.cited_by}); kept the higher."
            )
            kept.cited_by = max(kept.cited_by, pub.cited_by)

    by_doi: dict[str, Publication] = {}
    unique: list[Publication] = []
    for pub in order:
        if pub.doi and pub.doi in by_doi:
            report.duplicate_dois += 1
            report.warnings.append(
                f"{pub.eid} has the same DOI ({pub.doi}) as {by_doi[pub.doi].eid}; counted once."
            )
            continue
        if pub.doi:
            by_doi[pub.doi] = pub
        unique.append(pub)
    return unique, report
