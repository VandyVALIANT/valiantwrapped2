"""Top 5 journals.

Five journals (Source title, non-conference) with the most 2026 papers.

Stub: implemented in its own feature thread. Replace build() and add tests in tests/test_top_journals.py.
"""

from __future__ import annotations

from ..context import BuildContext

NAME = "top_journals"
TITLE = "Top 5 journals"


def build(ctx: BuildContext) -> dict:
    return {"status": "coming_soon", "title": TITLE}
