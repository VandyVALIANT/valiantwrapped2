"""VALIANT's music personality.

If the center were a band, what would it sound like? A rule-based genre, artist name and bio
for the center as a whole, built from the year's publishing activity. No runtime AI: every
word comes from the fixed templates below, filled with computed numbers.

How it works
------------
1. Compute up to seven "audio features" (traits) from the deduped 2026 publications.
   Each trait has a raw value, a stated denominator, and a 0-1 score made by placing the raw
   value between two fixed anchors (log scale for team size). A trait whose field is missing
   from the export (or the roster, for teamwork) is left out and says why.
2. Each genre in GENRES weights a few traits up (+) or down (-). A genre's score is
   sum(weight * (trait score - 0.5)) over the traits that are available. Highest score wins;
   ties go to the genre listed first.
3. The artist name, tagline and bio come from that genre's templates. The "debut album" is the
   center's most used author keyword (counted once per paper, case-insensitive).
"""

from __future__ import annotations

import math
from collections import Counter
from statistics import median

from ..context import BuildContext

NAME = "music_personality"
TITLE = "VALIANT's music personality"

WEEKS_PER_YEAR = 52
# Papers a week that max out the tempo score (780 a year). Leaves headroom above 2026's ~9 a week.
TEMPO_FULL = 15

# Trait order is the order the site shows them.
TRAIT_LABELS = {
    "tempo": "Tempo",
    "ensemble": "Ensemble size",
    "openness": "Free to stream",
    "buzz": "Buzz",
    "range": "Range",
    "stage": "Live shows",
    "harmony": "Harmony",
}

# Genre -> trait weights, plus templates. {artist}, {center} and the number fields of
# _template_values() are filled in at build time.
GENRES = [
    {
        "id": "stadium_rock",
        "genre": "Stadium Rock",
        "weights": {"buzz": 2, "ensemble": 1, "tempo": 1},
        "artist": "{center} and the Citations",
        "tagline": "Big riffs, bigger crowds, and everyone singing along.",
        "line": "The crowd already knows the words: {cited_pct} of the catalog has been cited at least once.",
    },
    {
        "id": "symphonic",
        "genre": "Symphonic Orchestra",
        "weights": {"ensemble": 2, "tempo": 1, "harmony": 1},
        "artist": "The {center} Philharmonic",
        "tagline": "Dozens of players, one score, no solos.",
        "line": "With a typical stage of {median_authors} players, this is music nobody could make alone.",
    },
    {
        "id": "indie_folk",
        "genre": "Indie Folk Collective",
        "weights": {"openness": 2, "range": 1, "ensemble": -1},
        "artist": "{center} and the Open Doors",
        "tagline": "Songs for everyone, played on every porch in town.",
        "line": "{open_pct} of the catalog is free to stream, so anyone can pull up a chair.",
    },
    {
        "id": "festival_electronic",
        "genre": "Festival Electronica",
        "weights": {"stage": 2, "tempo": 1, "buzz": 1},
        "artist": "DJ {center}",
        "tagline": "Lives on the road, headlining one conference stage after another.",
        "line": "{conference_pct} of the tracks premiered live at conferences.",
    },
    {
        "id": "jazz_fusion",
        "genre": "Jazz Fusion",
        "weights": {"range": 2, "harmony": 1, "ensemble": -1},
        "artist": "The {center} Quintet",
        "tagline": "Never plays the same room twice.",
        "line": "Tracks landed in {venues} different journals and conferences: a new room for almost every song.",
    },
    {
        "id": "lofi",
        "genre": "Lo-fi Study Beats",
        "weights": {"tempo": -2, "buzz": -1, "stage": -1},
        "artist": "lofi {center} beats to research to",
        "tagline": "Calm, steady, and quietly on repeat.",
        "line": "No rush, no hype: just a steady stream of careful work.",
    },
]

BIO = (
    "{artist} dropped {papers} tracks in {year}, about {per_week} a week, for a steady {bpm} BPM. "
    "{line}"
)


def _scale(value: float, lo: float, hi: float) -> float:
    """Place value between two anchors as 0-1 (clamped)."""
    if hi == lo:
        return 0.0
    return round(min(1.0, max(0.0, (value - lo) / (hi - lo))), 4)


def _pct(x: float) -> str:
    return f"{round(x * 100)}%"


def _trait(key: str, score: float, value: float, display: str, detail: str) -> dict:
    return {
        "id": key,
        "label": TRAIT_LABELS[key],
        "score": score,
        "value": value,
        "display": display,
        "detail": detail,
    }


