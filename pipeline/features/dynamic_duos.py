"""Dynamic duos.

Top pairs of VALIANT members who coauthored the most papers in the year.

- Only roster members count: an author is a member when one of their Scopus author IDs is in
  the roster. Pairs with a non-member are never counted.
- Research papers only (ctx.research: articles, reviews, short surveys, conference papers,
  books and chapters). Editorials, notes and letters are left out (Nick's call, 2026-12-11;
  see pipeline/doctypes.py).
- Each paper counts once per pair, after deduplication. A paper with k members adds one paper
  to each of its k*(k-1)/2 pairs.
- Ties on paper count are broken by the pair's combined citations (the sum of Scopus "Cited by"
  over the distinct papers the pair shares), then alphabetically by name so output is stable.
- Denominator: papers with two or more roster members. Papers whose authors have no Scopus IDs
  can't be matched and are left out.
- No roster -> unavailable. Fewer than one pair -> unavailable with a reason.
"""

from __future__ import annotations

from itertools import combinations

from ..context import BuildContext

NAME = "dynamic_duos"
TITLE = "Dynamic duos"


def build(ctx: BuildContext) -> dict:
    roster = ctx.roster
    if roster is None:
        return {
            "status": "unavailable",
            "title": TITLE,
            "reason": "No member roster was supplied, so coauthors can't be matched to VALIANT members.",
        }

    papers: dict[tuple[str, str], int] = {}
    citations: dict[tuple[str, str], int] = {}
    multi_member_papers = 0
    for pub in ctx.research:
        members = sorted(set(pub.member_ids))
        if len(members) < 2:
            continue
        multi_member_papers += 1
        for pair in combinations(members, 2):
            papers[pair] = papers.get(pair, 0) + 1
            citations[pair] = citations.get(pair, 0) + max(pub.cited_by, 0)

    if not papers:
        return {
            "status": "unavailable",
            "title": TITLE,
            "reason": "No research paper this year has two or more VALIANT members as authors.",
        }

    def names(pair: tuple[str, str]) -> list[str]:
        return sorted(roster.by_record_id[rid].display_name for rid in pair)

    ranked = sorted(papers, key=lambda p: (-papers[p], -citations[p], names(p)))
    top = ranked[: ctx.top_n]
    cutoff = papers[top[-1]], citations[top[-1]]
    tied_out = sum(1 for p in ranked[ctx.top_n:] if (papers[p], citations[p]) == cutoff)

    return {
        "status": "ready",
        "title": TITLE,
        "duos": [
            {"rank": i, "members": names(p), "papers": papers[p], "citations": citations[p]}
            for i, p in enumerate(top, start=1)
        ],
        "distinct_pairs": len(papers),
        "multi_member_publications": multi_member_papers,
        "tied_beyond_cutoff": tied_out,
        "note": (
            "Pairs of VALIANT roster members, matched by Scopus author ID, ranked by papers "
            "written together this year, then by those papers' combined citations. Each paper "
            "counts once per pair. Research papers only: editorials, notes and letters are left out."
        ),
    }
