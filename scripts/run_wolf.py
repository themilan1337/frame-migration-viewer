"""Fit FRAME on its packaged gray-wolf example at one smoothing penalty and save the fit.

Follows docsrc/Example.ipynb from NovembreLab/FRAME: same data, same grid_440 graph, the
same warm-up fit at lambda_m = 1e3, then a stricter fit (factr=1e7) started from the warm-up.
Cross-validation (about an hour in the notebook) is not rerun here.

    python scripts/run_wolf.py --lamb 0.0183 --out data/cache/fits
"""

import argparse
import json
import os
import time
from importlib import resources
from pathlib import Path

import numpy as np

os.environ["DISABLE_PANDERA_IMPORT_WARNING"] = "True"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--lamb", type=float, required=True)
    ap.add_argument("--out", type=Path, required=True)
    args = ap.parse_args()

    from frame import SpatialDiGraph
    from frame.utils import prepare_graph_inputs
    from pandas_plink import read_plink
    from sklearn.impute import SimpleImputer

    data_path = resources.files("frame").joinpath("data/")
    (_bim, _fam, G) = read_plink(f"{data_path}/wolf", verbose=False)
    genotypes = SimpleImputer(missing_values=np.nan, strategy="mean").fit_transform(np.array(G).T)
    coord = np.loadtxt(f"{data_path}/wolf.coord")
    outer = np.loadtxt(f"{data_path}/wolf.outer")
    outer, edges, grid, _ = prepare_graph_inputs(coord=coord, ggrid=f"{data_path}/grid_440.shp", buffer=0, outer=outer)
    sp = SpatialDiGraph(genotypes, coord, grid, edges)

    t0 = time.time()
    lamb_warmup = 1e3
    sp.fit(lamb_m=lamb_warmup, factr=1e10)
    logm, logc = np.log(sp.m), np.log(sp.c)
    trans_alpha = -np.log((1 / sp.alpha) - 1)
    if args.lamb != lamb_warmup:
        sp.fit(
            lamb_m=args.lamb,
            factr=1e7,
            logm_init=logm,
            logc_init=logc,
            trans_alpha_init=trans_alpha,
        )
    seconds = time.time() - t0

    M = sp.M.tocoo()
    n_haps = np.array([sp.nodes[i]["n_haps"] for i in range(sp.number_of_nodes())])
    fit = {
        "lambda_m": args.lamb,
        "train_loss": float(sp.train_loss),
        "c": float(sp.c),
        "alpha": float(sp.alpha),
        "seconds": round(seconds, 1),
        "n_samples": int(genotypes.shape[0]),
        "n_snps": int(genotypes.shape[1]),
        "node_lonlat": np.asarray(grid).tolist(),
        "n_haps": n_haps.tolist(),
        "edges": [[int(i), int(j), float(m)] for i, j, m in zip(M.row, M.col, M.data)],
        "outer_lonlat": np.asarray(outer).tolist(),
    }
    args.out.mkdir(parents=True, exist_ok=True)
    path = args.out / f"wolf_lamb_{args.lamb:.6g}.json"
    path.write_text(json.dumps(fit))
    print(f"wrote {path} in {seconds:.0f} s, train_loss={sp.train_loss:.4f}")


if __name__ == "__main__":
    main()
