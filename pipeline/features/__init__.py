"""Feature modules. Each one writes site/data/<name>.json for one section of the site.

Contract for a feature module:
    NAME  = "<file stem>"           # output file site/data/<NAME>.json
    TITLE = "Section title"
    def build(ctx: BuildContext) -> dict
        Return {"status": "ready", "title": TITLE, ...section data...}
        or     {"status": "coming_soon", "title": TITLE} while unimplemented,
        or     {"status": "unavailable", "title": TITLE, "reason": "..."} when the export lacks the data.

The site renders site/js/sections/<NAME>.js for each feature listed in FEATURES.
"""

from . import dynamic_duos, music_personality, top_cited, top_journals, top_subjects

FEATURES = [top_cited, top_journals, top_subjects, dynamic_duos, music_personality]
