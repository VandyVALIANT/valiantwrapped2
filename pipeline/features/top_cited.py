"""Top 5 most cited papers.

Five most cited 2026 papers with a Google search button per title.

Stub: implemented in its own feature thread. Replace build() and add tests in tests/test_top_cited.py.
"""

from __future__ import annotations

from ..context import BuildContext

NAME = "top_cited"
TITLE = "Top 5 most cited papers"


def build(ctx: BuildContext) -> dict:
    return {"status": "coming_soon", "title": TITLE}
