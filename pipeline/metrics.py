"""Center-wide headline metrics (summary.json)."""

from __future__ import annotations

from collections import Counter
from statistics import mean, median

from .context import BuildContext


def _share(part: int, whole: int) -> float:
    return round(part / whole, 4) if whole else 0.0


def summary(ctx: BuildContext) -> dict:
    pubs = ctx.publications
    n = len(pubs)
    cites = [p.cited_by for p in pubs]
    author_counts = [p.author_count for p in pubs if p.author_count]

    doc_types = Counter(p.document_type or "Unknown" for p in pubs)
    conference = sum(1 for p in pubs if p.is_conference)

    out: dict = {
        "year": ctx.year,
        "center_name": ctx.config.get("center_name", "VALIANT"),
        "publications": n,
        "citations": {
            "total": sum(cites),
            "mean": round(mean(cites), 2) if cites else 0,
            "median": median(cites) if cites else 0,
            "cited_publications": sum(1 for c in cites if c > 0),
            "note": "Scopus citation counts as of the export date, summed over unique publications.",
        },
        "document_types": [{"type": t, "count": c} for t, c in doc_types.most_common()],
        "venue_mix": {
            "journal_and_other": n - conference,
            "conference": conference,
            "conference_share": _share(conference, n),
        },
        "authors_per_paper": {
            "mean": round(mean(author_counts), 2) if author_counts else 0,
            "median": median(author_counts) if author_counts else 0,
            "max": max(author_counts) if author_counts else 0,
        },
        "distinct_venues": len({p.source_title.lower() for p in pubs if p.source_title}),
    }

    if ctx.has_column("Open Access"):
        oa = sum(1 for p in pubs if p.is_open_access)
        kinds = Counter(k for p in pubs for k in p.open_access if k.lower() != "all open access")
        out["open_access"] = {
            "count": oa,
            "share": _share(oa, n),
            "by_kind": [{"kind": k, "count": c} for k, c in kinds.most_common()],
            "note": "A paper can be in more than one open access kind.",
        }

    if ctx.roster is not None:
        active = {m for p in pubs for m in p.member_ids}
        multi = sum(1 for p in pubs if len(p.member_ids) >= 2)
        unmatched = sum(1 for p in pubs if not p.member_ids)
        out["members"] = {
            "roster_size": len(ctx.roster.members),
            "with_scopus_id": ctx.roster.with_scopus_id,
            "active": len(active),
            "multi_member_publications": multi,
            "multi_member_share": _share(multi, n),
            "publications_without_matched_member": unmatched,
        }
        if unmatched:
            ctx.warnings.append(
                f"{unmatched} publications have no author matching a roster Scopus ID."
            )

    return out
