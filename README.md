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
  dedupe.py          one record per paper (EID, then DOI)
  roster.py          match authors to VALIANT members
  metrics.py         summary.json (headline numbers)
  facts.py           templated fun facts
  features/          one module per site section (top_cited, dynamic_duos, ...)
  build.py           runs it all, writes site/data/ atomically
  validate.py        checks site/data/ before deploy
site/                the static page (HTML, CSS, ES modules, ECharts from CDN)
  data/              generated JSON, the only data committed
  js/sections/       one renderer per section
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
4. Look at the warnings and the numbers in `site/data/summary.json`, then commit `site/data/`
   on a branch and open a pull request. Merging to `main` deploys the site.

If the build fails, `site/data/` is left exactly as it was.

## Running the site locally

```
python -m http.server -d site 8000
```
Then open http://localhost:8000 (opening the file directly won't load the data).

## Roster format

CSV with `record_id, first_name, last_name, scopus, orcid`. `scopus` may hold several IDs
separated by `;`. Members without a Scopus ID can't be matched.
