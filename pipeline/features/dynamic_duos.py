"""Dynamic duos.

Top 5 pairs of VALIANT members (roster matches only) who coauthored the most 2026 papers; ties broken by combined citations.

Stub: implemented in its own feature thread. Replace build() and add tests in tests/test_dynamic_duos.py.
"""

from __future__ import annotations

from ..context import BuildContext

NAME = "dynamic_duos"
TITLE = "Dynamic duos"


def build(ctx: BuildContext) -> dict:
    return {"status": "coming_soon", "title": TITLE}
