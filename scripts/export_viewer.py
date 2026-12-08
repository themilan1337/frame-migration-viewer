"""Turn the cached wolf fits (scripts/run_wolf.py) into the files the page reads.

    python scripts/export_viewer.py

Writes site/public/data/wolf-frame.json (the example in the viewer's format), site/public/data/land.json (Natural
Earth 1:50m land, simplified, for the base map) and results/lambda_summary.csv.
"""

import csv
import json
from pathlib import Path

import numpy as np

from frame_viewer.export import build, summarize

ROOT = Path(__file__).resolve().parents[1]
FITS = ROOT / "data/cache/fits"
FRAME_DATA = ROOT / "data/raw/FRAME/frame/data"
LAND_SHP = ROOT / "data/raw/naturalearth/ne_50m_land/ne_50m_land.shp"
OUT = ROOT / "site/public/data"
# The penalty the Example notebook's 10-fold cross-validation picked (its cell 23 output: lambda=0.0183000).
CV_LAMBDA = 0.0183


def land_rings(tolerance: float = 0.08, min_area: float = 0.5) -> list[list[list[float]]]:
    import fiona
    from shapely.geometry import shape

    rings = []
    with fiona.open(LAND_SHP) as src:
        for feat in src:
            geom = shape(feat["geometry"]).simplify(tolerance, preserve_topology=True)
            polys = geom.geoms if geom.geom_type == "MultiPolygon" else [geom]
            for p in polys:
                if p.area < min_area:
                    continue
                rings.append([[round(x, 2), round(y, 2)] for x, y in p.exterior.coords])
    return rings


def main() -> None:
    fits = [json.loads(p.read_text()) for p in sorted(FITS.glob("wolf_lamb_*.json"))]
    records = [
        {
            "lambda_m": f["lambda_m"],
            "train_loss": f["train_loss"],
            "edges": [[i, j] for i, j, _ in f["edges"]],
            "m": [m for _, _, m in f["edges"]],
        }
        for f in fits
    ]
    doc = build(
        fits[0]["node_lonlat"],
        records,
        title="North American gray wolves, FRAME's example data",
        samples=np.loadtxt(FRAME_DATA / "wolf.coord").tolist(),
        outline=fits[0]["outer_lonlat"],
        cv_lambda_m=CV_LAMBDA,
    )
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "wolf-frame.json").write_text(json.dumps(doc, separators=(",", ":")))
    (OUT / "land.json").write_text(json.dumps(land_rings(), separators=(",", ":")))

    rows = summarize(doc, CV_LAMBDA)
    (ROOT / "results").mkdir(exist_ok=True)
    with open(ROOT / "results/lambda_summary.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=["train_loss", *rows[0]])
        w.writeheader()
        for f, r in zip(doc["fits"], rows):
            w.writerow(
                {
                    "train_loss": f["train_loss"],
                    **{k: v if k == "lambda_m" else round(v, 4) if isinstance(v, float) else v for k, v in r.items()},
                }
            )
    print(f"{len(doc['fits'])} fits, {len(doc['nodes'])} nodes, {len(doc['edges'])} directed edges")
    for r in rows:
        print(r)


if __name__ == "__main__":
    main()
