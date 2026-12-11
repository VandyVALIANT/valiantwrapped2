from pipeline.context import DEFAULT_CONFIG, BuildContext
from pipeline.features import top_cited
from pipeline.normalize import Publication

from test_pipeline import load, run


def pub(eid, title, cites, **kw):
    return Publication(eid=eid, title=title, year=2026, source_title="J", document_type="Article",
                       cited_by=cites, **kw)


def ctx(pubs, roster=None):
    return BuildContext(config=dict(DEFAULT_CONFIG), publications=pubs, roster=roster, columns=set())


def test_built_from_fixtures_counts_each_paper_once(fixtures, tmp_path):
    out, manifest = run(fixtures, tmp_path)
    data = load(out, "top_cited")
    assert data["status"] == "ready"
    assert manifest["features"]["top_cited"] == "ready"
    titles = [p["title"] for p in data["papers"]]
    assert titles[0] == "Synthetic paper one"
    assert titles.count("Synthetic paper one") == 1
    # Paper one is in both exports (10 and 12 cites): never summed to 22.
    assert data["papers"][0]["cited_by"] in (10, 12)
    # 2025 paper (50 cites) and the uncited paper three are not listed.
    assert "An old paper" not in titles
    assert "Synthetic paper three" not in titles
    assert data["cited_publications"] == len(data["papers"])
    assert data["denominator"] >= data["cited_publications"]


def test_top_n_order_and_limit():
    pubs = [pub(f"e{i}", f"Paper {i}", i) for i in range(1, 9)]
    data = top_cited.build(ctx(pubs))
    assert [p["cited_by"] for p in data["papers"]] == [8, 7, 6, 5, 4]
    assert [p["rank"] for p in data["papers"]] == [1, 2, 3, 4, 5]
    assert data["denominator"] == 8 and data["cited_publications"] == 8
    assert data["tied_beyond_cutoff"] == 0


def test_ties_share_rank_sort_by_title_and_flag_cutoff():
    pubs = [pub("a", "Zeta", 9), pub("b", "alpha", 9), pub("c", "Beta", 5), pub("d", "C", 5),
            pub("e", "D", 3), pub("f", "E", 3), pub("g", "F", 3)]
    data = top_cited.build(ctx(pubs))
    assert [p["title"] for p in data["papers"]] == ["alpha", "Zeta", "Beta", "C", "D"]
    assert [p["rank"] for p in data["papers"]] == [1, 1, 3, 3, 5]
    assert data["tied_beyond_cutoff"] == 2


def test_uncited_and_untitled_papers_skipped():
    pubs = [pub("a", "Cited", 2), pub("b", "Uncited", 0), pub("c", "", 40)]
    data = top_cited.build(ctx(pubs))
    assert [p["title"] for p in data["papers"]] == ["Cited"]
    assert data["denominator"] == 3 and data["cited_publications"] == 1


def test_empty_year_is_ready_with_no_papers():
    data = top_cited.build(ctx([]))
    assert data["status"] == "ready" and data["papers"] == []


def test_authors_shortened_and_members_only_with_roster():
    p = pub("a", "Many", 4, authors=["A A.", "B B.", "C C.", "D D."], member_ids=["1", "2"])
    data = top_cited.build(ctx([p]))
    row = data["papers"][0]
    assert row["authors"] == "A A.; B B.; C C. et al."
    assert row["member_count"] is None
    data = top_cited.build(ctx([p], roster=object()))
    assert data["papers"][0]["member_count"] == 2
