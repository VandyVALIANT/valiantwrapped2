"""Top authors: Top publishers and Top cited authors, then Dynamic duos and Terrific trios.

- Top publishers: VALIANT members ranked by the research papers they authored this year.
- Most cited per paper (key ``cited``): VALIANT members ranked by citations per publication, the
  citations their research papers have so far (Scopus "Cited by" at the export date) divided by
  the number of those papers. Only members with at least MIN_PAPERS_PER_CITATION research papers
  are ranked, so one well-cited paper alone can't top the list. Ties go to more papers, then
  name. Members with 0 citations are not listed. Nick asked for this on 2026-12-29; it was
  total citations before.
- Dynamic duos: pairs of members ranked by research papers written together.
- Terrific trios: groups of three members ranked by research papers all three wrote together.
- Teamwork: how often more than one member was on a paper. Denominator: research papers with
  at least one roster member. Reports papers with 2+ members and their share, papers by member
  count (1, 2, 3, 4, 5+), the most members on one paper (that paper's title, venue, type),
  the median members on a multi-member paper and the number of distinct member pairs.
  No headcount of all members: the roster only holds members who shared a Scopus ID.
- Network: who worked with whom. Nodes are members who share at least one research paper with
  another member (size = their research papers); edges join two members, weighted by the
  research papers they share. Members who published only without other members are counted
  in `solo_members` but not drawn. The site draws it as the "Teamwork makes the dream work"
  ring; `duos` marks the top pairs in gold.

Rules shared by all three lists:
- Only roster members count: an author is a member when one of their Scopus author IDs is in
  the roster. Non-members never appear and never form part of a group.
- Research papers only (ctx.research: articles, reviews, short surveys, conference papers,
  books and chapters). Editorials, notes and letters are left out (Nick's call, 2026-12-11;
  see pipeline/doctypes.py).
- Each deduplicated paper counts once per member or group. A paper with k members adds one
  paper to each of its k authors, k*(k-1)/2 pairs and k*(k-1)*(k-2)/6 trios.
- Except for Most cited per paper, ties on paper count are broken by combined citations (the sum of Scopus "Cited by" over the
  distinct papers counted), then alphabetically by name so output is stable.
- Denominators: research papers with at least one, two or three roster members. Authors
  without a Scopus ID in the roster can't be matched and are left out.
- No roster -> the whole section is unavailable. A list with no entries (say, no paper has
  three members) is returned empty with its denominator of 0 and the site says so.
- Individual ranking: Nick asked for it on 2026-12-11; it is the only individual ranking.
"""

from __future__ import annotations

from fractions import Fraction
from itertools import combinations

from ..context import BuildContext

NAME = "top_authors"
TITLE = "Top authors"
MIN_PAPERS_PER_CITATION = 5


def _rank(ctx: BuildContext, size: int, by_citations: bool = False) -> dict:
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

    if by_citations:
        eligible = [g for g in papers if papers[g] >= MIN_PAPERS_PER_CITATION]
        # Fractions, not rounded numbers, so equal ratios compare as equal.
        ratio = lambda g: Fraction(citations[g], papers[g])  # noqa: E731
        ranked = sorted((g for g in eligible if citations[g] > 0),
                        key=lambda g: (-ratio(g), -papers[g], names(g)))
        tie_key = lambda g: (ratio(g), papers[g])  # noqa: E731
    else:
        ranked = sorted(papers, key=lambda g: (-papers[g], -citations[g], names(g)))
        tie_key = lambda g: (papers[g], citations[g])  # noqa: E731
    top = ranked[: ctx.top_n]
    tied_out = 0
    if top:
        cutoff = tie_key(top[-1])
        tied_out = sum(1 for g in ranked[ctx.top_n:] if tie_key(g) == cutoff)
    return {
        "entries": [
            {"rank": i, "members": names(g), "papers": papers[g], "citations": citations[g],
             **({"per_paper": round(citations[g] / papers[g], 2)} if by_citations else {})}
            for i, g in enumerate(top, start=1)
        ],
        "distinct": len(papers),
        "publications": denominator,
        "tied_beyond_cutoff": tied_out,
    }


