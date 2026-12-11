"""Top 5 subject areas.

Scopus CSV exports have no subject area per paper, so this section has two sources:

1. Scopus subject areas (preferred). In Scopus, run the same 2026 search, open
   "Analyze search results", go to "Documents by subject area" and export it as CSV.
   Put it at the path in config key ``subject_areas_csv`` (default
   ``data/raw/scopus_subject_areas.csv``). Counts are Scopus's own: a paper is counted in
   every area its journal belongs to, and the counts come from Scopus's search, not from
   our de-duplicated publication list.
2. Keyword groups (fallback). Each paper's title, author keywords, index keywords and
   journal name are matched against a fixed list of research themes (THEMES below). A paper
   counts once in every theme it matches. Papers with no keywords and no matching title or
   journal are reported as unmatched, never guessed. This source also reports ``overlap``:
   how many papers each pair of top themes shares, drawn on the site as a chord diagram.
   The Scopus export has no per-paper areas, so it has no overlap and the site shows bars.

Denominator: keyword groups count research papers only (``ctx.research``: no editorials,
notes or letters, see pipeline/doctypes.py). The Scopus subject-area export can't be filtered
by type after the fact, so its shares are out of every 2026 item. Shares can add up to more
than 100% because a paper can belong to several areas.
"""

from __future__ import annotations

import csv
import io
import re
from pathlib import Path

from ..context import BuildContext
from ..ingest import ValidationError

NAME = "top_subjects"
TITLE = "Top 5 subject areas"

DEFAULT_SUBJECT_CSV = "data/raw/scopus_subject_areas.csv"

# Research themes for the keyword fallback. Each pattern is a regular expression matched
# against lower-cased text, at the start of a word (so "neuro" matches "neuroimaging").
# Generic indexing terms such as "human", "article" or "male" are deliberately absent.
THEMES: list[tuple[str, list[str]]] = [
    ("Medical imaging", [
        r"imag", r"\bmri\b", r"magnetic resonance", r"tomograph", r"\bct\b", r"\bpet\b",
        r"radiolog", r"radiograph", r"ultrasound", r"ultrasonograph", r"segmentation", r"\bscan",
        r"diffusion tensor", r"diffusion weighted", r"t1 weighted", r"t2 weighted", r"x-ray",
        r"mammograph", r"endoscop", r"bronchoscop",
    ]),
    ("AI and machine learning", [
        r"artificial intelligence", r"machine learning", r"deep learning", r"neural network",
        r"learning system", r"language model", r"\bllms?\b", r"transformer", r"convolutional",
        r"computer vision", r"generative", r"foundation model", r"reinforcement learning",
        r"self-supervised", r"supervised learning", r"classifier", r"\bai\b", r"pattern recognition", r"lecture notes in computer science",
        r"conference on artificial intelligence",
    ]),
    ("Neuroscience and brain health", [
        r"neuro", r"neuron", r"neural (?:pathway|circuit|activity)", r"brain", r"cognit", r"alzheimer", r"dementia", r"cortex", r"cortical",
        r"white matter", r"gray matter", r"grey matter", r"hippocamp", r"parkinson", r"epilep",
        r"stroke", r"autism", r"psychiatr", r"cerebr", r"connectom", r"fmri",
    ]),
    ("Clinical medicine and surgery", [
        r"clinical", r"patient", r"surg", r"hospital", r"therap", r"prognos",
        r"cardi", r"heart", r"lung", r"pulmonar", r"thorac", r"chest", r"hepat", r"liver",
        r"gastro", r"kidney", r"renal", r"arthroplast", r"orthop", r"pediatric", r"intensive care",
        r"emergency", r"mayo clinic", r"medicine\b", r"medical association",
    ]),
    ("Cancer", [
        r"cancer", r"tumou?r", r"oncolog", r"carcinom", r"neoplas", r"lymphoma", r"leukemi",
        r"melanom", r"lung nodule", r"metasta",
    ]),
    ("Genetics and molecular biology", [
        r"gene\b", r"genes\b", r"genetic", r"genom", r"transcriptom", r"rna", r"dna", r"sequenc",
        r"protein", r"molecul", r"single cell", r"stem cell", r"t cells?\b", r"cell (?:type|identit|biolog)", r"immun",
        r"biochem", r"metabol(?!ism\b)", r"mutation", r"epigen", r"biolog",
    ]),
    ("Health informatics and data", [
        r"electronic health record", r"\behrs?\b", r"informatics", r"health record",
        r"clinical decision support", r"data science", r"database", r"biobank", r"registry",
        r"natural language processing", r"\bnlp\b", r"health information",
    ]),
    ("Astronomy and space", [
        r"astro", r"exoplanet", r"galax", r"stellar", r"\bstars?\b", r"planet", r"cosmolog",
        r"telescope", r"satellite", r"orbit", r"spacecraft", r"solar system",
    ]),
    ("Aerospace and engineering", [
        r"aero", r"aviation", r"aircraft", r"unmanned aerial", r"\buavs?\b", r"drone",
        r"antenna", r"robot", r"control system", r"electronics\b", r"sensors?\b", r"engineering",
        r"vehicle", r"autonomous", r"aiaa",
    ]),
    ("Computing and software", [
        r"software", r"computer science", r"computing", r"algorithm", r"network security",
        r"cyber", r"program", r"visuali[sz]ation", r"computer graphics", r"benchmark",
        r"simulation", r"cloud", r"distributed system", r"\bacm\b", r"\bieee transactions on software",
    ]),
    ("Public health and epidemiology", [
        r"public health", r"epidemiolog", r"cohort", r"population", r"risk factor",
        r"risk assessment", r"mortality", r"prevalence", r"incidence", r"health dispar",
        r"socioeconomic", r"patient safety",
    ]),
    ("Psychology and education", [
        r"psycholog", r"learning and instruction", r"education", r"student", r"behavio",
        r"teaching", r"emotion", r"mental health",
    ]),
]

