"""Top 5 most cited articles.

The five 2026 articles with the highest Scopus "Cited by" count, each shown with a Google
search button for its title (as in the original VALIANT Wrapped).

Denominator: unique 2026 items whose Scopus "Document Type" is "Article" (Nick's choice,
12-11). Reviews, conference papers, books, chapters, editorials, notes and letters are
left out; see ARTICLE_TYPES in pipeline/doctypes.py. Already deduplicated, so a paper
listed twice is counted once and its citations are never summed.
Missing data: a blank "Cited by" cell counts as 0 citations. Papers with 0 citations are
not listed, so fewer than five appear when fewer than five papers have been cited.
Papers without a title are skipped because they can't be searched.
Ties: sorted by citations (high to low), then title (A to Z) so the order is stable;
papers with equal counts share a rank, and a note says when a tie crosses the cut-off.
"""

from __future__ import annotations

from ..context import BuildContext
from ..doctypes import is_article
from ..normalize import Publication

NAME = "top_cited"
TITLE = "Top 5 most cited articles"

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
    articles = [p for p in ctx.publications if is_article(p.document_type)]
    eligible = [p for p in articles if p.title and p.cited_by > 0]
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
        "denominator": len(articles),
        "left_out_other_types": len(ctx.publications) - len(articles),
        "cited_publications": len(eligible),
        "tied_beyond_cutoff": tied_beyond,
        "note": (
            "Scopus citation counts at export time, over unique articles "
            "(Scopus document type Article; reviews, conference papers and other types left out). "
            "Blank counts are treated as 0 and uncited papers are not listed. "
            "Equal counts share a rank and are ordered by title."
        ),
    }
