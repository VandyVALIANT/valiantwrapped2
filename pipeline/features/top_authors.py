"""Top authors, with Dynamic duos and Terrific trios as subsections.

- Top authors: VALIANT members ranked by the research papers they authored this year.
- Dynamic duos: pairs of members ranked by research papers written together.
- Terrific trios: groups of three members ranked by research papers all three wrote together.

Rules shared by all three lists:
- Only roster members count: an author is a member when one of their Scopus author IDs is in
  the roster. Non-members never appear and never form part of a group.
- Research papers only (ctx.research: articles, reviews, short surveys, conference papers,
  books and chapters). Editorials, notes and letters are left out (Nick's call, 2026-12-11;
  see pipeline/doctypes.py).
- Each deduplicated paper counts once per member or group. A paper with k members adds one
  paper to each of its k authors, k*(k-1)/2 pairs and k*(k-1)*(k-2)/6 trios.
- Ties on paper count are broken by combined citations (the sum of Scopus "Cited by" over the
  distinct papers counted), then alphabetically by name so output is stable.
- Denominators: research papers with at least one, two or three roster members. Authors
  without a Scopus ID in the roster can't be matched and are left out.
- No roster -> the whole section is unavailable. A list with no entries (say, no paper has
  three members) is returned empty with its denominator of 0 and the site says so.
- Individual ranking: Nick asked for it on 2026-12-11; it is the only individual ranking.
"""

from __future__ import annotations

from itertools import combinations

from ..context import BuildContext

NAME = "top_authors"
TITLE = "Top authors"


def _rank(ctx: BuildContext, size: int) -> dict:
    roster = ctx.roster
    papers: dict[tuple[str, ...], int] = {}
    citations: dict[tuple[str, ...], int] = {}
    denominator = 0
    for pub in ctx.research:
        members = sorted(set(pub.member_ids))
        if len(members) < size:
            continue
        denominator += 1
        for group in combinations(members, size):
            papers[group] = papers.get(group, 0) + 1
            citations[group] = citations.get(group, 0) + max(pub.cited_by, 0)

    def names(group: tuple[str, ...]) -> list[str]:
        return sorted(roster.by_record_id[rid].display_name for rid in group)

    ranked = sorted(papers, key=lambda g: (-papers[g], -citations[g], names(g)))
    top = ranked[: ctx.top_n]
    tied_out = 0
    if top:
        cutoff = papers[top[-1]], citations[top[-1]]
        tied_out = sum(1 for g in ranked[ctx.top_n:] if (papers[g], citations[g]) == cutoff)
    return {
        "entries": [
            {"rank": i, "members": names(g), "papers": papers[g], "citations": citations[g]}
            for i, g in enumerate(top, start=1)
        ],
        "distinct": len(papers),
        "publications": denominator,
        "tied_beyond_cutoff": tied_out,
    }


def build(ctx: BuildContext) -> dict:
    if ctx.roster is None:
        return {
            "status": "unavailable",
            "title": TITLE,
            "reason": "No member roster was supplied, so authors can't be matched to VALIANT members.",
        }

    authors, duos, trios = _rank(ctx, 1), _rank(ctx, 2), _rank(ctx, 3)
    if not authors["entries"]:
        return {
            "status": "unavailable",
            "title": TITLE,
            "reason": "No research paper this year has a VALIANT member as an author.",
        }

    return {
        "status": "ready",
        "title": TITLE,
        "authors": {
            "title": "Top authors",
            **authors,
            "note": "VALIANT roster members, matched by Scopus author ID, ranked by research papers "
                    "they authored this year, then by those papers' combined citations. "
                    "Research papers only: editorials, notes and letters are left out.",
        },
        "duos": {
            "title": "Dynamic duos",
            **duos,
            "note": "Pairs of VALIANT members ranked by research papers written together this year, "
                    "then by those papers' combined citations. Each paper counts once per pair.",
        },
        "trios": {
            "title": "Terrific trios",
            **trios,
            "note": "Groups of three VALIANT members ranked by research papers all three wrote "
                    "together this year, then by those papers' combined citations. Each paper "
                    "counts once per trio.",
        },
    }
