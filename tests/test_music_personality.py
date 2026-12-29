import json

from pipeline.context import DEFAULT_CONFIG, BuildContext
from pipeline.features import music_personality as mp
from pipeline.normalize import Publication

from test_pipeline import load, run

COLUMNS = {"Open Access", "Author Keywords"}


def pub(i, *, authors=3, cited=0, oa=False, doc="Article", venue=None, members=(), keywords=()):
    return Publication(
        eid=f"e{i}", title=f"Paper {i}", year=2026, source_title=venue or f"Journal {i}",
        document_type=doc, cited_by=cited, open_access=["Gold Open Access"] if oa else [],
        author_ids=[str(1000 + a) for a in range(authors)], member_ids=list(members),
        author_keywords=list(keywords),
    )


def ctx(pubs, columns=COLUMNS, roster=object()):
    return BuildContext(config=dict(DEFAULT_CONFIG), publications=pubs, roster=roster, columns=set(columns))


def test_fixture_build_is_ready_and_json_safe(fixtures, tmp_path):
    out, manifest = run(fixtures, tmp_path)
    data = load(out, "music_personality")
    assert manifest["features"]["music_personality"] == "ready"
    assert data["genre"] in {g["genre"] for g in mp.GENRES}
    assert data["artist"] and data["bio"].startswith(data["artist"])
    assert "{" not in data["bio"] + data["artist"]  # every template field filled
    # 4 unique 2026 papers after dedupe and exclusions.
    assert data["denominator"].startswith("4 unique")
    assert all(0 <= t["score"] <= 1 for t in data["traits"])
    json.dumps(data)


def test_traits_state_denominators():
    pubs = [pub(1, oa=True, cited=2), pub(2), pub(3, doc="Conference paper"), pub(4, oa=True)]
    traits = {t["id"]: t for t in mp.compute_traits(ctx(pubs))[0]}
    assert traits["openness"]["value"] == 0.5 and "2 of 4" in traits["openness"]["detail"]
    assert traits["buzz"]["value"] == 0.25
    assert traits["stage"]["value"] == 0.25 and traits["stage"]["score"] == 0.5
    assert traits["range"]["score"] == 1.0  # every paper in a new venue


def test_missing_fields_drop_traits_with_reason():
    pubs = [pub(1, authors=0), pub(2, authors=0)]
    data = mp.build(ctx(pubs, columns=set(), roster=None))
    assert data["status"] == "ready"
    ids = {t["id"] for t in data["traits"]}
    gone = {m["id"] for m in data["unavailable_traits"]}
    assert {"openness", "harmony", "ensemble"} <= gone and not ids & gone
    assert all(m["reason"] for m in data["unavailable_traits"])
    assert "{" not in data["bio"]


def test_no_publications_is_unavailable():
    data = mp.build(ctx([]))
    assert data["status"] == "unavailable" and data["reason"]


def test_genres_follow_the_data():
    conference_heavy = [pub(i, doc="Conference paper", cited=5, authors=4) for i in range(300)]
    assert mp.build(ctx(conference_heavy))["genre_id"] == "festival_electronic"

    big_teams = [pub(i, authors=40, venue="Same Journal", members=("a", "b")) for i in range(300)]
    assert mp.build(ctx(big_teams))["genre_id"] == "symphonic"

    quiet = [pub(i, authors=2, venue="Same Journal") for i in range(10)]
    assert mp.build(ctx(quiet))["genre_id"] == "lofi"


def test_album_tracks_follow_keywords_once_per_paper():
    pubs = [
        pub(1, keywords=["machine learning", "Machine Learning", "MRI"]),
        pub(2, keywords=["MRI"]),
        pub(3, keywords=["machine learning"]),
        pub(4, keywords=["MRI"]),
    ]
    data = mp.build(ctx(pubs))
    album = data["album"]
    genre = next(g for g in mp.GENRES if g["id"] == data["genre_id"])
    assert album["title"] == genre["album"] and album["keyword"] == "MRI" and album["papers"] == 3
    assert [(t["number"], t["title"], t["keyword"], t["papers"]) for t in album["tracks"]] == [
        (1, genre["album"], "MRI", 3), (2, genre["songs"][0], "Machine Learning", 2)]
    assert album["with_keywords"] == 4 and "2 most used" in album["note"]


def test_every_genre_has_an_album_and_enough_song_titles():
    for g in mp.GENRES:
        assert g["album"] and 0 < len(g["songs"]) < mp.TRACKS
        assert len({g["album"], *g["songs"]}) == len(g["songs"]) + 1


