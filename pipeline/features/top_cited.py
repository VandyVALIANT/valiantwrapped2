"""Top 5 most cited papers.

The five 2026 papers with the highest Scopus "Cited by" count, each shown with a Google
search button for its title (as in the original VALIANT Wrapped).

Denominator: unique 2026 research papers (ctx.research: articles, reviews, short surveys,
conference papers, books and chapters; see pipeline/doctypes.py). Editorials, notes and
letters are left out. Already deduplicated, so a paper listed twice is counted once and its
citations are never summed.
Missing data: a blank "Cited by" cell counts as 0 citations. Papers with 0 citations are
not listed, so fewer than five appear when fewer than five papers have been cited.
Papers without a title are skipped because they can't be searched.
Ties: sorted by citations (high to low), then title (A to Z) so the order is stable;
papers with equal counts share a rank, and a note says when a tie crosses the cut-off.
"""

from __future__ import annotations

from ..context import BuildContext
from ..normalize import Publication

NAME = "top_cited"
TITLE = "Top 5 most cited papers"

MAX_AUTHORS_SHOWN = 3


def _authors_display(pub: Publication) -> str:
    names = pub.authors
    if not names:
        return ""
    if len(names) <= MAX_AUTHORS_SHOWN:
        return "; ".join(names)
    return "; ".join(names[:MAX_AUTHORS_SHOWN]) + " et al."


def build(ctx: BuildContext) -> dict:
    n = ctx.top_n
    research = ctx.research
    eligible = [p for p in research if p.title and p.cited_by > 0]
    eligible.sort(key=lambda p: (-p.cited_by, p.title.lower(), p.eid))
    top = eligible[:n]

    papers = []
    for i, p in enumerate(top):
        # Competition ranking: equal citation counts share a rank (1, 2, 2, 4).
        rank = papers[-1]["rank"] if papers and papers[-1]["cited_by"] == p.cited_by else i + 1
        papers.append({
            "rank": rank,
            "title": p.title,
            "cited_by": p.cited_by,
            "source_title": p.source_title,
            "document_type": p.document_type,
            "year": p.year,
            "authors": _authors_display(p),
            "author_count": p.author_count,
            "member_count": len(p.member_ids) if ctx.roster is not None else None,
            "doi": p.doi,
        })

    tied_beyond = 0
    if top and len(eligible) > n:
        cutoff = top[-1].cited_by
        tied_beyond = sum(1 for p in eligible[n:] if p.cited_by == cutoff)

    return {
        "status": "ready",
        "title": TITLE,
        "papers": papers,
        "denominator": len(research),
        "left_out_short_form": len(ctx.publications) - len(research),
        "cited_publications": len(eligible),
        "tied_beyond_cutoff": tied_beyond,
        "note": (
            "Scopus citation counts at export time, over unique research papers "
            "(editorials, notes and letters left out). "
            "Blank counts are treated as 0 and uncited papers are not listed. "
            "Equal counts share a rank and are ordered by title."
        ),
    }
