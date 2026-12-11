"""VALIANT's music personality.

Rule-based genre, artist name and bio for the center from the year's metrics. No runtime AI.

Stub: implemented in its own feature thread. Replace build() and add tests in tests/test_music_personality.py.
"""

from __future__ import annotations

from ..context import BuildContext

NAME = "music_personality"
TITLE = "VALIANT's music personality"


def build(ctx: BuildContext) -> dict:
    return {"status": "coming_soon", "title": TITLE}
