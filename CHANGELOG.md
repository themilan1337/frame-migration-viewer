# Changelog

## 0.1.1, 2026-12-08

- `scripts/check_export.py` compares fits by penalty.
- Licence texts for the bundled Hugeicons icons and class-variance-authority in `licenses/`; `THIRD_PARTY.md` lists them.
- README: the Node versions the viewer and its tests need, and a repeated phrase about the full penalty table fixed.
- `CITATION.cff`: the author's affiliation, and the FRAME article cited by its number.

## 0.1.0, 2026-12-08

First release.

- `frame_viewer`: `record`, `build`, `write_fits`, `load`, `validate`, `find_fit`, `summarize` (standard library only).
- `frame-viewer validate` and `frame-viewer check` (the penalty check, with an optional CSV).
- Static viewer in `site/`: map, penalty slider, table of the strongest pairs, loader for your own file, in light and dark themes.
- Example: FRAME's gray wolf data fitted at 20 penalties, with `scripts/` to re-create it.