def compute_traits(ctx: BuildContext) -> tuple[list[dict], list[dict]]:
    """Return (available traits, unavailable traits with reasons)."""
    pubs = ctx.publications
    n = len(pubs)
    traits: list[dict] = []
    missing: list[dict] = []

    per_week = n / WEEKS_PER_YEAR
    traits.append(_trait(
        "tempo", _scale(per_week, 0, TEMPO_FULL), round(per_week, 2), f"{per_week:.1f} papers a week",
        f"{n:,} papers divided by {WEEKS_PER_YEAR} weeks. {TEMPO_FULL} or more a week scores 100.",
    ))

    sizes = [p.author_count for p in pubs if p.author_count]
    if sizes:
        med = median(sizes)
        score = _scale(math.log(max(med, 1)), math.log(2), math.log(30))
        traits.append(_trait(
            "ensemble", score, med, f"{med:g} authors on a typical paper",
            f"Median author count over the {len(sizes):,} papers that list authors"
            + (f" ({n - len(sizes):,} without authors left out)" if n > len(sizes) else "")
            + ". Log scale from 2 (scores 0) to 30 (scores 100).",
        ))
    else:
        missing.append({"id": "ensemble", "label": TRAIT_LABELS["ensemble"],
                        "reason": "No papers in the export list their authors."})

    if ctx.has_column("Open Access"):
        oa = sum(1 for p in pubs if p.is_open_access)
        share = oa / n
        traits.append(_trait(
            "openness", round(share, 4), round(share, 4), f"{_pct(share)} open access",
            f"{oa:,} of {n:,} papers have an open access label in Scopus. A blank label counts as not open.",
        ))
    else:
        missing.append({"id": "openness", "label": TRAIT_LABELS["openness"],
                        "reason": "The export has no Open Access column."})

    cited = sum(1 for p in pubs if p.cited_by > 0)
    share = cited / n
    traits.append(_trait(
        "buzz", round(share, 4), round(share, 4), f"{_pct(share)} already cited",
        f"{cited:,} of {n:,} papers cited at least once by the export date. "
        "A blank citation count counts as 0. Young papers have had little time to be cited.",
    ))

    venues = {p.source_title.lower() for p in pubs if p.source_title}
    with_venue = sum(1 for p in pubs if p.source_title)
    if with_venue:
        ratio = len(venues) / with_venue
        traits.append(_trait(
            "range", round(ratio, 4), round(ratio, 4), f"{len(venues):,} different venues",
            f"{len(venues):,} distinct journals and conferences for {with_venue:,} papers with a source title. "
            "100 means every paper went somewhere new.",
        ))
    else:
        missing.append({"id": "range", "label": TRAIT_LABELS["range"],
                        "reason": "No papers in the export have a source title."})

    conf = sum(1 for p in pubs if p.is_conference)
    share = conf / n
    traits.append(_trait(
        "stage", _scale(share, 0, 0.5), round(share, 4), f"{_pct(share)} conference papers",
        f"{conf:,} of {n:,} papers are conference papers or reviews. Half or more scores 100. "
        "A blank document type counts as not a conference paper.",
    ))

    if ctx.roster is not None:
        multi = sum(1 for p in pubs if len(p.member_ids) >= 2)
        share = multi / n
        traits.append(_trait(
            "harmony", _scale(share, 0, 0.4), round(share, 4), f"{_pct(share)} with 2+ members",
            f"{multi:,} of {n:,} papers have two or more VALIANT members as coauthors "
            "(matched by roster Scopus ID). 40% or more scores 100.",
        ))
    else:
        missing.append({"id": "harmony", "label": TRAIT_LABELS["harmony"],
                        "reason": "No roster was given, so members can't be matched."})

    return traits, missing


def score_genres(scores: dict[str, float]) -> list[dict]:
    """Score every genre on the available traits, best first (stable on ties)."""
    ranked = []
    for g in GENRES:
        total = sum(w * (scores[t] - 0.5) for t, w in g["weights"].items() if t in scores)
        ranked.append({"id": g["id"], "genre": g["genre"], "score": round(total, 4)})
    return sorted(ranked, key=lambda r: -r["score"])


def _album(pubs) -> dict | None:
    counts: Counter[str] = Counter()
    shown: dict[str, str] = {}
    for p in pubs:
        for low, original in {k.lower(): k for k in p.author_keywords}.items():
            counts[low] += 1
            shown.setdefault(low, original)
    if not counts:
        return None
    # Most papers first, then alphabetical for a stable pick.
    key, count = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[0]
    word = shown[key]
    title = " ".join(w[:1].upper() + w[1:] for w in word.split())
    return {"title": title, "keyword": word, "papers": count}


def build(ctx: BuildContext) -> dict:
    pubs = ctx.publications
    n = len(pubs)
    if not n:
        return {"status": "unavailable", "title": TITLE, "reason": "No publications to describe."}

    traits, missing = compute_traits(ctx)
    scores = {t["id"]: t["score"] for t in traits}
    ranked = score_genres(scores)
    genre = next(g for g in GENRES if g["id"] == ranked[0]["id"])

    center = ctx.config.get("center_name", "VALIANT")
    by_id = {t["id"]: t for t in traits}
    per_week = n / WEEKS_PER_YEAR
    values = {
        "center": center,
        "year": ctx.year,
        "papers": f"{n:,}",
        "per_week": f"{per_week:.1f}",
        # Tempo in BPM: 60 at a standstill, +10 per weekly paper, capped at 200.
        "bpm": min(200, round(60 + 10 * per_week)),
        "median_authors": f"{by_id['ensemble']['value']:g}" if "ensemble" in by_id else "many",
        "open_pct": _pct(by_id["openness"]["value"]) if "openness" in by_id else "much",
        "cited_pct": _pct(by_id["buzz"]["value"]),
        "conference_pct": _pct(by_id["stage"]["value"]),
        "venues": f"{len({p.source_title.lower() for p in pubs if p.source_title}):,}",
    }
    values["artist"] = genre["artist"].format(**values)
    values["line"] = genre["line"].format(**values)

    out = {
        "status": "ready",
        "title": TITLE,
        "genre": genre["genre"],
        "genre_id": genre["id"],
        "artist": values["artist"],
        "tagline": genre["tagline"],
        "bio": BIO.format(**values),
        "bpm": values["bpm"],
        "traits": traits,
        "unavailable_traits": missing,
        "genre_scores": ranked,
        "denominator": f"{n:,} unique {ctx.year} publications",
        "method": (
            "Each trait is scored 0-100 from fixed anchors. Each genre weights a few traits up or down, "
            "and the genre whose weights best fit the scores wins. Text comes from fixed templates; no AI."
        ),
    }
    album = _album(pubs)
    if album:
        album["note"] = "Most common author keyword, counted once per paper. Papers without keywords are left out."
        out["album"] = album
    return out
