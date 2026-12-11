import json
from datetime import datetime, timezone

from pipeline.build import build
from pipeline.context import DEFAULT_CONFIG, BuildContext
from pipeline.features import dynamic_duos
from pipeline.normalize import Publication
from pipeline.roster import Member, Roster

ROSTER = Roster([Member(str(i), f"F{i}", f"L{i}", [str(10_000_000 + i)]) for i in range(1, 9)])


def pub(eid, members, cited=0):
    return Publication(eid=eid, title=eid, year=2026, source_title="J", document_type="Article",
                       cited_by=cited, member_ids=list(members))


def run(pubs, roster=ROSTER, top_n=5):
    ctx = BuildContext(config={**DEFAULT_CONFIG, "top_n": top_n}, publications=pubs, roster=roster, columns=set())
    return dynamic_duos.build(ctx)


def test_counts_pairs_once_per_paper_and_ranks():
    out = run([
        pub("a", ["1", "2"], 5),
        pub("b", ["2", "1"], 1),
        pub("c", ["1", "2", "3"], 0),
        pub("d", ["3", "4"]),
        pub("e", ["5"]),  # single member: not a pair
    ])
    assert out["status"] == "ready"
    first = out["duos"][0]
    assert first == {"rank": 1, "members": ["F1 L1", "F2 L2"], "papers": 3, "citations": 6}
    assert out["multi_member_publications"] == 4
    assert out["distinct_pairs"] == 4  # 1-2, 1-3, 2-3, 3-4


def test_ties_broken_by_citations_then_name():
    out = run([pub("a", ["3", "4"], 2), pub("b", ["1", "2"], 9), pub("c", ["5", "6"], 2)])
    assert [d["members"][0] for d in out["duos"]] == ["F1 L1", "F3 L3", "F5 L5"]


def test_top_n_and_ties_beyond_cutoff():
    out = run([pub(str(i), [str(i), str(i + 1)]) for i in range(1, 8)], top_n=2)
    assert len(out["duos"]) == 2
    assert out["tied_beyond_cutoff"] == 5


def test_duplicate_member_ids_on_one_paper_ignored():
    out = run([pub("a", ["1", "1", "2"])])
    assert out["duos"][0]["papers"] == 1 and out["distinct_pairs"] == 1


def test_unavailable_without_roster_or_pairs():
    assert run([pub("a", ["1", "2"])], roster=None)["status"] == "unavailable"
    out = run([pub("a", ["1"])])
    assert out["status"] == "unavailable" and "two or more" in out["reason"]


def test_end_to_end_with_fixtures(fixtures, tmp_path):
    out = tmp_path / "data"
    build([fixtures / "export_a.csv", fixtures / "export_b.csv"], out,
          roster_path=fixtures / "roster.csv", config_path=None, export_date="2026-12-10",
          now=datetime(2026, 12, 11, tzinfo=timezone.utc))
    data = json.loads((out / "dynamic_duos.json").read_text())
    assert data["status"] == "ready"
    # Paper 0001 appears in both exports with 10 and 12 citations: counted once, never summed.
    assert data["duos"][0]["members"] == ["Alice Ada", "Bob Bell"]
    assert data["duos"][0]["papers"] == 1
    assert data["duos"][0]["citations"] in (10, 12)
    assert data["duos"][1]["members"] == ["Bob Bell", "Cara Cole"]
