import json
from datetime import datetime, timezone

from pipeline.build import build
from pipeline.context import DEFAULT_CONFIG, BuildContext
from pipeline.features import top_authors
from pipeline.normalize import Publication
from pipeline.roster import Member, Roster

ROSTER = Roster([Member(str(i), f"F{i}", f"L{i}", [str(10_000_000 + i)]) for i in range(1, 10)])


def pub(eid, members, cited=0, doc_type="Article"):
    return Publication(eid=eid, title=eid, year=2026, source_title="J", document_type=doc_type,
                       cited_by=cited, member_ids=list(members))


def run(pubs, roster=ROSTER, top_n=5):
    ctx = BuildContext(config={**DEFAULT_CONFIG, "top_n": top_n}, publications=pubs, roster=roster, columns=set())
    return top_authors.build(ctx)


PUBS = [
    pub("a", ["1", "2"], 5),
    pub("b", ["2", "1"], 1),
    pub("c", ["1", "2", "3"], 0),
    pub("d", ["3", "4"]),
    pub("e", ["5"], 2),
]


def test_top_publishers_ranked_by_papers_then_citations():
    out = run(PUBS)
    assert out["status"] == "ready"
    a = out["publishers"]
    assert a["entries"][0] == {"rank": 1, "members": ["F1 L1"], "papers": 3, "citations": 6}
    assert a["entries"][1]["members"] == ["F2 L2"]
    assert a["entries"][2]["members"] == ["F3 L3"]  # 2 papers
    assert a["entries"][3]["members"] == ["F5 L5"]  # 1 paper, 2 citations beats F4
    assert a["publications"] == 5 and a["distinct"] == 5


def test_cited_ranked_by_citations_per_paper_with_a_minimum():
    pubs = [pub(f"a{i}", ["1"], 2) for i in range(10)]  # 20 citations, 2 per paper
    pubs += [pub(f"b{i}", ["2"], 3) for i in range(5)]  # 15 citations, 3 per paper
    pubs += [pub("c", ["3"], 90)]  # one big paper: below the minimum, so not ranked
    pubs += [pub(f"d{i}", ["4"]) for i in range(6)]  # never cited, not listed
    c = run(pubs)["cited"]
    assert c["entries"] == [
        {"rank": 1, "members": ["F2 L2"], "papers": 5, "citations": 15, "per_paper": 3.0},
        {"rank": 2, "members": ["F1 L1"], "papers": 10, "citations": 20, "per_paper": 2.0},
    ]
    assert c["min_papers"] == 5 and c["publications"] == 22


def test_cited_ties_go_to_more_papers_and_are_reported_at_cutoff():
    pubs = [pub(f"{m}-{i}", [str(m)], 3) for m in range(1, 5) for i in range(6 if m == 4 else 5)]
    c = run(pubs, top_n=2)["cited"]
    assert [e["members"][0] for e in c["entries"]] == ["F4 L4", "F1 L1"]
    assert c["tied_beyond_cutoff"] == 2  # F2 and F3 match F1


def test_duos_count_pairs_once_per_paper():
    d = run(PUBS)["duos"]
    assert d["entries"][0] == {"rank": 1, "members": ["F1 L1", "F2 L2"], "papers": 3, "citations": 6}
    assert d["publications"] == 4
    assert d["distinct"] == 4  # 1-2, 1-3, 2-3, 3-4


def test_trios_need_three_members_on_one_paper():
    t = run(PUBS + [pub("f", ["1", "2", "3", "4"], 4)])["trios"]
    assert t["publications"] == 2
    assert t["distinct"] == 4  # 123 from c and f; 124, 134, 234 from f
    assert t["entries"][0] == {"rank": 1, "members": ["F1 L1", "F2 L2", "F3 L3"], "papers": 2, "citations": 4}


