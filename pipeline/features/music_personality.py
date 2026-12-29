"""VALIANT's fictional music persona.

If the center were a band, what would it sound like? A rule-based genre, artist name and bio
for the center as a whole, built from the year's publishing activity. No runtime AI: every
word comes from the fixed templates below, filled with computed numbers.

How it works
------------
1. Compute up to seven "audio features" (traits) from the deduped 2026 publications.
   Tempo (output per week) counts every item. The other traits, harmony included (same rule
   as Top authors), count research papers only (no editorials, notes or letters; pipeline/doctypes.py),
   so short pieces don't shrink team size or inflate open access.
   Tempo divides by the weeks the export covers: January 1 to the export date, or 52 weeks
   once the year is over (ctx.weeks_covered).
   Each trait has a raw value, a stated denominator, and a 0-1 score made by placing the raw
   value between two fixed anchors (log scale for team size). A trait whose field is missing
   from the export (or the roster, for teamwork) is left out and says why.
2. Each genre in GENRES weights a few traits up (+) or down (-). A genre's score is
   sum(weight * (trait score - 0.5)) over the traits that are available. Highest score wins;
   ties go to the genre listed first.
3. The artist name, tagline, backstory (pure fiction, no numbers) and bio come from that genre's templates. The bio uses no raw
   counts, because the headline slides already show them. Each genre has a fixed
   album name and up to 12 tracks, inspired by the top author keywords (counted once per
   paper, case-insensitive), which only set the order: song titles are fixed per genre.
"""

from __future__ import annotations

import math
from collections import Counter
from statistics import median

from ..context import BuildContext

NAME = "music_personality"
TITLE = "Our fictional music persona"

