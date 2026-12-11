"""Which Scopus document types count for which metric.

Every 2026 item left after errata and retractions are dropped counts toward the totals
("all output"). Metrics about research quality, reach or topic only look at research papers.

Groups (Scopus "Document Type", compared case-insensitively):
- Research papers: articles, reviews, short surveys, data papers, conference papers, books
  and book chapters. These are the peer-reviewed or book-length research output.
- Journal research: the research types published in journals (articles, reviews, short
  surveys, data papers). Used for the journal ranking.
- Articles: Scopus "Article" only. Used for the most cited list, which Nick limited to
  articles (12-11), so reviews and conference papers don't appear there.
- Conference papers: "Conference paper" only. A Scopus "Conference review" is the summary
  record of a whole proceedings volume, not a paper by us, so it is not research.
- Everything else (editorials, notes, letters, conference reviews, errata that slip
  through, blank or unknown types) is short-form output: counted in the totals, the
  document type chart, the weekly pace, citations and collaboration counts, but not in
  the research metrics.
"""

from __future__ import annotations

JOURNAL_RESEARCH_TYPES = {"article", "review", "short survey", "data paper"}
CONFERENCE_PAPER_TYPES = {"conference paper"}
BOOK_TYPES = {"book", "book chapter"}
ARTICLE_TYPES = {"article"}
RESEARCH_TYPES = JOURNAL_RESEARCH_TYPES | CONFERENCE_PAPER_TYPES | BOOK_TYPES

# Plain-language labels used on the site's methodology slide.
RESEARCH_LABEL = "articles, reviews, short surveys, conference papers, books and book chapters"
SHORT_FORM_LABEL = "editorials, notes and letters"


def kind(document_type: str) -> str:
    t = (document_type or "").strip().lower()
    if t in JOURNAL_RESEARCH_TYPES:
        return "journal"
    if t in CONFERENCE_PAPER_TYPES:
        return "conference"
    if t in BOOK_TYPES:
        return "book"
    return "short_form"


def is_article(document_type: str) -> bool:
    return (document_type or "").strip().lower() in ARTICLE_TYPES


def is_research(document_type: str) -> bool:
    return kind(document_type) != "short_form"
