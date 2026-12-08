import csv
from pathlib import Path

import pytest

from frame_viewer import load, summarize
from frame_viewer.cli import main

ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = ROOT / "site/public/data/wolf-frame.json"
SUMMARY = ROOT / "results/lambda_summary.csv"


def test_validate_prints_the_size_of_the_example(capsys):
    assert main(["validate", str(EXAMPLE)]) == 0
    assert "79 nodes, 398 edges, 20 fits" in capsys.readouterr().out


def test_check_uses_the_files_cv_penalty_and_writes_a_csv(tmp_path, capsys):
    out = tmp_path / "check.csv"
    assert main(["check", str(EXAMPLE), "--csv", str(out)]) == 0
    printed = capsys.readouterr().out
    assert "0.0183" in printed
    rows = list(csv.DictReader(out.open()))
    assert len(rows) == 20
    cv = next(r for r in rows if float(r["lambda_m"]) == 0.0183)
    assert cv["flips_vs_ref"] == "0"
    assert cv["pairs_2fold"] == "90"


def test_check_reports_an_unknown_reference_penalty(capsys):
    assert main(["check", str(EXAMPLE), "--reference", "0.5"]) == 1
    assert "no fit at lambda_m=0.5" in capsys.readouterr().err


def test_check_reports_a_missing_file(capsys):
    assert main(["check", "does-not-exist.json"]) == 1
    assert "frame-viewer:" in capsys.readouterr().err


def test_penalty_check_reproduces_the_shipped_summary_table():
    """results/lambda_summary.csv was written from the same example file by scripts/export_viewer.py."""
    doc = load(EXAMPLE)
    rows = summarize(doc, doc["cv_lambda_m"])
    with SUMMARY.open() as fh:
        expected = list(csv.DictReader(fh))
    assert len(rows) == len(expected)
    for got, want in zip(rows, expected):
        for key in ("pairs", "pairs_2fold", "flips_vs_ref", "flips_vs_ref_among_ref_2fold"):
            assert got[key] == int(want[key]), (want["lambda_m"], key)
        for key in ("median_fold", "max_fold"):
            assert got[key] == pytest.approx(float(want[key]), abs=1e-3), (want["lambda_m"], key)
