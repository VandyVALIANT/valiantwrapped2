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


def test_top_authors_ranked_by_papers_then_citations():
    out = run(PUBS)
    assert out["status"] == "ready"
    a = out["authors"]
    assert a["entries"][0] == {"rank": 1, "members": ["F1 L1"], "papers": 3, "citations": 6}
    assert a["entries"][1]["members"] == ["F2 L2"]
    assert a["entries"][2]["members"] == ["F3 L3"]  # 2 papers
    assert a["entries"][3]["members"] == ["F5 L5"]  # 1 paper, 2 citations beats F4
    assert a["publications"] == 5 and a["distinct"] == 5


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
    assert out["authors"]["entries"][0]["papers"] == 1
    assert out["duos"]["distinct"] == 1


def test_research_papers_only():
    out = run([pub("ed", ["1", "2", "3"], 9, doc_type="Editorial"), pub("a", ["1"])])
    assert out["authors"]["publications"] == 1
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
