# VALIANT Wrapped 2.0

An interactive "year in review" of VALIANT's 2026 research, for the center as a whole.
It is a static site on GitHub Pages: a Python pipeline turns a Scopus export into
aggregate JSON, and the page in `site/` reads that JSON. No servers, no AI, no paid services.

## Layout

```
config.json          year, excluded document types, top-N size
pipeline/            Scopus CSV -> site/data/*.json (standard library only)
  ingest.py          read + check CSV files
  normalize.py       clean fields into Publication records
  doctypes.py        which document types count for which metric
  dedupe.py          one record per paper (EID, then DOI)
  roster.py          match authors to VALIANT members
  metrics.py         summary.json (headline numbers)
  facts.py           templated fun facts
  features/          one module per site section (top_cited, top_authors, ...)
  build.py           runs it all, writes site/data/ atomically
  validate.py        checks site/data/ before deploy
site/                the static page (HTML, CSS, ES modules, ECharts from CDN)
  data/              generated JSON, the only data committed
  js/sections/       one renderer per section
  js/story.js        slide order, chapters, the lines and clues that link slides
  js/motion.js       entrance animations that play once per slide (off with reduced motion)
  js/interludes.js   interactive transition pages between slides
  js/stats.js        anonymous visit counts (GoatCounter)
  js/world.js        world outline for the conference map (generated, Natural Earth data)
tests/               pytest, synthetic fixtures only
data/raw/            local, gitignored: Scopus export + roster go here
```

## Refreshing the data

1. In Scopus, export the 2026 publications of VALIANT members as CSV with all fields
   (citation, bibliographical incl. affiliations, abstract and keywords, funding).
2. Put the CSV(s) and the roster in `data/raw/` (never commit them).
   Optional, for official subject areas: on the same Scopus search open "Analyze search results",
   export "Documents by subject area" as CSV and save it as `data/raw/scopus_subject_areas.csv`
   (or set `subject_areas_csv` in `config.json`). Without it, subject areas are grouped from keywords.
3. Build and check:
   ```
   python -m pipeline build --export data/raw/scopus_2026.csv --roster data/raw/roster.csv --export-date 2027-01-05
   python -m pytest -q
   ```
   Always pass `--export-date`: while the year is still running, the weekly pace divides by
   the weeks from January 1 to that date instead of 52.
4. Look at the warnings and the numbers in `site/data/summary.json`, then commit `site/data/`
   on a branch and open a pull request. Merging to `main` deploys the site.

If the build fails, `site/data/` is left exactly as it was.

## Document types

Errata and retractions are dropped. Everything else counts toward the totals, the type chart,
the weekly pace, citations so far and members who published. Most cited counts articles only
(Scopus type Article). Journals, subjects, open access, team size and top authors (with duos
and trios) count research papers only: articles, reviews, short surveys, conference papers,
books and chapters, so editorials, notes and letters are left out. Journals count journal research only;
conference venues count conference papers only.
The conference map places those papers by city using `pipeline/places.py`; the build warns about any city
missing from it, so add new ones there. "Most cited per paper" ranks members by citations per publication,
with a minimum number of papers (`MIN_PAPERS_PER_CITATION` in `pipeline/features/top_authors.py`). The rules live in `pipeline/doctypes.py` and
are listed on the site's methodology slide.

Each number appears once on the site. Fun facts (`pipeline/facts.py`) only use numbers no
other slide shows.

## Running the site locally

```
python -m http.server -d site 8000
```
Then open http://localhost:8000 (opening the file directly won't load the data).

## Visitor counts

`site/js/stats.js` counts visits and a few milestones (started, reached the band, played a song, reached the
end, downloaded or shared a card) with [GoatCounter](https://www.goatcounter.com). `SITE_CODE` there is the
first part of the dashboard address; if it is empty, nothing is counted or sent. Local previews are never counted.

- Links with `?utm_campaign=newsletter` show up under Campaigns on the dashboard.
- To leave out your own visits, open the live site once with `#toggle-goatcounter` at the end of the address,
  in each browser you use. Doing it again turns counting back on.

`site/js/vendor/count.js` is an unmodified copy of GoatCounter's script (ISC license), so the page loads no
third-party code for this.

## Roster format

CSV with `record_id, first_name, last_name, scopus, orcid`. `scopus` may hold several IDs
separated by `;`. Members without a Scopus ID can't be matched.

## Songs on the album slide

`site/audio/<genre_id>/tracks.json` maps song titles to audio files in the same folder, and
`site/js/player.js` adds a play button to each track that has one. Tracks without a song just
show no button. The songs were made
ahead of time with Google Gemini, and the note under the tracklist says so; nothing is generated
when the site is built or viewed. This repo is public, so don't commit music whose license bars
sharing the file itself (Pixabay's does).
To make a 30-second clip with even loudness and fades:

    ffmpeg -i song.mp3 -t 30 -map_metadata -1 -vn \
      -af "silenceremove=start_periods=1:start_threshold=-40dB,loudnorm=I=-16:TP=-1.5,afade=t=in:d=0.3,afade=t=out:st=27:d=3" \
      -ar 44100 -b:a 128k 02-porch-song.mp3
