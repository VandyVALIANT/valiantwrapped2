"""Center-wide headline metrics (summary.json).

Document types: see pipeline/doctypes.py. Totals, the type chart, the weekly pace, citations
and member counts use every 2026 item ("all output"). Team size, open access and the venue
mix use research papers only, so a two-line editorial doesn't count as a "paper" there.
"""

from __future__ import annotations

import re
from collections import Counter
from statistics import mean, median

from .context import BuildContext
from .doctypes import RESEARCH_LABEL, SHORT_FORM_LABEL, is_article


def _share(part: int, whole: int) -> float:
    return round(part / whole, 4) if whole else 0.0


def counting_rules(ctx: BuildContext) -> list[dict]:
    """One line per site section saying which document types it counts (methodology slide)."""
    n_all = len(ctx.publications)
    research = ctx.research
    n_res = len(research)
    journal = sum(1 for p in research if not p.is_conference and p.document_type.lower() not in {"book", "book chapter"})
    conf = sum(1 for p in research if p.is_conference)
    return [
        {"section": "Totals, papers by type, weekly pace, citations so far",
         "counts": "every item", "n": n_all},
        {"section": "Most cited articles", "counts": "articles only (Scopus document type Article)",
         "n": sum(1 for p in ctx.publications if is_article(p.document_type))},
        {"section": "Subject areas, open access, team size, top authors, duos and trios",
         "counts": f"research papers, meaning {RESEARCH_LABEL}", "n": n_res},
        {"section": "Top journals", "counts": "journal articles, reviews and short surveys", "n": journal},
        {"section": "Top conference venues", "counts": "conference papers", "n": conf},
        {"section": "Members who published",
         "counts": f"every item, {SHORT_FORM_LABEL} included", "n": n_all},
        {"section": "Fictional music persona",
         "counts": "every item for tempo, research papers for the other traits", "n": None},
    ]


def _author_name(ctx: BuildContext, pub) -> str:
    """Single author's name: the roster's display name for a VALIANT member, else Scopus's full name."""
    if ctx.roster is not None and pub.member_ids:
        return ctx.roster.by_record_id[pub.member_ids[0]].display_name
    if pub.author_full_names:
        full = pub.author_full_names[0].split(" (")[0]  # drop "(Scopus ID)"
        last, _, first = full.partition(", ")
        return f"{first} {last}".strip()
    return pub.authors[0] if pub.authors else ""


_MONTH_YEAR = re.compile(r"\b(January|February|March|April|May|June|July|August|September|October|"
                         r"November|December)\s+(\d{4})\b")


def conference_month(text: str) -> str:
    """'17 February 2026 through 19 February 2026' -> 'February 2026' (start month); '' if none."""
    m = _MONTH_YEAR.search(text or "")
    return f"{m.group(1)} {m.group(2)}" if m else ""


def _paper_brief(pub) -> dict:
    """Public metadata for a fun-fact card. Scopus exports have no publication date, only the
    year, so a date is only given for conference papers (the conference's start month)."""
    out = {"title": pub.title, "doi": pub.doi, "source_title": pub.source_title,
           "cited_by": pub.cited_by, "year": pub.year}
    if pub.is_conference and pub.conference_name:
        out["conference"] = {"name": pub.conference_name, "location": pub.conference_location,
                             "month": conference_month(pub.conference_date)}
    return out


def summary(ctx: BuildContext) -> dict:
    pubs = ctx.publications
    research = ctx.research
    n = len(pubs)
    n_res = len(research)
    cites = [p.cited_by for p in pubs]
    author_counts = [p.author_count for p in research if p.author_count]
    biggest = max((p for p in research if p.author_count), key=lambda p: (p.author_count, p.title), default=None)
    solo = sorted((p for p in research if p.author_count == 1), key=lambda p: p.title.lower())

    doc_types = Counter(p.document_type or "Unknown" for p in pubs)
    conference = sum(1 for p in research if p.is_conference)
    weeks = ctx.weeks_covered

    out: dict = {
        "year": ctx.year,
        "center_name": ctx.config.get("center_name", "VALIANT"),
        "publications": n,
        "research_publications": n_res,
        "short_form_publications": n - n_res,
        "pace": {
            "per_week": round(n / weeks, 2) if weeks else 0,
            "weeks": weeks,
            "through": ctx.export_date,
            "note": "Every item divided by the weeks from January 1 to the export date (52 once the year is over).",
        },
        "citations": {
            "total": sum(cites),
            "mean": round(mean(cites), 2) if cites else 0,
            "median": median(cites) if cites else 0,
            "cited_publications": sum(1 for c in cites if c > 0),
            "note": "Scopus citation counts as of the export date, summed over unique items of every type.",
        },
        "document_types": [{"type": t, "count": c} for t, c in doc_types.most_common()],
        "venue_mix": {
            "research": n_res,
            "conference": conference,
            "conference_share": _share(conference, n_res),
        },
        "authors_per_paper": {
            "papers": len(author_counts),
            "mean": round(mean(author_counts), 2) if author_counts else 0,
            "median": median(author_counts) if author_counts else 0,
            "max": max(author_counts) if author_counts else 0,
            "solo": len(solo),
            # Titles only (public metadata), for the fun facts' "Google it" buttons.
            "biggest_paper": (
                {**_paper_brief(biggest),
                 "members": len(biggest.member_ids) if ctx.roster is not None else None}
                if biggest else None),
            "solo_papers": [{**_paper_brief(p), "author": _author_name(ctx, p)} for p in solo[:3] if p.title],
            "note": "Research papers that list their authors.",
        },
        "distinct_venues": len({p.source_title.lower() for p in research if p.source_title}),
        "counting_rules": counting_rules(ctx),
    }

    if ctx.has_column("Open Access"):
        oa = sum(1 for p in research if p.is_open_access)
        kinds = Counter(k for p in research for k in p.open_access if k.lower() != "all open access")
        out["open_access"] = {
            "count": oa,
            "of": n_res,
            "share": _share(oa, n_res),
            "by_kind": [{"kind": k, "count": c} for k, c in kinds.most_common()],
            "note": "Research papers with an open access label in Scopus; a blank label counts as not open. "
                    "A paper can be in more than one open access kind.",
        }

    if ctx.roster is not None:
        active = {m for p in pubs for m in p.member_ids}
        # Same rule as Top authors: research papers only.
        multi = sum(1 for p in research if len(p.member_ids) >= 2)
        unmatched = sum(1 for p in pubs if not p.member_ids)
        out["members"] = {
            "roster_size": len(ctx.roster.members),
            "with_scopus_id": ctx.roster.with_scopus_id,
            "active": len(active),
            "multi_member_publications": multi,
            "multi_member_share": _share(multi, n_res),
            "publications_without_matched_member": unmatched,
        }
        if unmatched:
            ctx.warnings.append(
                f"{unmatched} publications have no author matching a roster Scopus ID."
            )

    return out
