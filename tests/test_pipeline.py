import json
import shutil
from datetime import datetime, timezone

import pytest

from pipeline.build import build
from pipeline.dedupe import dedupe
from pipeline.ingest import ValidationError, read_export
from pipeline.normalize import normalize_doi, parse_row
from pipeline.roster import load_roster
from pipeline.validate import validate_data_dir

NOW = datetime(2026, 12, 11, tzinfo=timezone.utc)


def run(fixtures, tmp_path, files=("export_a.csv", "export_b.csv"), roster=True):
    out = tmp_path / "site" / "data"
    manifest = build(
        [fixtures / f for f in files],
        out,
        roster_path=fixtures / "roster.csv" if roster else None,
        config_path=None,
        export_date="2026-12-10",
        now=NOW,
    )
    return out, manifest


def load(out, name):
    return json.loads((out / f"{name}.json").read_text())


def test_normalize_doi():
    assert normalize_doi("https://doi.org/10.1000/ABC") == "10.1000/abc"
    assert normalize_doi("doi: 10.1/X.") == "10.1/x"
    assert normalize_doi("") == ""


def test_missing_required_column_blocks(tmp_path):
    bad = tmp_path / "bad.csv"
    bad.write_text("Title,Year\nX,2026\n")
    with pytest.raises(ValidationError, match="missing required columns"):
        read_export([bad])


def test_non_csv_rejected(tmp_path):
    bad = tmp_path / "x.xlsx"
    bad.write_text("nope")
    with pytest.raises(ValidationError):
        read_export([bad])


def test_dedupe_by_eid_then_doi_never_sums_citations(fixtures):
    batch = read_export([fixtures / "export_a.csv", fixtures / "export_b.csv"])
    unique, report = dedupe([parse_row(r) for r in batch.rows])
    eids = [p.eid for p in unique]
    assert eids.count("2-s2.0-0001") == 1
    assert "2-s2.0-0099" not in eids  # same DOI as 0002
    assert report.duplicate_eids == 1 and report.duplicate_dois == 1
    one = next(p for p in unique if p.eid == "2-s2.0-0001")
    assert one.cited_by == 12  # higher of 10 and 12, not 22


def test_roster_multiple_ids_and_blank(fixtures):
    roster = load_roster(fixtures / "roster.csv")
    assert roster.by_scopus_id["33330000"].last_name == "Cole"
    assert roster.with_scopus_id == 3


def test_build_summary_counts(fixtures, tmp_path):
    out, manifest = run(fixtures, tmp_path)
    s = load(out, "summary")
    # 0001, 0002, 0003, 0006 (0004 is 2025, 0005 is an erratum, 0099 is a DOI duplicate)
    assert s["publications"] == 4
    assert s["citations"]["total"] == 12 + 3 + 0 + 7
    assert s["venue_mix"]["conference"] == 1
    assert s["open_access"]["count"] == 2
    assert s["members"]["multi_member_publications"] == 2  # 0001 (Ada+Bell), 0003 (Cole+Bell)
    assert s["members"]["active"] == 3  # Dan has no Scopus ID, so 0006 only matches Cole
    assert manifest["counts"]["publications"] == 4
    assert manifest["source"]["export_date"] == "2026-12-10"


def test_outputs_contain_no_roster_ids_or_names(fixtures, tmp_path):
    out, _ = run(fixtures, tmp_path)
    blob = "".join(p.read_text() for p in out.glob("*.json"))
    assert "33330000" not in blob  # roster-only Scopus ID never published


def test_without_roster(fixtures, tmp_path):
    out, manifest = run(fixtures, tmp_path, roster=False)
    assert "members" not in load(out, "summary")
    assert any("No roster" in w for w in manifest["warnings"])


def test_feature_stubs_written(fixtures, tmp_path):
    out, manifest = run(fixtures, tmp_path)
    for name in ["top_cited", "top_journals", "top_subjects", "top_authors", "music_personality"]:
        assert load(out, name)["status"] in {"ready", "coming_soon", "unavailable"}
        assert name in manifest["features"]


def test_facts_are_templated(fixtures, tmp_path):
    out, _ = run(fixtures, tmp_path)
    texts = [f["text"] for f in load(out, "facts")["facts"]]
    assert "The longest author list VALIANT members appeared on this year had 3 names." in texts
    # Only the two team-size facts remain (the "Did you know?" list was removed).
    assert {f["id"] for f in load(out, "facts")["facts"]} == {"biggest_team", "solo"}


def test_team_size_facts_carry_paper_titles(fixtures, tmp_path):
    out, _ = run(fixtures, tmp_path)
    facts = {f["id"]: f for f in load(out, "facts")["facts"]}
    for key in ("biggest_team", "solo"):
        assert facts[key]["papers"] and all(p["title"] for p in facts[key]["papers"])
    assert facts["biggest_team"]["value"] == 3 and facts["solo"]["value"] == 1
    assert facts["biggest_team"]["label"] and facts["solo"]["label"]
    big = facts["biggest_team"]["papers"][0]
    assert "collaborated on the study" in big["before"] and "lead" not in big["before"] + big["after"]
    solo = facts["solo"]["papers"][0]
    assert solo["before"].startswith(solo["author"]) and "2026" in solo["after"]
    assert "cited" not in solo["after"]


def test_facts_do_not_repeat_headline_numbers(fixtures, tmp_path):
    out, _ = run(fixtures, tmp_path)
    ids = {f["id"] for f in load(out, "facts")["facts"]}
    # Shown on the headline slides or their own feature slides instead.
    assert not ids & {"total", "weekly", "citations", "open_access", "venues", "teamwork", "conference"}


def test_validate_detects_tampering(fixtures, tmp_path):
    out, _ = run(fixtures, tmp_path)
    validate_data_dir(out)
    (out / "summary.json").write_text("{}")
    with pytest.raises(ValidationError):
        validate_data_dir(out)


def test_failed_build_keeps_published_data(fixtures, tmp_path):
    out, _ = run(fixtures, tmp_path)
    before = {p.name: p.read_text() for p in out.iterdir()}
    bad = tmp_path / "bad.csv"
    bad.write_text("Title,Year\nX,2026\n")
    with pytest.raises(ValidationError):
        build([bad], out, now=NOW)
    assert {p.name: p.read_text() for p in out.iterdir()} == before
    assert not list(out.parent.glob(".data-staging-*"))


def test_no_publications_for_year_blocks(fixtures, tmp_path):
    cfg = tmp_path / "config.json"
    cfg.write_text('{"year": 2030}')
    with pytest.raises(ValidationError, match="no 2030 publications"):
        build([fixtures / "export_a.csv"], tmp_path / "data", config_path=cfg, now=NOW)


def test_conference_month():
    from pipeline.metrics import conference_month
    assert conference_month("17 February 2026 through 19 February 2026") == "February 2026"
    assert conference_month("") == ""
