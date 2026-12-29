"""Top 5 journals.

The journals (Scopus "Source title") that carried the most 2026 papers. Conference
papers are ranked in a separate list so a big proceedings series (for example
Lecture Notes in Computer Science) does not crowd out journals.

Rules:
- Each paper counts once (ctx.publications is already deduplicated).
- Journal papers: articles, reviews, short surveys and data papers
  (doctypes.JOURNAL_RESEARCH_TYPES). Editorials, notes and letters are left out so a run
  of short pieces doesn't push a journal up the list; books and chapters aren't journals.
  Conference venues: conference papers only (a Scopus "Conference review" is the record of
  a whole proceedings volume, not one of our papers).
- Source titles are grouped case-insensitively, ignoring "&" vs "and", a leading
  "The" and punctuation. The spelling used most often is the one shown.
- Papers with no Source title are left out and counted in ``missing_source``.
- Conference map (``conferences.map``): the same conference papers by the city in Scopus's
  "Conference location", with coordinates from places.py. Papers whose city is blank or not in that
  table are left off and counted in ``unmapped``. A city's date is its earliest conference there.
- Ties: venues are ordered by papers, then by name. Ranks are shared on ties, and
  ``tied_beyond`` says how many venues outside the list have the same count as the last one.
"""

from __future__ import annotations

import re
from collections import Counter, defaultdict

from ..context import BuildContext
from ..doctypes import JOURNAL_RESEARCH_TYPES
from ..normalize import Publication
from ..places import find_place, start_date

NAME = "top_journals"
TITLE = "Top 5 journals"

_PUNCT = re.compile(r"[^\w\s]")
_WS = re.compile(r"\s+")


def venue_key(source_title: str) -> str:
    """Grouping key for a source title: case, '&', leading 'The' and punctuation ignored."""
    text = source_title.casefold().replace("&", " and ")
    text = _WS.sub(" ", _PUNCT.sub(" ", text)).strip()
    if text.startswith("the "):
        text = text[4:]
    return text


def is_journal_paper(pub: Publication) -> bool:
    return pub.document_type.lower() in JOURNAL_RESEARCH_TYPES


def rank_venues(pubs: list[Publication], top_n: int) -> dict:
    """Group papers by venue and return the top_n venues plus the denominators."""
    groups: dict[str, list[Publication]] = defaultdict(list)
    missing = 0
    for pub in pubs:
        key = venue_key(pub.source_title)
        if not key:
            missing += 1
            continue
        groups[key].append(pub)

    venues = []
    for papers in groups.values():
        spellings = Counter(p.source_title for p in papers)
        # Most used spelling; alphabetical among equally common ones so output is stable.
        name = min(spellings, key=lambda s: (-spellings[s], s))
        venues.append({
            "name": name,
            "papers": len(papers),
            "citations": sum(p.cited_by for p in papers),
        })
    venues.sort(key=lambda v: (-v["papers"], v["name"].casefold()))

    counted = len(pubs) - missing
    top = venues[:top_n]
    rank = 0
    for i, v in enumerate(top):
        if i == 0 or v["papers"] != top[i - 1]["papers"]:
            rank = i + 1
        v["rank"] = rank
        v["share"] = round(v["papers"] / counted, 4) if counted else 0.0
    tied_beyond = sum(1 for v in venues[top_n:] if top and v["papers"] == top[-1]["papers"])
    return {
        "items": top,
        "papers": counted,
        "distinct": len(venues),
        "missing_source": missing,
        "tied_beyond": tied_beyond,
    }


def conference_map(pubs: list[Publication], warnings: list[str]) -> dict:
    """Conference papers by city: one item per city, biggest first, with the conferences held there."""
    cities: dict[tuple, list[Publication]] = defaultdict(list)
    unmapped = 0
    unknown = set()
    for pub in pubs:
        place = find_place(pub.conference_location)
        if place is None:
            unmapped += 1
            if pub.conference_location:
                unknown.add(pub.conference_location)
            continue
        cities[place].append(pub)
    if unknown:
        warnings.append("top_journals: conference cities not in pipeline/places.py, left off the map: "
                        + ", ".join(sorted(unknown)) + ".")

    items = []
    for (city, region, continent, lat, lon), papers in cities.items():
        names = Counter(p.conference_name for p in papers if p.conference_name)
        dates = [d for d in (start_date(p.conference_date) for p in papers) if d]
        items.append({
            "city": city, "region": region, "continent": continent, "lat": lat, "lon": lon,
            "papers": len(papers),
            "first": min(dates).isoformat() if dates else None,
            "conferences": [{"name": n, "papers": c}
                            for n, c in sorted(names.items(), key=lambda x: (-x[1], x[0]))],
        })
    items.sort(key=lambda c: (-c["papers"], c["city"]))
    return {
        "items": items,
        "papers": len(pubs) - unmapped,
        "unmapped": unmapped,
        "cities": len(items),
        "continents": len({c["continent"] for c in items}),
    }


def build(ctx: BuildContext) -> dict:
    if not ctx.has_column("Source title"):
        return {"status": "unavailable", "title": TITLE,
                "reason": "The Scopus export has no Source title column."}

    journal_pubs = [p for p in ctx.publications if is_journal_paper(p)]
    conference_pubs = [p for p in ctx.publications if p.is_conference]
    journals = rank_venues(journal_pubs, ctx.top_n)
    if not journals["items"]:
        return {"status": "unavailable", "title": TITLE,
                "reason": f"No {ctx.year} journal papers with a Source title in the export."}
    conferences = rank_venues(conference_pubs, ctx.top_n)
    conferences["map"] = conference_map(conference_pubs, ctx.warnings)

    return {
        "status": "ready",
        "title": TITLE,
        "year": ctx.year,
        "journals": journals,
        "conferences": conferences,
        "note": (
            "Counts unique papers per Source title. Journal list: articles, reviews and short "
            "surveys; editorials, notes and letters are left out. Conference venues count "
            "conference papers and are listed separately. Share is out of journal (or conference) papers that have a "
            "Source title; papers without one are left out. Citations are Scopus counts as of "
            "the export date, each paper counted once."
        ),
    }
