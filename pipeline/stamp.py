"""Cache-bust the site's own CSS and JavaScript at deploy time.

GitHub Pages lets browsers cache files for about 10 minutes, and phones often keep ES modules
longer, so after a deploy people can see new data with old code. The deploy workflow runs
``python -m pipeline stamp --version <commit>`` on its checkout (never committed), which adds
``?v=<commit>`` to the stylesheet and script in index.html and to every relative ``.js`` import.
Every import of a module gets the same query, so each module still loads once.
"""

from __future__ import annotations

import re
from pathlib import Path

_IMPORT = re.compile(r'((?:\bfrom|\bimport)\s*\(?\s*")(\.{1,2}/[^"?]+\.js)(")')
_HTML = re.compile(r'((?:src|href)=")((?:js|css)/[^"?]+\.(?:js|css))(")')


def stamp_text(text: str, version: str, html: bool = False) -> str:
    rx = _HTML if html else _IMPORT
    return rx.sub(lambda m: f"{m.group(1)}{m.group(2)}?v={version}{m.group(3)}", text)


def stamp_site(site: Path, version: str) -> int:
    """Rewrite index.html and site/js/**/*.js in place. Returns the number of files changed."""
    if not re.fullmatch(r"[A-Za-z0-9._-]+", version):
        raise ValueError(f"bad version {version!r}")
    site = Path(site)
    changed = 0
    targets = [(site / "index.html", True)] + [(p, False) for p in sorted((site / "js").rglob("*.js"))]
    for path, html in targets:
        if not path.exists():
            continue
        old = path.read_text(encoding="utf-8")
        new = stamp_text(old, version, html)
        if new != old:
            path.write_text(new, encoding="utf-8")
            changed += 1
    return changed