def test_empty_trios_still_ready():
    out = run([pub("a", ["1", "2"])])
    assert out["status"] == "ready"
    assert out["trios"]["entries"] == [] and out["trios"]["publications"] == 0


def test_ties_beyond_cutoff_reported():
    out = run([pub(str(i), [str(i), str(i + 1)]) for i in range(1, 8)], top_n=2)
    assert len(out["duos"]["entries"]) == 2
    assert out["duos"]["tied_beyond_cutoff"] == 5


def test_duplicate_member_ids_on_one_paper_ignored():
    out = run([pub("a", ["1", "1", "2"])])
    assert out["publishers"]["entries"][0]["papers"] == 1
    assert out["duos"]["distinct"] == 1


def test_research_papers_only():
    out = run([pub("ed", ["1", "2", "3"], 9, doc_type="Editorial"), pub("a", ["1"])])
    assert out["publishers"]["publications"] == 1
    assert out["cited"]["entries"] == []  # the editorial's citations don't count
    assert out["duos"]["entries"] == [] and out["trios"]["entries"] == []


def test_unavailable_without_roster_or_members():
    assert run([pub("a", ["1", "2"])], roster=None)["status"] == "unavailable"
    assert run([pub("a", [])])["status"] == "unavailable"


def test_end_to_end_with_fixtures(fixtures, tmp_path):
    out = tmp_path / "data"
    build([fixtures / "export_a.csv", fixtures / "export_b.csv"], out,
          roster_path=fixtures / "roster.csv", config_path=None, export_date="2026-12-10",
          now=datetime(2026, 12, 11, tzinfo=timezone.utc))
    data = json.loads((out / "top_authors.json").read_text())
    assert data["status"] == "ready"
    duos = data["duos"]["entries"]
    # Paper 0001 appears in both exports with 10 and 12 citations: counted once, never summed.
    assert duos[0]["members"] == ["Alice Ada", "Bob Bell"]
    assert duos[0]["papers"] == 1 and duos[0]["citations"] in (10, 12)


def test_network_nodes_and_weighted_edges():
    net = run(PUBS)["network"]
    names = [n["name"] for n in net["nodes"]]
    # F5 only published alone: counted as solo, not drawn.
    assert "F5 L5" not in names and net["solo_members"] == 1 and net["members_with_papers"] == 5
    # Most connected first: F3 works with F1, F2 and F4.
    assert net["nodes"][0] == {"name": "F3 L3", "papers": 2, "collaborators": 3}
    i1, i2 = names.index("F1 L1"), names.index("F2 L2")
    assert net["edges"][0] == [min(i1, i2), max(i1, i2), 3]
    assert len(net["edges"]) == 4
    assert sum(e[2] for e in net["edges"]) == 6  # 3 (1-2) + 1 (1-3) + 1 (2-3) + 1 (3-4)


def test_teamwork_counts_multi_member_papers():
    t = run(PUBS + [pub("f", ["1", "2", "3", "4", "6"], 4), pub("ed", ["1", "2"], doc_type="Editorial")])["teamwork"]
    assert t["publications"] == 6  # the editorial is not research
    assert t["multi_member"] == 5 and t["share"] == round(5 / 6, 3)
    assert t["by_members"] == [
        {"members": "1", "papers": 1}, {"members": "2", "papers": 3}, {"members": "3", "papers": 1},
        {"members": "4", "papers": 0}, {"members": "5+", "papers": 1},
    ]
    assert t["median_members"] == 2  # 2, 2, 2, 3, 5
    assert t["record"]["members"] == 5 and t["record"]["title"] == "f"
    # Pairs: 1-2, 1-3, 2-3, 3-4 plus f's 1-4, 1-6, 2-4, 2-6, 3-6, 4-6.
    assert t["distinct_pairs"] == 10


def test_teamwork_without_multi_member_papers():
    t = run([pub("a", ["1"])])["teamwork"]
    assert t["multi_member"] == 0 and t["record"] is None and t["median_members"] is None
