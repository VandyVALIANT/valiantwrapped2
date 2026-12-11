# Working on VALIANT Wrapped 2.0

Center-wide 2026 research year in review. Static site on GitHub Pages, fed by a Python pipeline.
Read README.md for layout and the refresh steps.

## Rules

- The repo is meant to be public. Never commit raw Scopus exports, the roster, or anything in
  `data/raw/`. Only aggregate JSON in `site/data/` is committed. CI fails if a CSV outside
  `tests/fixtures/` is tracked.
- Pipeline is standard-library Python (3.12+). Don't add pandas or other runtime deps without asking.
- Site is plain HTML/CSS/ES modules with ECharts from a CDN. No build step, no framework.
- No AI/LLM calls at build or run time. Text such as fun facts and the music personality
  comes from fixed templates filled with computed numbers.
- Count each paper once. Never sum citation counts across duplicate rows.
- Every metric states its denominator and what happens when a field is missing.
- No rankings of individual researchers, except the Top authors section (members, duos and
  trios), which Nick asked for.
- Work on a branch and open a pull request against `main`. Don't push to `main` directly.
- Run `python -m pytest -q` and `python -m pipeline validate` before pushing.

## Adding or finishing a feature

Each site section is a pair of files with the same name:
- `pipeline/features/<name>.py` with `NAME`, `TITLE`, and `build(ctx) -> dict`. Return
  `{"status": "ready", "title": ..., ...}`; `coming_soon` while unbuilt; `unavailable` with a
  `reason` when the export lacks the field.
- `site/js/sections/<name>.js` exporting `NAME` and `render(data, ctx)` returning a slide element.
- Tests in `tests/test_<name>.py` using the fixtures in `tests/fixtures/`.

A new feature also needs adding to `FEATURES` in `pipeline/features/__init__.py` and in
`site/js/app.js`. `ctx` gives `publications` (deduped, filtered to the year, with
`member_ids` from the roster), `roster`, `config`, `columns`, `warnings`.

After changing a feature, rebuild `site/data/` from the latest export and commit it with the code.

## Data

- The current export and roster live outside the repo (in the Claude project they are under
  `/mnt/project-files/data/raw/`). Copy them into `data/raw/` to build.
- Scopus CSV has `Year` but no month, and no subject area per paper.
