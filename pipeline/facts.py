"""Deterministic "fun facts" built from computed metrics with fixed templates. No AI.

Each fact is a number that no other slide shows. Totals, the weekly pace, citations, open
access and typical team size are on the headline slides; journals, top authors, subjects and the
music personality have their own slides. Don't add a fact that repeats one of those.
"""

from __future__ import annotations


def build_facts(summary: dict) -> list[dict]:
    """Each fact is {"id", "text"} plus optional "papers": [{"title", "doi"}] shown with "Google it"."""
    facts: list[dict] = []

    def add(key: str, text: str, papers: list[dict] | None = None) -> None:
        fact = {"id": key, "text": text}
        if papers:
            fact["papers"] = papers
        facts.append(fact)

    a = summary["authors_per_paper"]
    if a["max"] > 1:
        big = a.get("biggest_paper")
        add("biggest_team", f"Our biggest team effort had {a['max']:,} authors on a single paper.",
            [big] if big and big.get("title") else None)
    if a.get("solo"):
        n = a["solo"]
        add("solo", f"{n:,} research {'paper was' if n == 1 else 'papers were'} written by a single author.",
            a.get("solo_papers") or None)
    m = summary.get("members")
    if m and m["active"]:
        # The roster only lists members with a Scopus author ID; VALIANT has more members than that.
        add("active_members",
            f"{m['active']:,} VALIANT members appear on at least one {summary['year']} paper, out of the "
            f"{m['with_scopus_id']:,} members we could match by Scopus author ID.")
    oa = summary.get("open_access")
    green = next((k["count"] for k in (oa or {}).get("by_kind", []) if k["kind"].lower().startswith("green")), 0)
    if green:
        add("green_oa", f"{green:,} research {'paper also has' if green == 1 else 'papers also have'} a free copy "
            "in a public repository (green open access).")
    return facts