def test_tracklist_caps_at_the_song_titles_and_ties_are_alphabetical():
    pubs = [pub(i, keywords=[f"topic {chr(97 + k)}" for k in range(15)]) for i in range(3)]
    data = mp.build(ctx(pubs))
    tracks = data["album"]["tracks"]
    genre = next(g for g in mp.GENRES if g["id"] == data["genre_id"])
    assert len(tracks) == len(genre["songs"]) + 1 <= mp.TRACKS
    assert [t["keyword"] for t in tracks[:2]] == ["Topic A", "Topic B"]
    assert len({t["title"] for t in tracks}) == len(tracks)


def test_no_keywords_means_no_album():
    assert "album" not in mp.build(ctx([pub(1), pub(2)]))


def test_build_is_deterministic():
    pubs = [pub(i, cited=i % 3, oa=i % 2 == 0) for i in range(20)]
    assert mp.build(ctx(pubs)) == mp.build(ctx(pubs))


def test_full_year_volume_does_not_max_out_tempo():
    traits = {t["id"]: t for t in mp.compute_traits(ctx([pub(i) for i in range(485)]))[0]}
    assert 0.5 < traits["tempo"]["score"] < 0.75
    assert mp.build(ctx([pub(i) for i in range(485)]))["bpm"] == 153


def test_band_names_leave_out_the_center_name():
    for g in mp.GENRES:
        assert "{center}" not in g["artist"] and "VALIANT" not in g["artist"]


def test_every_genre_has_a_cover():
    from pathlib import Path
    covers = Path(__file__).parent.parent / "site" / "img" / "bands"
    for g in mp.GENRES:
        svg = (covers / f"{g['id']}.svg").read_text(encoding="utf-8")
        assert svg.lstrip().startswith("<svg") and "<title" in svg


def test_every_track_has_a_blurb_naming_its_keyword():
    pubs = [pub(i, keywords=[f"topic {chr(97 + k)}" for k in range(15)]) for i in range(2)]
    for g in mp.GENRES:
        if "blurbs" in g:
            assert len(g["blurbs"]) == len(g["songs"]) + 1
    for t in mp.build(ctx(pubs))["album"]["tracks"]:
        assert t["keyword"].lower() in t["blurb"].lower() and "{" not in t["blurb"]


def test_track_plays_sum_citations_once_per_paper():
    pubs = [pub(1, cited=5, keywords=["MRI", "mri"]), pub(2, cited=3, keywords=["MRI"]), pub(3, cited=9)]
    track = mp.build(ctx(pubs))["album"]["tracks"][0]
    assert (track["keyword"], track["papers"], track["plays"]) == ("MRI", 2, 8)


def test_track_titles_keep_the_most_used_spelling():
    pubs = [pub(1, keywords=["fMRI"]), pub(2, keywords=["fMRI"]), pub(3, keywords=["fmri"])]
    assert mp.build(ctx(pubs))["album"]["tracks"][0]["keyword"] == "fMRI"


def test_artist_portraits_belong_to_known_genres():
    from pathlib import Path
    covers = Path(__file__).parent.parent / "site" / "img" / "bands"
    ids = {g["id"] for g in mp.GENRES}
    portraits = sorted([*covers.glob("*-artist.*"), *covers.glob("*-album.*")])
    assert portraits, "expected at least one band photo"
    for f in portraits:
        assert f.suffix == ".jpg" and f.stem.rsplit("-", 1)[0] in ids
        assert f.stat().st_size < 300_000  # keep the page light


def test_mid_sentence_keywords():
    assert mp._mid_sentence("Tractography") == "tractography"
    assert mp._mid_sentence("Diffusion MRI") == "diffusion MRI"
    assert mp._mid_sentence("Alzheimer's Disease") == "Alzheimer's disease"
    assert mp._mid_sentence("fMRI") == "fMRI"


def test_songs_belong_to_the_album_and_exist():
    import json
    from pathlib import Path
    audio = Path(__file__).parent.parent / "site" / "audio"
    for g in mp.GENRES:
        folder = audio / g["id"]
        if not folder.exists():
            continue
        songs = json.loads((folder / "tracks.json").read_text(encoding="utf-8"))
        assert {s["title"] for s in songs} <= {g["album"], *g["songs"]}
        assert {s["file"] for s in songs} == {f.name for f in folder.glob("*.mp3")}


def test_every_genre_has_a_backstory_without_numbers_or_the_center_name():
    for g in mp.GENRES:
        assert len(g["backstory"].split()) >= 30, g["id"]
        assert "VALIANT" not in g["backstory"] and not any(c.isdigit() or c == "{" for c in g["backstory"])
