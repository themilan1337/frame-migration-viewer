# Third-party code, fonts and data

Licence texts for copied source and fonts are in `licenses/`. FRAME itself is not copied here; the writer reads the fitted object that FRAME's `SpatialDiGraph` holds.

## Copied component source (in `site/src/components/`)

| Name | Source | Licence | What we changed |
|---|---|---|---|
| Fluid Tabs (Sona UI), `sona/fluid-tabs.tsx` | https://www.sonaui.com/docs/fluid-tabs, repository https://github.com/Dinil-Thilakarathne/sona-ui | MIT, Copyright (c) 2026 Dinil Thilakarathne (`licenses/sona-ui-LICENSE.txt`) | Ported from Base UI Tabs to Radix Tabs and ToggleGroup; own colour tokens; ink-filled active pill; visible focus outline. Kept the shared active surface (Motion `layoutId`), the hover cue and the instant jump for keyboard choices. |
| Scrub Slider (Watermelon UI), `watermelon/scrub-slider.tsx` | https://ui.watermelon.sh/animated-components/scrub-slider, repository https://github.com/WatermelonCorp/watermelon-platform | MIT, Copyright (c) 2026 Watermelon Platform Contributors (`licenses/watermelon-ui-LICENSE.txt`) | Pointer handling replaced by Radix Slider (keyboard, ARIA, steps, touch); visible label, labelled ticks, `aria-valuetext`; colour tokens. Kept the ruler of ticks, the stretching thumb and the lifting value badge. |
| shadcn/ui: popover, table, tabs, tooltip (`ui/`) | https://ui.shadcn.com (CLI `shadcn@4.23.0`, style `radix-nova`) | MIT, Copyright (c) 2023 shadcn (`licenses/shadcn-ui-LICENSE.txt`) | Colours from this page's tokens; visible focus outlines; zebra table rows; popover on a soft shadow. |

## npm packages (site/package.json, locked in site/package-lock.json)

| Package | Licence | Use |
|---|---|---|
| react, react-dom | MIT | interface |
| radix-ui | MIT | slider, tabs, popover, tooltip primitives |
| motion | MIT | slider spring, travelling tab pill, reduced-motion setting |
| @number-flow/react | MIT | animated numeric readouts |
| katex | MIT, Copyright (c) 2013-2020 Khan Academy and other contributors (`licenses/katex-LICENSE.txt`) | formulas typeset at build time (`site/vite-plugin-katex.ts`); only its CSS and woff2 fonts reach the build |
| class-variance-authority | Apache-2.0, Copyright 2022 Joe Bell (`licenses/class-variance-authority-LICENSE.txt`) | variants in the tabs component |
| cn, tw-animate-css, shadcn (`shadcn/tailwind.css`) | MIT | class merging, animation utilities, Radix state variants |
| tailwindcss, @tailwindcss/vite | MIT | styles |
| @iconify/tailwind4, @iconify-json/hugeicons | MIT (the icon set's `info.json` says MIT; upstream https://github.com/hugeicons/hugeicons, `LICENSE.md`, Copyright (c) 2025 Hugeicons, in `licenses/hugeicons-LICENSE.txt`) | icons (Hugeicons free set) as CSS masks; four icons reach the build (alert-02, information-circle, moon-02, sun-03) |
| @fontsource-variable/inter, @fontsource-variable/plus-jakarta-sans, @fontsource/ibm-plex-mono | SIL OFL 1.1 (`licenses/OFL-*.txt`) | self-hosted fonts |
| typescript (Apache-2.0), vite, vitest, oxlint, @vitejs/plugin-react (MIT) | | build, test and lint tools (development only) |

The other packages that reach the built page through these (Radix and Floating UI helpers, `tslib`) are MIT or 0BSD; `site/package-lock.json` lists them all. Build-only transitive packages such as lightningcss (MPL-2.0) and caniuse-lite (CC-BY-4.0) are not part of the built page.

## Fonts

Inter and Plus Jakarta Sans (variable) and IBM Plex Mono 400, from the Fontsource npm packages, SIL OFL 1.1. KaTeX fonts (woff2) from the `katex` package, MIT.

## Example data (`site/public/data/`)

| File | Content | Source and licence |
|---|---|---|
| `wolf-frame.json` | Grid (79 cells), 398 directed edges, rates of 20 fits, 108 sample coordinates and the habitat outline, in this repository's format | Fitted here with FRAME (https://github.com/NovembreLab/FRAME, MIT) on the gray wolf example data that FRAME ships: the corrected data set of Shastry, Musiani and Novembre (2025), Dryad https://doi.org/10.5061/dryad.p8cz8wb18 (CC0 1.0), derived from Schweizer et al. (2016), Dryad https://doi.org/10.5061/dryad.c9b25 (CC0 1.0). Licences read through the Dryad API on 8 Dec 2026. The five files FRAME ships in `frame/data/` (`wolf.bed`, `.bim`, `.fam`, `.coord`, `.outer`, at commit 98abf4b) have the same SHA-256 as the Dryad record's `wolvesadmix_corrected.*` files (checked 8 Dec 2026). Genotypes are not included. |
| `land.json` | Land outlines, simplified | Natural Earth 1:50m land polygons, public domain, https://www.naturalearthdata.com/ |
