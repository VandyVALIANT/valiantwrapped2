import re
from pathlib import Path

SITE_JS = Path(__file__).parent.parent / "site" / "js"


def test_no_function_is_stored_under_the_builtin_name_cue():
    """Safari 27 has a boolean `cue` on every element, so a function stored there is lost."""
    for path in SITE_JS.rglob("*.js"):
        assert not re.search(r"\.cue\b", path.read_text(encoding="utf-8")), path.name
