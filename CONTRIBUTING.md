# Contributing

Bug reports, a fit file the viewer cannot read, and other FRAME outputs you would like drawn are all welcome as GitHub issues. For a file problem, please attach the output of `frame-viewer validate your-file.json`.

To change code, open a pull request. Before it:

```sh
pip install -e ".[dev]"
ruff check . && ruff format --check . && pytest
cd site && npm ci && npm run check
```

The file format has a version number (`"version": 1`). A change that old files cannot survive needs a new version, a note in `CHANGELOG.md`, and the same rules in `frame_viewer/export.py` and `site/src/lib/frame.ts`, with a test on each side.

Copied code must have a licence that allows it; add it to `THIRD_PARTY.md` with the licence text in `licenses/`. The icons come from Hugeicons through Iconify (`icon-[hugeicons--name]`).

Participation follows the usual courtesy: be kind, be specific, and assume good faith.
