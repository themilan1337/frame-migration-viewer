"""Run both ways of writing a fit on two real FRAME fits: the page's snippet and `frame_viewer.write_fits`.

    python scripts/check_export.py

Fits the wolf example at lambda_m = 1000 and 113 as the notebook does, runs the snippet's per-fit part after each
fit and its final part once, then checks the file with the same validator the page mirrors and compares the rates
with the cached fits from scripts/run_wolf.py (same edges, rates within 2%). The same fits go through
`frame_viewer.record` and `write_fits`; that file must hold the same edges and rates (to 5 figures) as the snippet's.
"""

import json
import os
import tempfile
from importlib import resources
from pathlib import Path

import numpy as np

from frame_viewer.export import load, record, validate, write_fits

os.environ["DISABLE_PANDERA_IMPORT_WARNING"] = "True"
ROOT = Path(__file__).resolve().parents[1]
SNIPPET = (ROOT / "site/src/snippets/export_fits.py").read_text()
SETUP, rest = SNIPPET.split("# Right after each", 1)
PER_FIT, FINAL = rest.split("# Once,", 1)


def main() -> None:
    from frame import SpatialDiGraph
    from frame.utils import prepare_graph_inputs
    from pandas_plink import read_plink
    from sklearn.impute import SimpleImputer

    data_path = resources.files("frame").joinpath("data/")
    (_, _, G) = read_plink(f"{data_path}/wolf", verbose=False)
    genotypes = SimpleImputer(missing_values=np.nan, strategy="mean").fit_transform(np.array(G).T)
    coord = np.loadtxt(f"{data_path}/wolf.coord")
    outer = np.loadtxt(f"{data_path}/wolf.outer")
    outer, edges, grid, _ = prepare_graph_inputs(coord=coord, ggrid=f"{data_path}/grid_440.shp", buffer=0, outer=outer)
    sp_digraph = SpatialDiGraph(genotypes, coord, grid, edges)

    records = []
    ns = {"sp_digraph": sp_digraph, "grid": grid, "coord": coord, "outer": outer}
    exec(SETUP, ns)
    sp_digraph.fit(lamb_m=1e3, factr=1e10)
    logm, logc = np.log(sp_digraph.m), np.log(sp_digraph.c)
    trans_alpha = -np.log((1 / sp_digraph.alpha) - 1)
    ns["lamb"] = 1000.0
    exec("# Right after each" + PER_FIT, ns)
    records.append(record(sp_digraph, 1000.0))
    sp_digraph.fit(lamb_m=113.0, factr=1e7, logm_init=logm, logc_init=logc, trans_alpha_init=trans_alpha)
    ns["lamb"] = 113.0
    exec("# Right after each" + PER_FIT, ns)
    records.append(record(sp_digraph, 113.0))

    with tempfile.TemporaryDirectory() as tmp:
        cwd = os.getcwd()
        os.chdir(tmp)
        try:
            exec("# Once," + FINAL, ns)
            doc = json.loads(Path("frame-viewer.json").read_text())
        finally:
            os.chdir(cwd)
    validate(doc)

    with tempfile.TemporaryDirectory() as tmp:
        written = write_fits(Path(tmp) / "writer.json", grid, records, samples=coord, outline=outer, cv_lambda_m=113.0)
        assert load(Path(tmp) / "writer.json") == written
    assert written["edges"] == doc["edges"], "writer and snippet disagree on the edge list"
    by_lambda = {f["lambda_m"]: f for f in doc["fits"]}  # the writer sorts fits by penalty, the snippet does not
    for a in written["fits"]:
        b = by_lambda[a["lambda_m"]]
        worst = max(abs(x / y - 1) for x, y in zip(a["m"], b["m"]))
        print(f"lambda_m={a['lambda_m']}: write_fits vs snippet, largest relative difference {worst:.1e}")
        assert worst < 1e-4, worst
    assert written["nodes"] == [[round(x, 4), round(y, 4)] for x, y in np.asarray(grid)[:, :2].tolist()]

    for fit in doc["fits"]:
        cached = json.loads((ROOT / f"data/cache/fits/wolf_lamb_{fit['lambda_m']:.6g}.json").read_text())
        want = {(i, j): m for i, j, m in cached["edges"]}
        got = {tuple(e): m for e, m in zip(doc["edges"], fit["m"])}
        assert set(got) == set(want), "edge list differs from the cached fit"
        worst = max(abs(got[k] / want[k] - 1) for k in want)
        # Repeated FRAME fits differ slightly (multithreaded linear algebra; the notebook's own warm-up loss differs
        # from ours in the fourth decimal), so this checks the rates land on the right edges, not bit equality.
        print(f"lambda_m={fit['lambda_m']}: {len(got)} rates, largest relative difference from cache {worst:.2e}")
        assert worst < 2e-2, worst
    print("OK: snippet and write_fits both give valid frame-viewer files")


if __name__ == "__main__":
    main()
