"""Deterministic "fun facts" built from computed metrics with fixed templates. No AI."""

from __future__ import annotations


def _pct(x: float) -> str:
    return f"{round(x * 100)}%"


def build_facts(summary: dict) -> list[dict]:
    facts: list[dict] = []
    year = summary["year"]
    n = summary["publications"]
    add = lambda key, text: facts.append({"id": key, "text": text})  # noqa: E731

    if n:
        add("total", f"VALIANT researchers published {n:,} papers in {year}.")
        if n >= 52:
            add("weekly", f"That's about {n / 52:.1f} new papers every week of {year}.")
    c = summary["citations"]
    if c["total"]:
        add("citations", f"Those papers have already been cited {c['total']:,} times.")
    a = summary["authors_per_paper"]
    if a["max"]:
        add("team", f"The typical paper had {a['median']:g} authors, and the biggest team had {a['max']:,}.")
    v = summary["venue_mix"]
    if v["conference"]:
        add("conference", f"{_pct(v['conference_share'])} of our papers were presented at conferences.")
    if summary.get("distinct_venues"):
        add("venues", f"Our work appeared in {summary['distinct_venues']:,} different journals and conferences.")
    oa = summary.get("open_access")
    if oa and oa["count"]:
        add("open_access", f"{_pct(oa['share'])} of our {year} papers are free to read (open access).")
    m = summary.get("members")
    if m and m["multi_member_publications"]:
        add(
            "teamwork",
            f"{m['multi_member_publications']:,} papers had two or more VALIANT members as coauthors.",
        )
    return facts
