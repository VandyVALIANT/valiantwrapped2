"""Command line: python -m pipeline build|validate ..."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .build import build
from .ingest import ValidationError
from .stamp import stamp_site
from .validate import validate_data_dir


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m pipeline")
    sub = ap.add_subparsers(dest="cmd", required=True)

    b = sub.add_parser("build", help="Build site/data/ from a Scopus export")
    b.add_argument("--export", nargs="+", required=True, type=Path, help="Scopus CSV file(s) of one export batch")
    b.add_argument("--roster", type=Path, help="Member roster CSV (private, never published)")
    b.add_argument("--config", type=Path, default=Path("config.json"))
    b.add_argument("--out", type=Path, default=Path("site/data"))
    b.add_argument("--export-date", help="Date the Scopus export was made, YYYY-MM-DD")

    s = sub.add_parser("stamp", help="Deploy only: add ?v=<version> to the site's CSS/JS URLs")
    s.add_argument("--site", type=Path, default=Path("site"))
    s.add_argument("--version", required=True, help="Usually the commit SHA")

    v = sub.add_parser("validate", help="Check a built data folder")
    v.add_argument("--data", type=Path, default=Path("site/data"))

    args = ap.parse_args(argv)
    try:
        if args.cmd == "build":
            m = build(args.export, args.out, args.roster, args.config, args.export_date)
            print(f"Built {m['counts']['publications']} publications -> {args.out} ({m['dataset_version']})")
            for w in m["warnings"]:
                print(f"  warning: {w}")
        elif args.cmd == "stamp":
            n = stamp_site(args.site, args.version)
            print(f"Stamped {n} files in {args.site} with ?v={args.version}")
        else:
            m = validate_data_dir(args.data)
            print(f"{args.data} OK ({m['dataset_version']}, {len(m['files'])} files)")
    except ValidationError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