# Papers a week that max out the tempo score (780 a year). Leaves headroom above 2026's ~10 a week.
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
        "album": "Cited Live!",
        "songs": ["Hands Up for the Hypothesis", "Encore (One More Time)", "Thunder in the Lab", "Front Row Reviewers", "Louder Than the Literature", "Made to Be Cited", "Arena of Ideas", "Amplified", "Lighters in the Air", "We Will Replicate", "Last Song of the Tour"],
        "genre": "Stadium Rock",
        "weights": {"buzz": 2, "ensemble": 1, "tempo": 1},
        "artist": "The Citations",
        "tagline": "Big riffs, bigger crowds, and everyone singing along.",
        "backstory": "It started as a lunch break jam in an empty lecture hall. Someone found the volume knob, the hallway filled up, and by the end of the week people were lining up at the door. "
                     "They have never played a small room since.",
        "line": "The crowd already knows the words to the new songs.",
    },
    {
        "id": "symphonic",
        "album": "Opus for Many Hands",
        "songs": ["Overture for Many Authors", "Adagio in Peer Review", "Movement II: The Methods", "Nocturne for the Night Shift", "Fanfare for the Second Author", "Interlude (Revisions)", "Scherzo of Small Effects", "Lament for Reviewer Two", "Concerto for Lab and Orchestra", "Prelude to a Grant", "Finale: Accepted"],
        "genre": "Symphonic Orchestra",
        "weights": {"ensemble": 2, "tempo": 1, "harmony": 1},
        "artist": "The Grand Coauthor Philharmonic",
        "tagline": "Dozens of players, one score, no solos.",
        "backstory": "It began as a duet. Each player knew someone who should really be part of this, and each of them knew someone too, until the rehearsal room ran out of chairs. "
                     "Nobody remembers who picked up the baton first, and nobody has asked for a solo.",
        "line": "Every track takes a full stage: this is music nobody could make alone.",
    },
    {
        "id": "indie_folk",
        "album": "Leave the Light On",
        "songs": ["Porch Song", "Open Door Waltz", "Lanterns in the Field", "Ten Voices, One Chorus", "Back Roads and Footnotes", "The Long Way to Press", "Wildflower Data", "Hold the Door"],
        # One blurb per track, in order; {k} is the keyword behind the track.
        "blurbs": ["A porch light left burning for everyone still up late working on {k}.", "Foot-stomping singalong for the night shift studying {k}.", "One-two-three, one step closer to understanding {k}.", "Carrying a light into the parts of {k} nobody has mapped yet.", "Big-team harmonies, every voice on {k}.", "A road trip through the footnotes of {k}.", "Revise, resubmit, repeat: the long road to a {k} paper.", "Messy, beautiful data on {k}, growing wild.", "Holding the door open for the next generation of {k} research."],
        "genre": "Indie Folk Collective",
        "weights": {"openness": 2, "range": 1, "ensemble": -1},
        "artist": "The Open Doors",
        "tagline": "Songs for everyone, played on every porch in town.",
        "backstory": "They were five strangers from five different labs who all kept staying late. One night somebody propped a door open and left a guitar on the porch. The imaging folks brought the rhythm, the AI folks brought the strange chords, and by sunrise they had a song. "
                     "Nobody ever closed the door, so people kept wandering in to play. The dog and the cat came with the porch.",
        "line": "Most of the catalog is free to stream, so anyone can pull up a chair.",
    },
    {
        "id": "festival_electronic",
        "album": "Peer Review (Extended Mix)",
        "songs": ["Drop the Abstract", "Main Stage Keynote", "Poster Session (Club Edit)", "Strobe Lights & Slides", "Bass in the Ballroom", "Q&A (After Hours)", "Lanyard Love", "Jet Lag Anthem", "Coffee Break Remix", "Last Session of the Day", "Badge Scan"],
        "genre": "Festival Electronica",
        "weights": {"stage": 2, "tempo": 1, "buzz": 1},
        "artist": "DJ Keynote",
        "tagline": "Lives on the road, headlining one conference stage after another.",
        "backstory": "The first set was an accident: a keynote ran short, a laptop was still plugged into the speakers, and the room refused to leave. "
                     "The suitcase has stayed packed ever since.",
        "line": "New tracks premiere live at conferences before they hit the shelves.",
    },
    {
        "id": "jazz_fusion",
        "album": "Notes in the Margins",
        "songs": ["Blue Hypothesis", "Improvised Methods", "Modal Analysis", "Off the Grid", "Syncopated Citations", "Smoke and Supplementary Material", "Walking Bassline to the Lab", "So Many Venues", "Rhythm of the Reviews", "Late Set at the Conference", "Coda in Minor"],
        "genre": "Jazz Fusion",
        "weights": {"range": 2, "harmony": 1, "ensemble": -1},
        "artist": "The Peer Review Quintet",
        "tagline": "Never plays the same room twice.",
        "backstory": "Five players turned up for the same practice room, each with a different piece of music. They played all five at once, liked what they heard, and never went back to one style. "
                     "They still argue about who booked the room.",
        "line": "A new room for almost every song, from journals to conference halls.",
    },
    {
        "id": "lofi",
        "album": "Late Night Revisions",
        "songs": ["Rain on the Window", "Coffee Gone Cold", "Track Changes", "3 a.m. Draft", "Quiet Library", "Soft Deadlines", "Footnotes and Fairy Lights", "Slow Data", "Final_Final_v2", "Headphones On", "Sunrise Submission"],
        "genre": "Lo-fi Study Beats",
        "weights": {"tempo": -2, "buzz": -1, "stage": -1},
        "artist": "lofi beats to research to",
        "tagline": "Calm, steady, and quietly on repeat.",
        "backstory": "It began with one desk lamp, one cold cup of coffee, and a draft that needed another pass. A quiet loop kept the night company, and by morning there was a second one. "
                     "Nobody announced a debut. The music was simply there.",
        "line": "No rush, no hype: just a steady stream of careful work.",
    },
]

