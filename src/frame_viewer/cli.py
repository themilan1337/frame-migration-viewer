"""Command line: `frame-viewer validate FILE` and `frame-viewer check FILE [--reference LAMBDA] [--csv OUT]`."""

import argparse
import csv
import sys
from collections.abc import Sequence

from frame_viewer.export import find_fit, load, summarize

COLUMNS = [
    "lambda_m",
    "pairs",
    "median_fold",
    "max_fold",
    "pairs_2fold",
    "flips_vs_ref",
    "flips_vs_ref_among_ref_2fold",
]


def _cell(key: str, value) -> str:
    if key == "lambda_m":
        return f"{value:g}"
    return f"{value:.3f}" if isinstance(value, float) else str(value)


def format_table(rows: list[dict]) -> str:
    head = ["lambda_m", "pairs", "median fold", "max fold", "2-fold pairs", "flips", "flips among ref 2-fold"]
    body = [[_cell(k, r[k]) for k in COLUMNS] for r in rows]
    widths = [max(len(h), *(len(line[i]) for line in body)) for i, h in enumerate(head)]
    fmt = "  ".join(f"{{:>{w}}}" for w in widths)
    return "\n".join([fmt.format(*head), *(fmt.format(*line) for line in body)])


def main(argv: Sequence[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="frame-viewer", description=__doc__)
    sub = ap.add_subparsers(dest="command", required=True)
    v = sub.add_parser("validate", help="check that a file is a valid frame-viewer file")
    v.add_argument("file")
    c = sub.add_parser("check", help="penalty check: how many net directions change against a reference penalty")
    c.add_argument("file")
    c.add_argument("--reference", type=float, help="reference lambda_m (default: the file's cv_lambda_m)")
    c.add_argument("--csv", help="also write the table to this CSV file")
    args = ap.parse_args(argv)

    try:
        doc = load(args.file)
        if args.command == "validate":
            print(f"{args.file}: valid, {len(doc['nodes'])} nodes, {len(doc['edges'])} edges, {len(doc['fits'])} fits")
            return 0
        reference = args.reference if args.reference is not None else doc.get("cv_lambda_m")
        if reference is None:
            raise ValueError("the file has no cv_lambda_m; pass --reference")
        rows = summarize(doc, find_fit(doc, reference))
    except (OSError, ValueError) as e:
        print(f"frame-viewer: {e}", file=sys.stderr)
        return 1
    print(format_table(rows))
    if args.csv:
        with open(args.csv, "w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=COLUMNS)
            w.writeheader()
            w.writerows(rows)
    return 0


if __name__ == "__main__":
    sys.exit(main())
