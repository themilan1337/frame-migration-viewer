---
title: "FRAME migration viewer: a file writer, browser viewer and penalty check for fitted FRAME migration rates"
tags:
  - Python
  - TypeScript
  - population genetics
  - migration
  - visualization
authors:
  - name: Milan Gorislavets
    affiliation: 1
affiliations:
  - name: Independent researcher, Kazakhstan
    index: 1
date: 8 December 2026
bibliography: paper.bib
---


# Summary

FRAME estimates directed, asymmetric migration rates between the cells of a spatial grid from genotype data [@shen2026frame]. Its result is a migration matrix `M` on a `SpatialDiGraph` object, fitted at a chosen smoothing penalty `lamb_m`. FRAME 1.0.0 has no function that saves a fit, and its own plots are static figures. FRAME migration viewer adds three small pieces. A Python writer (standard library only) reads `M` right after a fit and writes the grid, the directed edge list and the rates of any number of fits to one JSON file. A static web viewer reads that file in the browser, draws one arrow per pair of neighbouring cells with a slider over the penalty, and shows both rates and their ratio on hover. A command-line penalty check counts, for each penalty, how many cell pairs are asymmetric and how many net directions differ from a reference fit. The repository includes FRAME's gray wolf data refitted at 20 penalties as a worked example.

# Statement of need

Asymmetric migration estimates are easy to over-read. In FRAME the penalty `lamb_m` sets how strongly differences between neighbouring rates are penalised, and it is normally chosen by cross-validation. A user who wants to know whether an arrow from one cell to its neighbour is a feature of the data or of the penalty has to refit at several values, extract `M` from each fit, and plot each result. Because a fit is lost when the next one overwrites the object, this extraction is done by hand, in notebook code that is rewritten for each project. A shared file format and viewer make three things easier: comparing penalties side by side, passing a fit to a colleague who does not run FRAME, and looking at one's own fit without writing plotting code. The penalty check turns the question "does this direction survive a change of penalty?" into a table that can go into a methods section.

# State of the field

FRAME's own plotting module draws static maps with matplotlib and cartopy. The related methods EEMS [@petkova2016eems] and FEEMS [@marcus2021feems] estimate symmetric effective migration surfaces, and come with R and Python plotting code for static figures. We did not find a browser viewer for directed rates with a penalty slider, but our search of the literature and of code repositories was not exhaustive, so we do not claim that none exists. This software does not estimate anything. It does not replace FRAME's plots and is not meant to; it covers the step between a finished fit and a figure, and a quick way to see how the fit changes with the penalty.

# Software design

The package has no dependencies beyond the Python standard library, so it installs next to FRAME's pinned scientific stack without changing it. `record(sp_digraph, lambda_m)` converts the sparse matrix `M` to a list of edges and rates; `write_fits` merges the records of several fits, requires them to share one graph, aligns their rates to one edge order, sorts them by penalty, and rounds rates to five significant figures. The file format (`frame-viewer`, version 1) holds the grid cells in degrees, every directed edge, the rates of each fit, and optionally the sample coordinates, the habitat outline and the penalty that cross-validation chose.

The same validation rules run in Python and in the viewer: positive finite rates, one rate per edge, node indices in range, no self-loops. A test on each side reads the shipped example, and both compare the penalty-check numbers with one table (`results/lambda_summary.csv`), so the Python and TypeScript implementations cannot drift apart unnoticed. The viewer is a static single-page application (React, built with Vite); it loads only its own files, with fonts self-hosted, and sends nothing anywhere. Arrows follow FRAME's convention that `M[i, j]` is the rate at which lineages move from cell `i` to cell `j` going back in time, which is also msprime's convention for its migration matrix [@baumdicker2022msprime]; a toggle shows the implied gene flow forward in time.

The penalty check works on cell pairs that have an edge in both directions. For each pair it computes the fold, the larger rate divided by the smaller, and the net direction, the sign of the difference. For each fit it reports the median and largest fold, the number of pairs with fold at least 2, and the number of pairs whose net direction differs from a reference fit, with those that were two-fold in the reference counted separately. It is a descriptive check of stability, not a significance test.

# Research impact statement

At the time of writing the software has one documented use: the worked example in the repository, which refits FRAME's gray wolf data [@schweizer2016wolves; @shastry2025data] at the 20 penalties of FRAME's own cross-validation grid. The graph has 79 cells and 199 pairs with an edge both ways. At the cross-validated penalty of 0.0183, 90 pairs have a fold of at least 2, and one grid step on either side reverses the net direction of 10 and 14 pairs, of which 0 and 3 are among those 90. At the strongest penalties no pair has a fold of 2. These numbers illustrate how the check reads; they are not a finding about wolves. The code is tested on every push. No use outside the development team is documented yet, so we make no claim of wider adoption.


# Acknowledgements

FRAME, its example notebook and the wolf data it ships are the work of Shen and Novembre and of the teams cited above; the example in this repository would not exist without them. We thank them for releasing FRAME under an open licence. The viewer uses Natural Earth land polygons (public domain) and the interface components listed in `THIRD_PARTY.md`.

# References