def _compile(patterns: list[str]) -> re.Pattern:
    # Anchor every pattern at a word start unless it already is.
    return re.compile("|".join(p if p.startswith(r"\b") else r"\b" + p for p in patterns))


_COMPILED = [(name, _compile(pats)) for name, pats in THEMES]


def paper_text(pub) -> str:
    """Text used for keyword matching: title, keywords and journal name, lower-cased."""
    parts = [pub.title, pub.source_title, *pub.author_keywords, *pub.index_keywords]
    return " | ".join(p for p in parts if p).lower()


def themes_for(pub) -> list[str]:
    text = paper_text(pub)
    return [name for name, rx in _COMPILED if rx.search(text)]


def _ranked(counts: dict[str, int], top_n: int) -> list[tuple[str, int]]:
    # Highest count first; ties broken alphabetically so builds are reproducible.
    return sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:top_n]


def overlaps(top: list[str], found_by_paper: list[list[str]]) -> dict:
    """How the top themes share papers, counting each paper once.

    pairs: for every two top themes, the papers that are in both (a paper in three top themes
    counts once in each of its three pairs). only: papers whose only top theme is this one.
    papers: papers in at least one top theme; multi: papers in two or more.
    """
    index = {name: i for i, name in enumerate(top)}
    pair_counts: dict[tuple[int, int], int] = {}
    only = {name: 0 for name in top}
    papers = multi = 0
    for found in found_by_paper:
        mine = sorted(index[n] for n in found if n in index)
        if not mine:
            continue
        papers += 1
        if len(mine) == 1:
            only[top[mine[0]]] += 1
            continue
        multi += 1
        for i, a in enumerate(mine):
            for b in mine[i + 1:]:
                pair_counts[(a, b)] = pair_counts.get((a, b), 0) + 1
    pairs = [{"a": top[a], "b": top[b], "count": c}
             for (a, b), c in sorted(pair_counts.items(), key=lambda kv: (-kv[1], kv[0]))]
    return {"papers": papers, "multi": multi, "pairs": pairs, "only": only}


def from_keywords(ctx: BuildContext) -> dict:
    pubs = ctx.research
    counts: dict[str, int] = {}
    unmatched = 0
    no_keywords = 0
    found_by_paper: list[list[str]] = []
    for p in pubs:
        if not p.author_keywords and not p.index_keywords:
            no_keywords += 1
        found = themes_for(p)
        found_by_paper.append(found)
        if not found:
            unmatched += 1
        for name in found:
            counts[name] = counts.get(name, 0) + 1
    total = len(pubs)
    ranked = _ranked(counts, ctx.top_n)
    overlap = overlaps([n for n, _ in ranked], found_by_paper)
    items = [{"name": n, "count": c, "share": round(c / total, 4), "only": overlap["only"][n]} for n, c in ranked]
    del overlap["only"]
    if unmatched:
        ctx.warnings.append(f"top_subjects: {unmatched} of {total} papers matched no subject theme.")
    return {
        "status": "ready",
        "title": TITLE,
        "method": "keyword_groups",
        "items": items,
        "overlap": overlap,
        "denominator": {"publications": total, "matched": total - unmatched,
                        "unmatched": unmatched, "without_keywords": no_keywords},
        "note": (
            f"Grouped from each paper's title, keywords and journal name into {len(THEMES)} research themes. "
            f"Out of {total} research papers (editorials, notes and letters left out); "
            "a paper can count in more than one theme. "
            f"{unmatched} papers matched no theme and are left out."
        ),
    }


def read_subject_csv(path: Path) -> list[tuple[str, int]]:
    """Parse a Scopus "Documents by subject area" export.

    The file has a few header lines (the search query, column names) and then rows of
    ``subject area, document count``. Any row whose first cell is text and whose second cell
    is a whole number is taken as data; everything else is skipped.
    """
    raw = Path(path).read_bytes()
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    rows: list[tuple[str, int]] = []
    for row in csv.reader(io.StringIO(text)):
        cells = [c.strip() for c in row if c.strip()]
        if len(cells) < 2:
            continue
        name, count = cells[0], cells[1].replace(",", "")
        if count.isdigit() and not name.isdigit():
            rows.append((name, int(count)))
    if not rows:
        raise ValidationError(f"{path}: no 'subject area, count' rows found")
    return rows


def from_scopus_csv(ctx: BuildContext, path: Path) -> dict:
    counts: dict[str, int] = {}
    for name, n in read_subject_csv(path):
        counts[name] = counts.get(name, 0) + n
    total = len(ctx.publications)
    items = [{"name": n, "count": c, "share": round(min(c / total, 1.0), 4)} for n, c in _ranked(counts, ctx.top_n)]
    return {
        "status": "ready",
        "title": TITLE,
        "method": "scopus_subject_areas",
        "items": items,
        "denominator": {"publications": total},
        "note": (
            "Scopus subject areas from Scopus's Analyze results export for the same search. "
            "Scopus puts each paper in every area its journal covers, so a paper can count more than once. "
            f"Shares are out of all {total} items in this year in review, every document type included."
        ),
    }


def build(ctx: BuildContext) -> dict:
    if not ctx.research:
        return {"status": "unavailable", "title": TITLE, "reason": "No research papers to group."}
    path = Path(ctx.config.get("subject_areas_csv") or DEFAULT_SUBJECT_CSV)
    if path.exists():
        return from_scopus_csv(ctx, path)
    return from_keywords(ctx)