BIO = "{artist} kept up a steady {bpm} BPM through {year}. {line}"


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
    every = ctx.publications
    n_all = len(every)
    pubs = ctx.research
    n = len(pubs)
    traits: list[dict] = []
    missing: list[dict] = []

    weeks = ctx.weeks_covered
    per_week = n_all / weeks
    traits.append(_trait(
        "tempo", _scale(per_week, 0, TEMPO_FULL), round(per_week, 2), f"{per_week:.1f} items a week",
        f"{n_all:,} items of every type divided by {weeks:g} weeks (January 1 to the export date, "
        f"or 52 once the year is over). {TEMPO_FULL} or more a week scores 100.",
    ))
    if not n:
        missing.append({"id": "research", "label": "Other traits",
                        "reason": "No research papers, only editorials, notes or letters."})
        return traits, missing

    sizes = [p.author_count for p in pubs if p.author_count]
    if sizes:
        med = median(sizes)
        score = _scale(math.log(max(med, 1)), math.log(2), math.log(30))
        traits.append(_trait(
            "ensemble", score, med, f"{med:g} authors on a typical paper",
            f"Median author count over the {len(sizes):,} research papers that list authors"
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
            f"{oa:,} of {n:,} research papers have an open access label in Scopus. A blank label counts as not open.",
        ))
    else:
        missing.append({"id": "openness", "label": TRAIT_LABELS["openness"],
                        "reason": "The export has no Open Access column."})

    cited = sum(1 for p in pubs if p.cited_by > 0)
    share = cited / n
    traits.append(_trait(
        "buzz", round(share, 4), round(share, 4), f"{_pct(share)} already cited",
        f"{cited:,} of {n:,} research papers cited at least once by the export date. "
        "A blank citation count counts as 0. Young papers have had little time to be cited.",
    ))

    venues = {p.source_title.lower() for p in pubs if p.source_title}
    with_venue = sum(1 for p in pubs if p.source_title)
    if with_venue:
        ratio = len(venues) / with_venue
        traits.append(_trait(
            "range", round(ratio, 4), round(ratio, 4), f"{len(venues):,} different venues",
            f"{len(venues):,} distinct journals and conferences for {with_venue:,} research papers with a source title. "
            "100 means every paper went somewhere new.",
        ))
    else:
        missing.append({"id": "range", "label": TRAIT_LABELS["range"],
                        "reason": "No papers in the export have a source title."})

    conf = sum(1 for p in pubs if p.is_conference)
    share = conf / n
    traits.append(_trait(
        "stage", _scale(share, 0, 0.5), round(share, 4), f"{_pct(share)} conference papers",
        f"{conf:,} of {n:,} research papers are conference papers. Half or more scores 100.",
    ))

    if ctx.roster is not None:
        multi = sum(1 for p in pubs if len(p.member_ids) >= 2)
        share = multi / n
        traits.append(_trait(
            "harmony", _scale(share, 0, 0.4), round(share, 4), f"{_pct(share)} with 2+ members",
            f"{multi:,} of {n:,} research papers have two or more VALIANT members as coauthors "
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


TRACKS = 12  # most tracks an album can have; a genre with fewer songs gets a shorter album

# Track blurbs for genres without their own "blurbs", in track order. {k} is the keyword
# behind the track, in its most used spelling. Phrased around the research so any keyword
# (including a disease) reads respectfully. Fixed text, no AI.
DEFAULT_BLURBS = [
    "The headliner: a whole year of {k}, in one song.",
    "Upbeat number about the people pushing {k} forward.",
    "Slow build toward a breakthrough in {k}.",
    "A hook you can't shake, about {k}.",
    "Big-chorus tribute to the teams behind {k}.",
    "Late-night session spent deep in {k} data.",
    "Every verse, a new question about {k}.",
    "Mid-tempo groove for the long road of {k} research.",
    "Call and response between {k} and the rest of the field.",
    "Quiet interlude for the patience {k} takes.",
    "Encore-worthy anthem for {k}.",
    "The closer: one last word on {k} this year.",
]

def _title_case(word: str) -> str:
    """Capitalise all-lowercase words; leave mixed case like fMRI or MRI as written."""
    return " ".join(w[:1].upper() + w[1:] if w.islower() else w for w in word.split())


def _mid_sentence(word: str) -> str:
    """Lower-case Capitalised words for use mid-sentence; keep acronyms and possessives (Alzheimer's)."""
    return " ".join(w.lower() if w[:1].isupper() and w[1:].islower() and "'" not in w else w
                    for w in word.split())


def _album(pubs, genre: dict) -> dict | None:
    """The genre's album; each track is inspired by one of the most used author keywords."""
    counts: Counter[str] = Counter()
    # "Plays": Scopus citations summed over the unique papers that use the keyword.
    plays: Counter[str] = Counter()
    spellings: dict[str, Counter[str]] = {}
    for p in pubs:
        for low, original in {k.lower(): k for k in p.author_keywords}.items():
            counts[low] += 1
            plays[low] += p.cited_by
            spellings.setdefault(low, Counter())[original] += 1
    if not counts:
        return None
    # Show each keyword in its most used spelling (ties: the one with most capitals, then A-Z).
    shown = {
        low: sorted(c.items(), key=lambda kv: (-kv[1], -sum(ch.isupper() for ch in kv[0]), kv[0]))[0][0]
        for low, c in spellings.items()
    }
    # Most papers first, then alphabetical for a stable order. One keyword per song, title track included.
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:len(genre["songs"]) + 1]
    tracks = []
    for i, (key, count) in enumerate(ranked, start=1):
        keyword = _title_case(shown[key])
        # Track 1 is the title track; the rest take the genre's fixed song titles in order.
        song = genre["album"] if i == 1 else genre["songs"][i - 2]
        blurb = genre.get("blurbs", DEFAULT_BLURBS)[i - 1].format(k=_mid_sentence(shown[key]))
        tracks.append({"number": i, "title": song, "blurb": blurb, "keyword": keyword,
                       "papers": count, "plays": plays[key]})
    return {
        "title": genre["album"],
        "keyword": tracks[0]["keyword"],
        "papers": tracks[0]["papers"],
        "tracks": tracks,
        "with_keywords": sum(1 for p in pubs if p.author_keywords),
    }


def build(ctx: BuildContext) -> dict:
    n = len(ctx.publications)
    if not n:
        return {"status": "unavailable", "title": TITLE, "reason": "No publications to describe."}

    traits, missing = compute_traits(ctx)
    scores = {t["id"]: t["score"] for t in traits}
    ranked = score_genres(scores)
    genre = next(g for g in GENRES if g["id"] == ranked[0]["id"])

    center = ctx.config.get("center_name", "VALIANT")
    per_week = n / ctx.weeks_covered
    values = {
        "center": center,
        "year": ctx.year,
        # Tempo in BPM: 60 at a standstill, +10 per weekly item, capped at 200.
        "bpm": min(200, round(60 + 10 * per_week)),
    }
    values["artist"] = genre["artist"].format(**values)
    values["line"] = genre["line"].format(**values)

    out = {
        "status": "ready",
        "title": TITLE,
        "year": ctx.year,
        "genre": genre["genre"],
        "genre_id": genre["id"],
        "artist": values["artist"],
        "tagline": genre["tagline"],
        "backstory": genre["backstory"],
        "bio": BIO.format(**values),
        "bpm": values["bpm"],
        "traits": traits,
        "unavailable_traits": missing,
        "genre_scores": ranked,
        "denominator": (
            f"{n:,} unique {ctx.year} items for tempo, "
            f"{len(ctx.research):,} research papers for the other traits"
        ),
        "method": (
            "Each trait is scored 0-100 from fixed anchors. Each genre weights a few traits up or down, "
            "and the genre whose weights best fit the scores wins. Text comes from fixed templates; no AI."
        ),
    }
    album = _album(ctx.research, genre)
    if album:
        album["note"] = (
            f"Each track is inspired by one of the {len(album['tracks'])} most used author keywords across "
            f"{album['with_keywords']:,} research papers that list keywords, counted once per paper "
            "(case ignored), which sets the order and the one-line blurb. Plays are the Scopus citations of those papers, summed once per paper; "
            "a blank citation count counts as 0. Song titles are fixed for each genre. "
            "Papers without keywords are left out."
        )
        out["album"] = album
    return out
