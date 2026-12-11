"""Deterministic "fun facts" built from computed metrics with fixed templates. No AI.

Each fact is a number that no other slide shows. Totals, the weekly pace, citations, open
access and typical team size are on the headline slides; journals, top authors, subjects and the
music personality have their own slides. Don't add a fact that repeats one of those.
"""

from __future__ import annotations


def _where(p: dict) -> str:
    """'presented at <conference> in <place> in <Month Year>' or 'published in <journal> in <year>'.

    Scopus exports carry no publication date, only the year; conference papers carry the
    conference dates, so those get a month.
    """
    conf = p.get("conference")
    if conf and conf.get("name"):
        place = f" in {conf['location']}" if conf.get("location") else ""
        when = conf.get("month") or str(p["year"])
        return f"presented at {conf['name']}{place} in {when}"
    venue = f" in {p['source_title']}" if p.get("source_title") else ""
    return f"published{venue} in {p['year']}"


def build_facts(summary: dict) -> list[dict]:
    """Each fact is {"id", "text"} plus optional "papers": [{"title", "doi"}] shown with "Google it"."""
    facts: list[dict] = []

    def add(key: str, text: str, papers: list[dict] | None = None, **extra) -> None:
        fact = {"id": key, "text": text, **extra}
        if papers:
            fact["papers"] = papers
        facts.append(fact)

    a = summary["authors_per_paper"]
    # "value", "label" and each paper's "before"/"after" (text around the quoted title) feed the
    # big-team vs solo contrast slide (site/js/sections/facts.js).
    if a["max"] > 1:
        big = a.get("biggest_paper")
        papers = None
        if big and big.get("title"):
            # Members took part in this paper; don't imply the center led it.
            m = big.get("members")
            who = "VALIANT researchers" if m and m > 1 else "A VALIANT researcher"
            papers = [{**big, "before": f"{who} collaborated on the study ", "after": f", {_where(big)}."}]
        add("biggest_team", f"The longest author list VALIANT members appeared on this year had {a['max']:,} names.",
            papers, value=a["max"], label="authors on one paper")
    if a.get("solo"):
        n = a["solo"]
        papers = []
        for p in a.get("solo_papers") or []:
            who = p.get("author") or "One researcher"
            papers.append({**p, "before": f"{who} single-handedly wrote ", "after": f", {_where(p)}."})
        add("solo", f"{n:,} research {'paper was' if n == 1 else 'papers were'} written by a single author.",
            papers or None,
            value=1, label="author, flying solo" if n == 1 else f"author each, on {n:,} solo papers")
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
