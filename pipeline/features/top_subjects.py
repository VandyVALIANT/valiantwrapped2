"""Top 5 subject areas.

Five subject areas with the most papers (needs a Scopus Analyze results export, or keyword grouping as fallback).

Stub: implemented in its own feature thread. Replace build() and add tests in tests/test_top_subjects.py.
"""

from __future__ import annotations

from ..context import BuildContext

NAME = "top_subjects"
TITLE = "Top 5 subject areas"


def build(ctx: BuildContext) -> dict:
    return {"status": "coming_soon", "title": TITLE}
