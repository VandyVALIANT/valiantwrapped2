import json
from datetime import datetime, timezone

import pytest

from pipeline.build import build
from pipeline.context import BuildContext, load_config
from pipeline.features import top_subjects
from pipeline.ingest import ValidationError
from pipeline.normalize import Publication


def pub(eid, title="", source="", author_kw=(), index_kw=()):
    return Publication(eid=eid, title=title, year=2026, source_title=source, document_type="Article",
                       cited_by=0, author_keywords=list(author_kw), index_keywords=list(index_kw))


def ctx(pubs, **config):
    cfg = load_config(None)
    cfg["subject_areas_csv"] = "does/not/exist.csv"
    cfg.update(config)
    return BuildContext(config=cfg, publications=pubs, roster=None, columns=set())


PUBS = [
    pub("1", "Deep learning for brain MRI segmentation", "Medical Image Analysis", ["deep learning"], ["human", "brain"]),
    pub("2", "Lung cancer screening outcomes", "Chest", ["lung nodule"], ["human", "male"]),
    pub("3", "A hot Neptune around a young star", "Astronomy and Astrophysics", ["exoplanets"]),
    pub("4", "Untitled note", "Journal of Things"),  # nothing to match
    pub("5", "Alzheimer disease and white matter", "Alzheimer's and Dementia", [], ["human", "article"]),
]


def test_theme_matching_is_word_anchored():
    p = pub("x", "Neural networks for exoplanet detection")
    themes = top_subjects.themes_for(p)
    assert "Astronomy and space" in themes
    assert "Neuroscience and brain health" not in themes  # "neural network" is not neuroscience
    assert top_subjects.themes_for(pub("y", "Male and female adults", index_kw=["human", "article"])) == []


def test_keyword_fallback_counts_each_paper_once_per_theme():
    c = ctx(PUBS, top_n=10)
    out = top_subjects.build(c)
    assert out["status"] == "ready" and out["method"] == "keyword_groups"
    counts = {i["name"]: i["count"] for i in out["items"]}
    assert counts["Neuroscience and brain health"] == 2
    assert counts["Medical imaging"] == 1
    assert len(out["items"]) == 6
    assert len(top_subjects.build(ctx(PUBS))["items"]) == 5
    assert out["denominator"] == {"publications": 5, "matched": 4, "unmatched": 1, "without_keywords": 1}
    assert out["items"][0]["share"] == pytest.approx(2 / 5)
    assert any("matched no subject theme" in w for w in c.warnings)


def test_ranking_ties_are_alphabetical():
    out = top_subjects.build(ctx(PUBS, top_n=3))
    names = [i["name"] for i in out["items"]]
    assert names[0] == "Neuroscience and brain health"
    assert names[1:] == sorted(names[1:])


def test_scopus_subject_csv_preferred(fixtures):
    out = top_subjects.build(ctx(PUBS, subject_areas_csv=str(fixtures / "subject_areas.csv")))
    assert out["method"] == "scopus_subject_areas"
    assert [i["name"] for i in out["items"]] == [
        "Physics and Astronomy", "Medicine", "Computer Science", "Engineering", "Neuroscience"]
    assert out["items"][0]["count"] == 1200
    assert out["items"][0]["share"] == 1.0  # capped: Scopus counts can exceed our paper count


def test_bad_subject_csv_blocks(tmp_path):
    bad = tmp_path / "s.csv"
    bad.write_text("nothing,here\n")
    with pytest.raises(ValidationError):
        top_subjects.read_subject_csv(bad)


def test_no_publications_is_unavailable():
    assert top_subjects.build(ctx([]))["status"] == "unavailable"


def test_end_to_end_build(fixtures, tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)  # make sure no local data/raw subject CSV is picked up
    out = tmp_path / "data"
    manifest = build([fixtures / "export_a.csv", fixtures / "export_b.csv"], out,
                     roster_path=fixtures / "roster.csv", now=datetime(2026, 12, 11, tzinfo=timezone.utc))
    data = json.loads((out / "top_subjects.json").read_text())
    assert manifest["features"]["top_subjects"] == "ready"
    assert data["denominator"]["publications"] == manifest["counts"]["publications"]


def test_overlaps_count_each_paper_once_per_pair():
    top = ["A", "B", "C"]
    found = [["A", "B", "C"], ["A", "B"], ["A"], ["C", "Z"], ["Z"], []]
    o = top_subjects.overlaps(top, found)
    assert o["papers"] == 4 and o["multi"] == 2
    assert {(p["a"], p["b"]): p["count"] for p in o["pairs"]} == {("A", "B"): 2, ("A", "C"): 1, ("B", "C"): 1}
    assert o["pairs"][0] == {"a": "A", "b": "B", "count": 2}
    assert o["only"] == {"A": 1, "B": 0, "C": 1}  # "Z" is not a top theme, so paper 4 is C-only


def test_keyword_output_has_overlap_and_only_counts():
    out = top_subjects.build(ctx(PUBS, top_n=10))
    o = out["overlap"]
    assert o["papers"] == 4  # paper 4 matches nothing
    for item in out["items"]:
        shared = sum(p["count"] for p in o["pairs"] if item["name"] in (p["a"], p["b"]))
        assert item["only"] <= item["count"] <= item["only"] + shared
    assert "only" not in o


def test_scopus_csv_has_no_overlap(fixtures):
    out = top_subjects.build(ctx(PUBS, subject_areas_csv=str(fixtures / "subject_areas.csv")))
    assert "overlap" not in out
