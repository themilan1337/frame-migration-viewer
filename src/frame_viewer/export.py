"""The viewer's file format (frame-viewer, version 1) and the code that writes and checks it.

One file holds one FRAME graph fitted at one or more smoothing penalties:

    {
      "format": "frame-viewer", "version": 1,
      "title": "...",                              # optional
      "nodes": [[lon, lat], ...],                  # FRAME's grid, node i at nodes[i]
      "edges": [[i, j], ...],                      # every directed edge of the graph
      "fits": [{"lambda_m": 0.0183,                # FRAME's lamb_m
                "train_loss": -784857.6,           # optional
                "m": [m_ij, ...]}],                # sp_digraph.M[i, j] for edges[k] = [i, j]
      "samples": [[lon, lat], ...],                # optional, sample coordinates
      "outline": [[lon, lat], ...],                # optional, the habitat polygon (FRAME's outer)
      "cv_lambda_m": 0.0183                        # optional, the penalty cross-validation chose
    }

`record` reads one fitted SpatialDiGraph; call it right after each fit, because the next fit overwrites the object.
`build` turns the records into one file, `write_fits` also saves it, `validate` checks a file and `summarize` is the
penalty check. Only the standard library is needed.
"""

import json
import math
import statistics
from collections.abc import Iterable, Sequence
from pathlib import Path

FORMAT = "frame-viewer"
VERSION = 1


def record(sp_digraph, lambda_m: float) -> dict:
    """Edges and fitted rates of a fitted FRAME SpatialDiGraph (its migration matrix M)."""
    M = sp_digraph.M.tocoo()
    return {
        "lambda_m": float(lambda_m),
        "train_loss": float(sp_digraph.train_loss),
        "edges": [[int(i), int(j)] for i, j in zip(M.row, M.col)],
        "m": [float(v) for v in M.data],
    }


def _sig(x: float, digits: int) -> float:
    return float(f"{x:.{digits}g}")


def build(
    nodes: Sequence[Sequence[float]],
    records: Iterable[dict],
    *,
    title: str | None = None,
    samples: Sequence[Sequence[float]] | None = None,
    outline: Sequence[Sequence[float]] | None = None,
    cv_lambda_m: float | None = None,
    digits: int = 5,
) -> dict:
    """Combine fits of one graph into a viewer file. Fits are sorted by lambda_m; rates keep `digits` figures."""
    recs = sorted(records, key=lambda r: r["lambda_m"])
    if not recs:
        raise ValueError("no fits")
    edges = [tuple(e) for e in recs[0]["edges"]]
    index = {e: k for k, e in enumerate(edges)}
    fits = []
    for r in recs:
        if len(r["edges"]) != len(edges):
            raise ValueError(f"fit at lambda_m={r['lambda_m']} has a different graph")
        m = [0.0] * len(edges)
        for (i, j), v in zip(r["edges"], r["m"]):
            if (i, j) not in index:
                raise ValueError(f"fit at lambda_m={r['lambda_m']} has edge {i}->{j} the first fit lacks")
            m[index[(i, j)]] = _sig(v, digits)
        fit = {"lambda_m": r["lambda_m"], "m": m}
        if "train_loss" in r:
            fit["train_loss"] = round(r["train_loss"], 3)
        fits.append(fit)
    doc: dict = {"format": FORMAT, "version": VERSION}
    if title:
        doc["title"] = title
    doc["nodes"] = [[round(float(x), 4), round(float(y), 4)] for x, y, *_ in nodes]
    doc["edges"] = [list(e) for e in edges]
    doc["fits"] = fits
    if samples is not None:
        doc["samples"] = [[round(float(x), 4), round(float(y), 4)] for x, y, *_ in samples]
    if outline is not None:
        doc["outline"] = [[round(float(x), 4), round(float(y), 4)] for x, y, *_ in outline]
    if cv_lambda_m is not None:
        doc["cv_lambda_m"] = cv_lambda_m
    validate(doc)
    return doc


def write_fits(path: str | Path, nodes: Sequence[Sequence[float]], records: Iterable[dict], **kwargs) -> dict:
    """`build` the viewer file from `records` (see `record`) and write it to `path`. Returns the document."""
    doc = build(nodes, records, **kwargs)
    Path(path).write_text(json.dumps(doc, separators=(",", ":")))
    return doc