def _teamwork(ctx: BuildContext) -> dict:
    with_member = [p for p in ctx.research if p.member_ids]
    counts = [len(set(p.member_ids)) for p in with_member]
    multi = sorted(c for c in counts if c >= 2)
    pairs = {pair for p in with_member for pair in combinations(sorted(set(p.member_ids)), 2)}
    buckets = [("1", lambda c: c == 1), ("2", lambda c: c == 2), ("3", lambda c: c == 3),
               ("4", lambda c: c == 4), ("5+", lambda c: c >= 5)]
    out = {
        "publications": len(with_member),
        "multi_member": len(multi),
        "share": round(len(multi) / len(with_member), 3) if with_member else 0,
        "by_members": [{"members": k, "papers": sum(1 for c in counts if test(c))} for k, test in buckets],
        "distinct_pairs": len(pairs),
        "median_members": None,
        "record": None,
        "note": "Research papers with at least one VALIANT roster member (matched by Scopus author ID). "
                "Members are counted once per paper. Editorials, notes and letters are left out.",
    }
    if multi:
        mid = len(multi) // 2
        median = multi[mid] if len(multi) % 2 else (multi[mid - 1] + multi[mid]) / 2
        out["median_members"] = int(median) if median == int(median) else median
        # Most members on one paper; ties go to more citations, then title, so it is stable.
        top = max(with_member, key=lambda p: (len(set(p.member_ids)), p.cited_by, p.title))
        out["record"] = {
            "members": len(set(top.member_ids)),
            "title": top.title,
            "source_title": top.source_title,
            "document_type": top.document_type,
        }
    return out


def _network(ctx: BuildContext) -> dict:
    roster = ctx.roster
    papers: dict[str, int] = {}
    shared: dict[tuple[str, str], int] = {}
    for pub in ctx.research:
        members = sorted(set(pub.member_ids))
        for m in members:
            papers[m] = papers.get(m, 0) + 1
        for pair in combinations(members, 2):
            shared[pair] = shared.get(pair, 0) + 1

    degree: dict[str, int] = {}
    for a, b in shared:
        degree[a] = degree.get(a, 0) + 1
        degree[b] = degree.get(b, 0) + 1
    # Stable order: most connected first, then name. Edges refer to nodes by index.
    ids = sorted(degree, key=lambda m: (-degree[m], roster.by_record_id[m].display_name))
    index = {m: i for i, m in enumerate(ids)}
    return {
        "nodes": [
            {"name": roster.by_record_id[m].display_name, "papers": papers[m], "collaborators": degree[m]}
            for m in ids
        ],
        "edges": sorted(
            ([index[a], index[b], n] for (a, b), n in shared.items()),
            key=lambda e: (-e[2], e[0], e[1]),
        ),
        "members_with_papers": len(papers),
        "solo_members": len(papers) - len(ids),
        "note": "Each dot is a VALIANT member who wrote at least one research paper with another "
                "member this year, sized by their research papers. Each line joins two members, "
                "thicker the more papers they share. Edges are [node, node, shared papers]. "
                "Members matched by Scopus author ID; research papers only.",
    }


def build(ctx: BuildContext) -> dict:
    if ctx.roster is None:
        return {
            "status": "unavailable",
            "title": TITLE,
            "reason": "No member roster was supplied, so authors can't be matched to VALIANT members.",
        }

    publishers, cited = _rank(ctx, 1), _rank(ctx, 1, by_citations=True)
    duos, trios = _rank(ctx, 2), _rank(ctx, 3)
    if not publishers["entries"]:
        return {
            "status": "unavailable",
            "title": TITLE,
            "reason": "No research paper this year has a VALIANT member as an author.",
        }

    return {
        "status": "ready",
        "title": TITLE,
        "publishers": {
            "title": "Top publishers",
            **publishers,
            "note": "VALIANT roster members, matched by Scopus author ID, ranked by research papers "
                    "they authored this year, then by those papers' combined citations. "
                    "Research papers only: editorials, notes and letters are left out.",
        },
        "cited": {
            "title": "Most cited per paper",
            **cited,
            "min_papers": MIN_PAPERS_PER_CITATION,
            "note": "VALIANT roster members ranked by citations per publication: Scopus citations so "
                    "far on the research papers they authored this year, divided by the number of "
                    f"those papers. Only members with at least {MIN_PAPERS_PER_CITATION} research papers "
                    "this year are ranked. A paper by several members counts in full for each of them.",
        },
        "teamwork": _teamwork(ctx),
        "network": _network(ctx),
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
