"""Deterministic "fun facts" built from computed metrics with fixed templates. No AI.

Each fact is a number that no other slide shows. Totals, the weekly pace, citations, open
access and typical team size are on the headline slides; journals, top authors, subjects and the
music personality have their own slides. Don't add a fact that repeats one of those.
"""

from __future__ import annotations


def build_facts(summary: dict) -> list[dict]:
    facts: list[dict] = []
    add = lambda key, text: facts.append({"id": key, "text": text})  # noqa: E731

    a = summary["authors_per_paper"]
    if a["max"] > 1:
        add("biggest_team", f"Our biggest team effort had {a['max']:,} authors on a single paper.")
    if a.get("solo"):
        n = a["solo"]
        add("solo", f"{n:,} research {'paper was' if n == 1 else 'papers were'} written by a single author.")
    m = summary.get("members")
    if m and m["active"]:
        add("active_members",
            f"{m['active']:,} of the {m['roster_size']:,} people on the VALIANT roster appear on at least one "
            f"{summary['year']} paper.")
    oa = summary.get("open_access")
    green = next((k["count"] for k in (oa or {}).get("by_kind", []) if k["kind"].lower().startswith("green")), 0)
    if green:
        add("green_oa", f"{green:,} research {'paper also has' if green == 1 else 'papers also have'} a free copy "
            "in a public repository (green open access).")
    return facts
