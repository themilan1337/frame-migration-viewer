import json

import numpy as np

fits = []

# Right after each sp_digraph.fit(lamb_m=lamb, ...), before the next fit overwrites it:
M = sp_digraph.M.tocoo()
fits.append(
    {
        "lambda_m": float(lamb),
        "train_loss": float(sp_digraph.train_loss),
        "edges": np.c_[M.row, M.col].tolist(),
        "m": M.data.tolist(),
    }
)

# Once, after the last fit (all fits share one graph, so one edge list):
doc = {
    "format": "frame-viewer",
    "version": 1,
    "nodes": np.asarray(grid)[:, :2].tolist(),
    "edges": fits[0]["edges"],
    "fits": [{k: f[k] for k in ("lambda_m", "train_loss", "m")} for f in fits],
    "samples": np.asarray(coord)[:, :2].tolist(),
    "outline": np.asarray(outer)[:, :2].tolist(),
}
with open("frame-viewer.json", "w") as fh:
    json.dump(doc, fh)