def load(path: str | Path) -> dict:
    """Read a viewer file and validate it."""
    doc = json.loads(Path(path).read_text())
    validate(doc)
    return doc


def find_fit(doc: dict, lambda_m: float) -> float:
    """The fit's own lambda_m closest to `lambda_m`, if it is within 0.1% of it; otherwise ValueError."""
    lams = [f["lambda_m"] for f in doc["fits"]]
    best = min(lams, key=lambda x: abs(math.log(x / lambda_m)))
    if abs(math.log(best / lambda_m)) > 1e-3:
        raise ValueError(f"no fit at lambda_m={lambda_m}; the file has {', '.join(f'{x:g}' for x in lams)}")
    return best


def validate(doc: dict) -> None:
    """Raise ValueError with a plain message if `doc` is not a valid viewer file (the page runs the same checks)."""
    if not isinstance(doc, dict) or doc.get("format") != FORMAT:
        raise ValueError('"format" must be "frame-viewer"')
    if doc.get("version") != VERSION:
        raise ValueError('"version" must be 1')
    nodes, edges, fits = doc.get("nodes"), doc.get("edges"), doc.get("fits")
    if not isinstance(nodes, list) or len(nodes) < 2:
        raise ValueError('"nodes" must list at least two [lon, lat] pairs')
    for p in nodes:
        if not (isinstance(p, list) and len(p) >= 2 and -180 <= p[0] <= 180 and -90 <= p[1] <= 90):
            raise ValueError(f"node {p!r} is not [lon, lat] in degrees")
    n = len(nodes)
    if not isinstance(edges, list) or not edges:
        raise ValueError('"edges" must list [i, j] node pairs')
    for e in edges:
        if not (isinstance(e, list) and len(e) == 2 and all(isinstance(k, int) and 0 <= k < n for k in e)):
            raise ValueError(f"edge {e!r} must be two node indices from 0 to {n - 1}")
        if e[0] == e[1]:
            raise ValueError(f"edge {e!r} is a self-loop")
    if not isinstance(fits, list) or not fits:
        raise ValueError('"fits" must hold at least one fit')
    for f in fits:
        lam = f.get("lambda_m")
        if not (isinstance(lam, (int, float)) and lam > 0):
            raise ValueError("every fit needs a positive lambda_m")
        m = f.get("m")
        if not isinstance(m, list) or len(m) != len(edges):
            raise ValueError(f'fit at lambda_m={lam}: "m" must have one rate per edge ({len(edges)})')
        if not all(isinstance(v, (int, float)) and v > 0 and math.isfinite(v) for v in m):
            raise ValueError(f"fit at lambda_m={lam}: every rate must be a positive number")


def pair_log_ratios(doc: dict, fit_index: int) -> dict[tuple[int, int], float]:
    """log10(m_ij / m_ji) for each node pair i < j that has edges both ways."""
    edges = [tuple(e) for e in doc["edges"]]
    m = dict(zip(edges, doc["fits"][fit_index]["m"]))
    return {(i, j): math.log10(m[(i, j)] / m[(j, i)]) for (i, j) in edges if i < j and (j, i) in m}


def summarize(doc: dict, reference_lambda: float) -> list[dict]:
    """Per fit: how asymmetric the rates are, and how many net directions differ from the reference fit."""
    lams = [f["lambda_m"] for f in doc["fits"]]
    ref = pair_log_ratios(doc, lams.index(reference_lambda))
    strong = {p for p, r in ref.items() if abs(r) >= math.log10(2)}
    rows = []
    for k, lam in enumerate(lams):
        r = pair_log_ratios(doc, k)
        a = sorted(abs(v) for v in r.values())
        flips = [p for p in r if (r[p] > 0) != (ref[p] > 0)]
        rows.append(
            {
                "lambda_m": lam,
                "pairs": len(r),
                "median_fold": 10 ** statistics.median(a),
                "max_fold": 10 ** a[-1],
                "pairs_2fold": sum(v >= math.log10(2) for v in a),
                "flips_vs_ref": len(flips),
                "flips_vs_ref_among_ref_2fold": sum(p in strong for p in flips),
            }
        )
    return rows
