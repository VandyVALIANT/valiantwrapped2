from pipeline import doctypes
from pipeline.context import DEFAULT_CONFIG, BuildContext
from pipeline.features import music_personality, top_authors, top_cited, top_journals, top_subjects
from pipeline.metrics import summary
from pipeline.normalize import Publication


class FakeRoster:
    def __init__(self, ids):
        self.members = list(ids)
        self.with_scopus_id = len(ids)
        self.by_record_id = {i: type("M", (), {"display_name": i})() for i in ids}


def pub(eid, doc="Article", cited=0, source="Journal A", members=(), oa=False, authors=3):
    return Publication(eid=eid, title=f"Paper {eid}", year=2026, source_title=source, document_type=doc,
                       cited_by=cited, member_ids=list(members), open_access=["Gold"] if oa else [],
                       author_ids=[str(i) for i in range(authors)])


def ctx(pubs, export_date=None, roster=None):
    return BuildContext(config=dict(DEFAULT_CONFIG), publications=pubs, roster=roster,
                        columns={"Source title", "Open Access"}, export_date=export_date)


def test_kinds():
    assert doctypes.kind("Article") == "journal" and doctypes.kind("review") == "journal"
    assert doctypes.kind("Conference paper") == "conference"
    assert doctypes.kind("Book chapter") == "book"
    for t in ["Editorial", "Note", "Letter", "Conference review", "Erratum", ""]:
        assert not doctypes.is_research(t), t


def test_weeks_covered_uses_export_date_within_year():
    assert ctx([], export_date="2026-12-11").weeks_covered == round(345 / 7, 2)
    assert ctx([], export_date="2027-01-05").weeks_covered == 52.0
    assert ctx([]).weeks_covered == 52.0
    assert ctx([], export_date="not a date").weeks_covered == 52.0


def test_top_cited_counts_articles_only():
    pubs = [pub("ed", "Editorial", cited=99), pub("a", cited=5), pub("l", "Letter", cited=50),
            pub("r", "Review", cited=80), pub("c", "Conference paper", cited=70), pub("b", " article ", cited=4)]
    data = top_cited.build(ctx(pubs))
    assert [p["title"] for p in data["papers"]] == ["Paper a", "Paper b"]
    assert data["denominator"] == 2 and data["left_out_other_types"] == 4


def test_editorials_left_out_of_journals_and_conference_reviews_of_conferences():
    pubs = [pub(f"e{i}", "Editorial", source="Editorial Journal") for i in range(5)]
    pubs += [pub("a", source="Journal A"), pub("r", "Review", source="Journal A"),
             pub("c", "Conference paper", source="Proc"), pub("cr", "Conference review", source="Proc")]
    data = top_journals.build(ctx(pubs))
    assert [(v["name"], v["papers"]) for v in data["journals"]["items"]] == [("Journal A", 2)]
    assert [(v["name"], v["papers"]) for v in data["conferences"]["items"]] == [("Proc", 1)]


def test_subject_keywords_use_research_papers():
    pubs = [pub("a"), pub("ed", "Editorial")]
    pubs[0].title = "Deep learning for MRI"
    pubs[1].title = "Deep learning editorial"
    data = top_subjects.from_keywords(ctx(pubs))
    assert data["denominator"]["publications"] == 1


def test_duos_count_research_papers_only():
    roster = FakeRoster(["x", "y"])
    pubs = [pub("ed", "Editorial", members=("x", "y")), pub("a", members=("x", "y"))]
    data = top_authors.build(ctx(pubs, roster=roster))
    assert data["duos"]["entries"][0]["papers"] == 1 and data["duos"]["publications"] == 1


def test_summary_splits_totals_and_research_metrics():
    pubs = [pub("a", oa=True, authors=10), pub("b", authors=10), pub("ed", "Editorial", oa=True, authors=1)]
    s = summary(ctx(pubs, export_date="2026-01-14"))
    assert s["publications"] == 3 and s["research_publications"] == 2
    assert s["open_access"]["count"] == 1 and s["open_access"]["of"] == 2
    assert s["authors_per_paper"]["median"] == 10 and s["authors_per_paper"]["solo"] == 0
    assert s["pace"]["weeks"] == 2 and s["pace"]["per_week"] == 1.5
    assert [r["n"] for r in s["counting_rules"]][:2] == [3, 2]


def test_music_tempo_uses_weeks_covered_and_bio_has_no_counts():
    pubs = [pub(str(i)) for i in range(70)]
    data = music_personality.build(ctx(pubs, export_date="2026-01-14"))
    tempo = next(t for t in data["traits"] if t["id"] == "tempo")
    assert tempo["value"] == 35.0 and "2 weeks" in tempo["detail"]
    assert "70" not in data["bio"]
