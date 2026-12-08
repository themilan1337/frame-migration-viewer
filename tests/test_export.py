import math
from types import SimpleNamespace

import pytest

from frame_viewer.export import build, find_fit, load, pair_log_ratios, record, summarize, validate, write_fits

NODES = [[-100.0, 50.0], [-99.0, 50.0], [-99.5, 51.0]]
EDGES = [[0, 1], [1, 0], [1, 2], [2, 1]]


class FakeM:
    """Stands in for scipy's sparse M: tocoo() gives row, col and data."""

    def __init__(self, m):
        self.m = m

    def tocoo(self):
        return SimpleNamespace(row=[e[0] for e in EDGES], col=[e[1] for e in EDGES], data=list(self.m))


def fake_fit(m, loss=-1.0):
    return SimpleNamespace(M=FakeM(m), train_loss=loss)


def doc_with(*fits):
    return build(NODES, [record(fake_fit(m), lam) for lam, m in fits], cv_lambda_m=fits[0][0])


def test_record_reads_edges_and_rates_in_matrix_order():
    r = record(fake_fit([2.0, 1.0, 1.0, 4.0], loss=-5.5), 0.1)
    assert r == {"lambda_m": 0.1, "train_loss": -5.5, "edges": EDGES, "m": [2.0, 1.0, 1.0, 4.0]}


def test_build_sorts_fits_and_aligns_rates_to_the_first_edge_order():
    shuffled = {"lambda_m": 1.0, "edges": [EDGES[3], EDGES[2], EDGES[1], EDGES[0]], "m": [40, 30, 20, 10]}
    doc = build(NODES, [shuffled, record(fake_fit([1, 2, 3, 4]), 0.5)])
    assert [f["lambda_m"] for f in doc["fits"]] == [0.5, 1.0]
    assert doc["fits"][1]["m"] == [10, 20, 30, 40]


def test_build_rejects_fits_on_different_graphs():
    other = {"lambda_m": 2.0, "edges": EDGES[:2], "m": [1, 1]}
    with pytest.raises(ValueError, match="different graph"):
        build(NODES, [record(fake_fit([1, 1, 1, 1]), 1.0), other])


@pytest.mark.parametrize(
    "change, message",
    [
        (lambda d: d.update(format="feems"), "format"),
        (lambda d: d["edges"].append([0, 9]), "node indices"),
        (lambda d: d["fits"][0]["m"].pop(), "one rate per edge"),
        (lambda d: d["fits"][0]["m"].__setitem__(0, -1.0), "positive"),
        (lambda d: d["nodes"].__setitem__(0, [200.0, 50.0]), "lon, lat"),
    ],
)
def test_validate_names_the_problem(change, message):
    doc = doc_with((1.0, [1, 1, 1, 1]))
    change(doc)
    with pytest.raises(ValueError, match=message):
        validate(doc)


def test_log_ratio_is_positive_when_i_to_j_is_the_larger_rate():
    doc = doc_with((1.0, [2.0, 1.0, 1.0, 4.0]))
    r = pair_log_ratios(doc, 0)
    assert r[(0, 1)] == pytest.approx(math.log10(2))
    assert r[(1, 2)] == pytest.approx(math.log10(1 / 4))


def test_summarize_counts_flips_against_the_reference_fit():
    doc = doc_with((1.0, [2.0, 1.0, 1.0, 4.0]), (10.0, [1.0, 1.5, 1.0, 1.2]))
    rows = summarize(doc, 1.0)
    assert rows[0]["flips_vs_ref"] == 0
    # Pair (0,1) turns from 2-fold i->j to 1.5-fold j->i; pair (1,2) keeps j->i.
    assert rows[1]["flips_vs_ref"] == 1
    assert rows[1]["flips_vs_ref_among_ref_2fold"] == 1
    assert rows[0]["pairs_2fold"] == 2
    assert rows[0]["max_fold"] == pytest.approx(4.0)


def test_write_fits_round_trips_and_find_fit_matches_the_nearest_penalty(tmp_path):
    path = tmp_path / "fits.json"
    records = [record(fake_fit([2.0, 1.0, 1.0, 4.0]), 0.0183), record(fake_fit([1.0, 1.5, 1.0, 1.2]), 1.0)]
    written = write_fits(path, NODES, records, cv_lambda_m=0.0183)
    assert load(path) == written
    assert find_fit(written, 0.01830001) == 0.0183
    with pytest.raises(ValueError, match="no fit at lambda_m=0.5"):
        find_fit(written, 0.5)


def test_load_rejects_a_file_that_is_not_a_viewer_file(tmp_path):
    path = tmp_path / "bad.json"
    path.write_text('{"format": "other"}')
    with pytest.raises(ValueError, match="format"):
        load(path)
