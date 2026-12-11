import json
from datetime import datetime, timezone

from pipeline.build import build
from pipeline.context import BuildContext, DEFAULT_CONFIG
from pipeline.features import top_journals
from pipeline.normalize import Publication

NOW = datetime(2026, 12, 11, tzinfo=timezone.utc)


def pub(eid, source, doc_type="Article", cited=0):
    return Publication(eid=eid, title=f"Paper {eid}", year=2026, source_title=source,
                       document_type=doc_type, cited_by=cited)


def ctx(pubs, columns=("Source title",), top_n=5):
    config = dict(DEFAULT_CONFIG, top_n=top_n)
    return BuildContext(config=config, publications=pubs, roster=None, columns=set(columns))


def test_fixture_build(fixtures, tmp_path):
    out = tmp_path / "data"
    build([fixtures / "export_a.csv", fixtures / "export_b.csv"], out,
          roster_path=fixtures / "roster.csv", export_date="2026-12-10", now=NOW)
    data = json.loads((out / "top_journals.json").read_text())
    assert data["status"] == "ready"
    j = data["journals"]
    # Paper one (in both files) counts once; the 2025 paper and the erratum are left out.
    assert [(v["name"], v["papers"], v["rank"]) for v in j["items"]] == [
        ("Journal of Tests", 2, 1), ("Other Journal", 1, 2)]
    assert j["items"][0]["citations"] == 12  # max(10, 12) for the duplicate, plus 0; never 22
    assert j["papers"] == 3 and j["distinct"] == 2 and j["missing_source"] == 0
    assert j["items"][0]["share"] == round(2 / 3, 4)
    c = data["conferences"]
    assert [(v["name"], v["papers"]) for v in c["items"]] == [("Proc. Test Conf", 1)]


def test_conferences_and_books_kept_out_of_journals():
    pubs = [pub(f"c{i}", "Lecture Notes in Computer Science", "Conference paper") for i in range(5)]
    pubs += [pub("b1", "Some Book", "Book chapter"), pub("j1", "Journal A")]
    data = top_journals.build(ctx(pubs))
    assert [v["name"] for v in data["journals"]["items"]] == ["Journal A"]
    assert data["journals"]["papers"] == 1
    assert data["conferences"]["items"][0] == {
        "name": "Lecture Notes in Computer Science", "papers": 5, "citations": 0, "rank": 1, "share": 1.0}


def test_spelling_variants_grouped_and_common_spelling_shown():
    pubs = [pub("1", "Journal of X & Y"), pub("2", "journal of x and y"),
            pub("3", "Journal of X & Y"), pub("4", "The Journal of X and Y.")]
    items = top_journals.build(ctx(pubs))["journals"]["items"]
    assert len(items) == 1
    assert items[0]["name"] == "Journal of X & Y" and items[0]["papers"] == 4


def test_ties_share_rank_and_are_reported():
    pubs = [pub("a1", "A"), pub("a2", "A"), pub("b1", "B"), pub("c1", "C"), pub("d1", "D")]
    j = top_journals.build(ctx(pubs, top_n=2))["journals"]
    assert [(v["name"], v["rank"]) for v in j["items"]] == [("A", 1), ("B", 2)]
    assert j["tied_beyond"] == 2  # C and D also have 1 paper
    j = top_journals.build(ctx(pubs, top_n=4))["journals"]
    assert [v["rank"] for v in j["items"]] == [1, 2, 2, 2] and j["tied_beyond"] == 0


def test_missing_source_title_counted_not_ranked():
    pubs = [pub("1", "A"), pub("2", ""), pub("3", "  ")]
    j = top_journals.build(ctx(pubs))["journals"]
    assert j["missing_source"] == 2 and j["papers"] == 1
    assert j["items"][0]["share"] == 1.0


def test_unavailable_without_column_or_journals():
    data = top_journals.build(ctx([pub("1", "A")], columns=()))
    assert data["status"] == "unavailable" and data["reason"]
    data = top_journals.build(ctx([pub("1", "P", "Conference paper")]))
    assert data["status"] == "unavailable"
