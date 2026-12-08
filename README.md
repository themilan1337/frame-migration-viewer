# FRAME migration viewer

Three small pieces for working with fitted migration rates from [FRAME](https://github.com/NovembreLab/FRAME) (Shen and Novembre, 2026):

1. **A JSON writer** (`frame_viewer`, Python, standard library only). FRAME 1.0.0 has no function that saves a fit; the fitted migration matrix `M` lives on the `SpatialDiGraph` object. `record` reads `M` right after a fit and `write_fits` writes one file with the grid, the directed edge list and the rates of every fit.
2. **A static viewer** (`site/`, React and Tailwind, built with Vite). It reads that file in the browser and draws one arrow per pair of neighbouring grid cells, pointing along the larger rate, with a slider over the smoothing penalty `lambda_m`. Hover or tap gives both rates and their ratio. Nothing is uploaded; the build is plain files that any web server (or GitHub Pages) can host.
3. **A penalty check** (`frame-viewer check`). For each fitted penalty it counts the cell pairs with a two-fold asymmetry and how many net directions differ from a reference fit, so you can see which asymmetries survive a change of penalty before you interpret them.

The example is FRAME's own gray wolf data (108 individuals, 17,729 SNPs), refitted at the 20 penalties of the Example notebook's cross-validation grid.

## Three-minute test path

Needs Python 3.10 or newer and, for the viewer, Node 20.19 or newer (or 22.12 or newer).

```sh
git clone https://github.com/themilan1337/frame-migration-viewer
cd frame-migration-viewer
pip install .
frame-viewer validate site/public/data/wolf-frame.json
frame-viewer check site/public/data/wolf-frame.json     # the penalty check on the example, about a second
cd site && npm ci && npm run build
python3 -m http.server -d dist 8000                      # open http://127.0.0.1:8000/
```

On the page, drag the slider over the 20 penalties, switch between net arrows and both directions, and press "Choose a JSON file" to load your own fit. `dist/` uses relative paths, so it also works from a sub-path or a folder.

## Write a fit from a FRAME session

Install the package in the environment where FRAME runs (`pip install /path/to/frame-migration-viewer`), then call `record` right after each fit, because the next fit overwrites the object, and `write_fits` once at the end:

```python
from frame_viewer import record, write_fits

records = []
for lamb in [0.0183, 0.0379, 0.0785]:  # your penalties
    sp_digraph.fit(lamb_m=lamb, factr=1e7)  # as in FRAME's Example notebook
    records.append(record(sp_digraph, lamb))

write_fits("fits.json", grid, records, samples=coord, outline=outer, cv_lambda_m=0.0183)
```

`grid`, `coord` and `outer` are the objects from the notebook's setup (`prepare_graph_inputs` and the sample coordinates); `samples`, `outline`, `title` and `cv_lambda_m` are optional. `cv_lambda_m` marks the penalty your cross-validation chose and is the default reference of the penalty check. Rates are kept to five significant figures. If you cannot install the package, `site/src/snippets/export_fits.py` does the same in about 30 lines with only NumPy.

The file format (version 1) is validated by `frame_viewer.validate` in Python and by the same rules in `site/src/lib/frame.ts`:

```json
{
  "format": "frame-viewer", "version": 1,
  "nodes": [[lon, lat], ...],
  "edges": [[i, j], ...],
  "fits": [{"lambda_m": 0.0183, "train_loss": -784857.6, "m": [m_ij, ...]}],
  "samples": [[lon, lat], ...], "outline": [[lon, lat], ...], "cv_lambda_m": 0.0183
}
```

`nodes` are grid cells in degrees; `edges` lists every directed edge once; `m[k]` is FRAME's `M[i, j]` for `edges[k] = [i, j]`, and all fits share one edge list. By FRAME's convention (and msprime's `set_migration_rate`) `M[i, j]` is the rate at which lineages move from cell `i` to cell `j` going back in time; the page can show this or the gene flow it implies going forward in time.

## Run the penalty check

```sh
frame-viewer check fits.json                      # reference: the file's cv_lambda_m
frame-viewer check fits.json --reference 0.0379   # any penalty that is in the file
frame-viewer check fits.json --csv check.csv      # also write the table
```

For each fit it prints, over the cell pairs that have an edge both ways: the median and largest fold (larger rate divided by smaller), the number of pairs with fold at least 2, the number of pairs whose net direction differs from the reference fit ("flips"), and how many of those flips are among the reference fit's two-fold pairs. The same function is `frame_viewer.summarize(doc, reference_lambda)`.

On the example, at the cross-validated `lambda_m = 0.0183` (the value printed by the Example notebook) 90 of 199 pairs have a fold of at least 2, the median fold is 1.83 and the largest is 83. One grid step either side (0.00886 and 0.0379) 10 and 14 pairs reverse their net direction, and 0 and 3 of the 90 two-fold pairs do. By `lambda_m = 54.6` no pair is two-fold. The full table is `results/lambda_summary.csv`, written by `scripts/export_viewer.py` and checked against the Python code in `tests/test_cli.py` and against the page's code in `site/src/lib/frame.test.ts`.

## Re-create the example

Needs Python 3.12 (FRAME's pins) and some CPU time (5 to 235 s per penalty on a laptop CPU).

```sh
python3.12 -m venv .venv && . .venv/bin/activate
pip install -e ".[dev,fit]"
pip install --no-deps git+https://github.com/NovembreLab/FRAME@98abf4b
sh scripts/fetch_data.sh                                   # FRAME at that commit and Natural Earth land into data/raw
for l in 0.001 0.00207 0.00428 0.00886 0.0183 0.0379 0.0785 0.162 0.336 0.695 1.44 2.98 6.16 12.7 26.4 54.6 113 234 483 1000; do
  python scripts/run_wolf.py --lamb $l --out data/cache/fits
done
python scripts/export_viewer.py        # site/public/data/*.json and results/lambda_summary.csv
python scripts/check_export.py         # fits two penalties and checks that snippet and write_fits agree
```

`scripts/run_wolf.py` repeats the last step of FRAME's `docsrc/Example.ipynb`: the same data and `grid_440` graph, a warm-up fit at `lamb_m = 1000`, then a fit at the chosen penalty with `factr = 1e7`. Cross-validation (about 71 minutes in the notebook) was not rerun.

## Tests

```sh
pip install -e ".[dev]" && ruff check . && pytest           # Python: writer, validator, penalty check, command line
cd site && npm ci && npm run check                          # oxlint, vitest (viewer data code), type check, build; needs Node 22.12 or newer (vitest)
```

CI runs both on every push (`.github/workflows/ci.yml`).

## Limits

- The writer reads FRAME 1.0.0 as at commit 98abf4b (`SpatialDiGraph.M` and `train_loss`). Other FRAME versions are untested.
- Only the gray wolf example has been through the viewer. Other FRAME outputs (stationary distribution, coalescence rates, FRAME's Summary vectors) are not drawn.
- Refitting the same penalty moves single rates slightly (by 0.28% and 0.38% at most in two refits that `scripts/check_export.py` compared with the cached fits), so a pair that reverses at a fold near 1 is a tie, not a finding. Our fit at 0.0183 ended at train loss -784857.59 after 1045 iterations; the notebook printed -784859.87 after 1237.
- The cross-validation marker (0.0183) is the notebook's printed choice; we did not rerun cross-validation.
- The penalty check reports how stable net directions are under the smoothing penalty. It is not a significance test and has no uncertainty interval.
- The base map is Natural Earth 1:50m land, simplified, so coastlines are approximate. The arrow legend has a fixed size while the map scales with the window.
- The viewer needs a current browser (it uses ES modules and CSS masks).

## Data and licences

The code is MIT, the same licence as FRAME ([github.com/NovembreLab/FRAME](https://github.com/NovembreLab/FRAME), `LICENSE.txt`). `site/public/data/wolf-frame.json` holds fitted rates, grid, sample coordinates and the habitat outline for FRAME's wolf data, which FRAME ships as the corrected data set of Shastry, Musiani and Novembre (2025), [Dryad doi:10.5061/dryad.p8cz8wb18](https://doi.org/10.5061/dryad.p8cz8wb18) (FRAME's five wolf files are byte-identical to that record's `wolvesadmix_corrected` files), derived from Schweizer et al. (2016), [Dryad doi:10.5061/dryad.c9b25](https://doi.org/10.5061/dryad.c9b25); both Dryad records are CC0 1.0. No genotypes are included. `land.json` is Natural Earth (public domain). Copied interface components, fonts and packages are listed in `THIRD_PARTY.md`.

## Cite

See `CITATION.cff`. If you use the viewer for a result, please also cite FRAME:

Shen, H. and Novembre, J. (2026). FRAME: Fine-Resolution Asymmetric Migration Estimation. *Nature Communications* 17, 7891. https://doi.org/10.1038/s41467-026-74129-2

Contributions and bug reports: see `CONTRIBUTING.md`.
