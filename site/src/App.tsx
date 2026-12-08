import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLegend } from '@/components/arrow-legend'
import { Callout } from '@/components/kit/callout'
import { FootnoteRef, type Note, NoteList } from '@/components/kit/footnotes'
import { Formula } from '@/components/kit/math'
import { PageHeader } from '@/components/kit/page-header'
import { Readout } from '@/components/kit/readout'
import { TitleBlock } from '@/components/kit/title-block'
import { ArrowNumbers, drawnArrows, FrameMap, type MapView, type Selection } from '@/components/frame-map'
import { FluidTabsList, FluidToggleGroup } from '@/components/sona/fluid-tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent } from '@/components/ui/tabs'
import { ScrubSlider } from '@/components/watermelon/scrub-slider'
import {
  closestFit,
  type Direction,
  fitStats,
  formatFold,
  formatLambda,
  type LonLat,
  netArrow,
  pairs,
  parseViewerDoc,
  type ViewerDoc,
} from '@/lib/frame'
import { tex, texBlock } from '@/lib/tex'
import snippet from '@/snippets/export_fits.py?raw'

const FRAME_REPO: Note = {
  id: 'frame',
  text: (
    <>
      Shen, H. and Novembre, J. FRAME: Fine-Resolution Asymmetric Migration Estimation, version 1.0.0, MIT licence.{' '}
      <a href="https://github.com/NovembreLab/FRAME">github.com/NovembreLab/FRAME</a>, commit 98abf4b (6 May 2026). The
      fits here follow its <a href="https://github.com/NovembreLab/FRAME/blob/main/docsrc/Example.ipynb">Example notebook</a>.
    </>
  ),
}
const WOLVES: Note = {
  id: 'wolves',
  text: (
    <>
      Shastry, V., Musiani, M. and Novembre, J. (2025). Jointly representing long-range genetic similarity and spatially
      heterogeneous isolation-by-distance. <i>PLOS Genetics</i> 21(9), e1011612.{' '}
      <a href="https://doi.org/10.1371/journal.pgen.1011612">doi:10.1371/journal.pgen.1011612</a>; data{' '}
      <a href="https://doi.org/10.5061/dryad.p8cz8wb18">doi:10.5061/dryad.p8cz8wb18</a> (CC0). The corrected version of the
      wolf data of Schweizer, R. M. et al. (2016), <i>Molecular Ecology</i> 25(1), 380-402,{' '}
      <a href="https://doi.org/10.1111/mec.13364">doi:10.1111/mec.13364</a>. The 108 wolves and 17,729 SNPs ship with FRAME.
    </>
  ),
}
const MSPRIME: Note = {
  id: 'msprime',
  text: (
    <>
      FRAME builds its Laplacian from <Formula expr={tex`M`} /> row by row (<code className="font-mono text-[0.85em]">frame/loss.py</code>
      ), and its simulator passes the same edge weights to msprime as <code className="font-mono text-[0.85em]">set_migration_rate(source, dest)</code>,
      which msprime defines as the rate at which lineages move from source to dest, backwards in time.{' '}
      <a href="https://tskit.dev/msprime/docs/stable/demography.html#migration">msprime documentation, Demography: Migration</a>.
    </>
  ),
}
const NE: Note = {
  id: 'ne',
  text: (
    <>
      Land: Natural Earth 1:50m land polygons, public domain, simplified for the page.{' '}
      <a href="https://www.naturalearthdata.com/">naturalearthdata.com</a>
    </>
  ),
}
const NOTES = [FRAME_REPO, WOLVES, MSPRIME, NE]

type View = 'map' | 'table'
const lam = (v: number) => `λ = ${formatLambda(v)}`
const rate = (v: number) => (v >= 1000 ? Math.round(v).toLocaleString('en') : v.toPrecision(3))

export default function App() {
  const [example, setExample] = useState<ViewerDoc | null>(null)
  const [own, setOwn] = useState<{ doc: ViewerDoc; name: string } | null>(null)
  const [land, setLand] = useState<LonLat[][] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [k, setK] = useState(0)
  const [mapView, setMapView] = useState<MapView>('net')
  const [dir, setDir] = useState<Direction>('lineage')
  const [tab, setTab] = useState<View>('map')
  const [sel, setSel] = useState<Selection | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    Promise.all([fetch('./data/wolf-frame.json'), fetch('./data/land.json')])
      .then(async ([a, b]) => {
        if (!a.ok || !b.ok) throw new Error('The data files did not load.')
        const doc = parseViewerDoc(await a.json())
        setLand(await b.json())
        setExample(doc)
        setK(closestFit(doc, doc.cv_lambda_m) ?? Math.floor(doc.fits.length / 2))
      })
      .catch((e: Error) => setLoadError(e.message))
  }, [])

  const doc = own?.doc ?? example
  const ref = doc ? closestFit(doc, doc.cv_lambda_m) : null
  const stats = useMemo(() => (doc ? fitStats(doc, k, ref) : null), [doc, k, ref])
  const neighbours = useMemo(() => {
    if (!doc || ref === null || ref === 0 || ref === doc.fits.length - 1) return null
    return [fitStats(doc, ref - 1, ref), fitStats(doc, ref + 1, ref), fitStats(doc, ref, ref)] as const
  }, [doc, ref])
  const strongest = useMemo(
    () =>
      doc
        ? pairs(doc, k)
            .map((p) => ({ p, a: netArrow(p, dir) }))
            .sort((x, y) => y.a.fold - x.a.fold)
            .slice(0, 15)
        : [],
    [doc, k, dir],
  )

  const choose = (doc: ViewerDoc) => {
    setSel(null)
    setK(closestFit(doc, doc.cv_lambda_m) ?? Math.floor(doc.fits.length / 2))
  }
  const openFile = async (f: File | undefined) => {
    if (!f) return
    setFileError(null)
    try {
      const parsed = parseViewerDoc(JSON.parse(await f.text()))
      setOwn({ doc: parsed, name: f.name })
      choose(parsed)
    } catch (e) {
      setFileError(`${f.name} was not loaded. ${e instanceof SyntaxError ? 'It is not valid JSON.' : (e as Error).message}`)
    }
    if (fileInput.current) fileInput.current.value = ''
  }

  const fit = doc?.fits[k]
  const dirWords = dir === 'lineage' ? 'lineage movement, back in time' : 'gene flow, forward in time'
  const mapLabel =
    doc && fit && stats
      ? `Map of ${doc.nodes.length} grid cells with ${mapView === 'net' ? `${stats.pairs} net arrows` : `${2 * stats.pairs} arrows, one per direction`} showing ${dirWords} at ${lam(fit.lambda_m)}. ${stats.pairs2fold} of ${stats.pairs} cell pairs have one rate at least twice the other. The Table tab lists the strongest pairs.`
      : 'Map loading'

  return (
    <div className="min-h-dvh print:min-h-0">
      <div className="relative">
        <div aria-hidden className="bg-dots bg-dots-fade absolute inset-x-0 top-0 h-[32rem] print:hidden" />
        <div className="relative">
          <PageHeader links={[{ href: './', label: 'FRAME viewer', current: true }]} />
          <div className="mx-auto max-w-6xl px-4 pt-2 sm:px-8 sm:pt-6">
            <TitleBlock
              kind="Viewer"
              title="FRAME's fitted migration rates, as arrows on the map"
              lede="The gray wolf example from FRAME, fitted at all twenty smoothing penalties of its cross-validation grid. Move the slider to see which asymmetries hold up as the penalty grows, and load your own fits in the same format."
              rows={[
                { label: 'Prepared by', value: 'Milan Gorislavets' },
                { label: 'Version', value: '0.1.0, December 2026' },
                {
                  label: 'Model',
                  value: (
                    <span className="whitespace-nowrap">
                      FRAME 1.0.0, Example notebook settings
                      <FootnoteRef n={1} note={FRAME_REPO} />
                    </span>
                  ),
                },
                {
                  label: 'Data',
                  value: (
                    <span>
                      108 North American gray wolves, 17,729 SNPs, 79 grid cells
                      <FootnoteRef n={2} note={WOLVES} />
                    </span>
                  ),
                },
                { label: 'Fits', value: '20 penalties from 0.001 to 1000, each fitted on CPU' },
              ]}
            />
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-4 pt-12 pb-10 sm:px-8 print:pt-6">
        <h2 className="sr-only">Viewer</h2>
        {loadError ? (
          <Callout tone="caution" title="The example did not load">
            {loadError} Reload the page, or load your own file below.
          </Callout>
        ) : null}
        <div className="shadow-sheet grid overflow-hidden rounded-xl bg-card lg:grid-cols-[20rem_minmax(0,1fr)]">
          <section aria-label="Controls" className="space-y-5 bg-tray px-5 pt-5 pb-6 sm:px-7 print:hidden">
            {doc && fit ? (
              <>
                <div>
                  <ScrubSlider
                    label="Smoothing penalty, λ"
                    value={k}
                    onValueChange={(v) => {
                      setSel(null)
                      setK(v)
                    }}
                    min={0}
                    max={doc.fits.length - 1}
                    step={1}
                    format={(i) => lam(doc.fits[i].lambda_m)}
                    formatScale={(i) => formatLambda(doc.fits[i].lambda_m)}
                  />
                  {ref !== null ? (
                    <p className="mt-2 font-sans text-xs text-ink-2">
                      {doc === example ? "CV fit: the notebook's cross-validation picked " : 'CV fit: the file marks '}
                      <button
                        type="button"
                        onClick={() => {
                          setSel(null)
                          setK(ref)
                        }}
                        className="nums rounded-xs font-medium text-foreground underline underline-offset-2"
                      >
                        {lam(doc.fits[ref].lambda_m)}
                      </button>
                      .
                    </p>
                  ) : null}
                </div>
                <div>
                  <span id="view-label" className="mb-1.5 block font-sans text-sm text-ink-2">
                    Arrows
                  </span>
                  <FluidToggleGroup
                    aria-labelledby="view-label"
                    value={mapView}
                    onValueChange={(v) => {
                      setSel(null)
                      setMapView(v)
                    }}
                    items={[
                      { value: 'net', label: 'Net direction' },
                      { value: 'both', label: 'Both directions' },
                    ]}
                  />
                </div>
                <div>
                  <span id="dir-label" className="mb-1.5 block font-sans text-sm text-ink-2">
                    Arrows point along
                  </span>
                  <FluidToggleGroup
                    aria-labelledby="dir-label"
                    value={dir}
                    onValueChange={(v) => {
                      setSel(null)
                      setDir(v)
                    }}
                    items={[
                      { value: 'lineage', label: 'Lineages' },
                      { value: 'geneflow', label: 'Gene flow' },
                    ]}
                  />
                  <p className="mt-2 font-sans text-xs text-ink-2">
                    {dir === 'lineage'
                      ? "Back in time, as FRAME's own figures draw them."
                      : 'Forward in time: every arrow reversed.'}
                  </p>
                </div>
                <div className="font-sans text-sm">
                  <p className="text-ink-2">Showing</p>
                  <p className="mt-0.5 font-medium text-foreground">{own ? own.name : (doc.title ?? 'Example')}</p>
                  {own ? (
                    <button
                      type="button"
                      onClick={() => {
                        setOwn(null)
                        if (example) choose(example)
                      }}
                      className="mt-1 text-sm text-foreground underline underline-offset-2"
                    >
                      Back to the wolf example
                    </button>
                  ) : null}
                </div>
              </>
            ) : (
              <p className="font-sans text-sm text-ink-2">Loading the fits…</p>
            )}
          </section>

          <section aria-label="Map and numbers" className="min-w-0 px-4 pt-6 pb-6 sm:px-7">
            {doc && fit && stats ? (
              <>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-1 font-sans md:grid-cols-4" aria-live="polite">
                  <Readout
                    label="Pairs at least 2-fold"
                    value={stats.pairs2fold}
                    format={{ maximumFractionDigits: 0 }}
                    suffix={`of ${stats.pairs}`}
                  />
                  <Readout label="Median fold" value={stats.medianFold} format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }} suffix="×" />
                  <Readout label="Largest fold" value={stats.maxFold} format={{ maximumFractionDigits: stats.maxFold >= 10 ? 0 : 2 }} suffix="×" />
                  {ref !== null && stats.flips !== null ? (
                    <Readout
                      label="Reversed vs CV fit"
                      value={stats.flips}
                      format={{ maximumFractionDigits: 0 }}
                      suffix="pairs"
                    />
                  ) : null}
                </dl>

                <Tabs value={tab} onValueChange={(v) => setTab(v as View)} className="mt-4">
                  <FluidTabsList
                    value={tab}
                    aria-label="View"
                    className="print:hidden"
                    items={[
                      { value: 'map', label: 'Map' },
                      { value: 'table', label: 'Table' },
                    ]}
                  />
                  <TabsContent value="map" className="pt-4">
                    <figure>
                      <FrameMap
                        doc={doc}
                        fit={k}
                        view={mapView}
                        dir={dir}
                        land={land}
                        selection={sel}
                        onSelect={(s) => setSel(s)}
                        label={mapLabel}
                      />
                      <figcaption className="mt-3 space-y-3">
                        <ArrowLegend view={mapView} />
                        <p className="max-w-[70ch] font-sans text-sm text-ink-2">
                          <span className="font-semibold text-foreground">Figure 1.</span>{' '}
                          {mapView === 'net'
                            ? `One arrow per neighbouring pair of grid cells, pointing along ${dirWords}, drawn where the larger of the two rates leads. Width and tone grow with the ratio of the two rates.`
                            : `Two arrows per neighbouring pair, one per direction of ${dirWords}, each offset to its right. Width and tone grow with the rate.`}{' '}
                          Grey dots are sampled individuals; the shaded area is the habitat outline FRAME fits inside. Point at an
                          arrow, or tap it, for its numbers.
                        </p>
                      </figcaption>
                    </figure>
                    <div className="mt-3 min-h-10 font-sans text-sm text-ink-2 lg:hidden" aria-live="polite">
                      {sel ? <ArrowNumbers s={sel} doc={doc} dir={dir} /> : null}
                    </div>
                  </TabsContent>
                  <TabsContent value="table" forceMount className="pt-4 data-[state=inactive]:hidden print:block!">
                    <Table className="nums font-sans" regionLabel="Strongest pairs, scrolls sideways">
                      <caption className="mb-2 caption-top text-left text-sm text-ink-2">
                        The 15 most asymmetric cell pairs at {lam(fit.lambda_m)}, arrows along {dirWords}.
                      </caption>
                      <TableHeader>
                        <TableRow>
                          <TableHead>From cell</TableHead>
                          <TableHead>To cell</TableHead>
                          <TableHead className="text-right">Larger rate</TableHead>
                          <TableHead className="text-right">Smaller rate</TableHead>
                          <TableHead className="text-right">Fold</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {strongest.map(({ p, a }) => (
                          <TableRow key={`${p.i}-${p.j}`}>
                            <TableCell>{a.from}</TableCell>
                            <TableCell>{a.to}</TableCell>
                            <TableCell className="text-right">{rate(Math.max(p.mij, p.mji))}</TableCell>
                            <TableCell className="text-right">{rate(Math.min(p.mij, p.mji))}</TableCell>
                            <TableCell className="text-right">{formatFold(a.fold)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    <p className="mt-2 font-sans text-xs text-ink-3">
                      {drawnArrows(doc, k, 'net', dir).length} pairs in all. Rates are FRAME's fitted{' '}
                      <Formula expr={tex`m_{ij}`} /> in its own units.
                    </p>
                  </TabsContent>
                </Tabs>
              </>
            ) : (
              <div className="aspect-[4/3] rounded-lg bg-muted" aria-hidden />
            )}
          </section>
        </div>

        <div className="prose-kit mt-14">
          <h2 className="h2-kit">How to read it</h2>
          <p>
            FRAME fits a rate <Formula expr={tex`m_{ij}`} /> for each direction of each edge between neighbouring grid cells.
            It is the rate at which an ancestral lineage in cell <Formula expr={tex`i`} /> moves to cell{' '}
            <Formula expr={tex`j`} /> when traced back in time
            <FootnoteRef n={3} note={MSPRIME} />, so gene flow forward in time runs the other way, from{' '}
            <Formula expr={tex`j`} /> to <Formula expr={tex`i`} />. The toggle flips every arrow between the two readings.
          </p>
          <p>
            Net direction draws one arrow per pair, from the cell whose outgoing rate is larger, and sizes it by the ratio
          </p>
          <Formula expr={texBlock`\text{fold} = \frac{\max(m_{ij},\, m_{ji})}{\min(m_{ij},\, m_{ji})} \ge 1,`} />
          <p>
            the same quantity as the arrows of FRAME's Difference plot, which use <Formula expr={tex`\log_{10} m_{ij} - \log_{10} m_{ji}`} />
            . Both directions draws every rate against the geometric mean of the fit, the scale of FRAME's Full plot. The
            scales are fixed across the slider, so a thinner arrow at a larger <Formula expr={tex`\lambda`} /> is a smaller
            asymmetry, not a rescaled one. The rates are in FRAME's model units; ratios are unitless.
          </p>
          <p>
            The penalty <Formula expr={tex`\lambda`} /> (<code className="font-mono text-[0.85em]">lamb_m</code> in FRAME)
            pulls neighbouring rates toward each other. Small values let the fit follow the data closely; large values smooth
            the surface until both directions of every edge are nearly equal.
          </p>

          {neighbours && ref !== null && doc ? (
            <>
              <h2 className="h2-kit">What one step of the penalty changes</h2>
              <p>
                At the cross-validated {lam(doc.fits[ref].lambda_m)}, {neighbours[2].pairs2fold} of {neighbours[2].pairs} cell
                pairs have one rate at least twice the other. One grid step either side ({lam(doc.fits[ref - 1].lambda_m)} and{' '}
                {lam(doc.fits[ref + 1].lambda_m)}), {neighbours[0].flips} and {neighbours[1].flips} pairs reverse their net
                direction; among the {neighbours[2].pairs2fold} two-fold pairs, {neighbours[0].flipsStrong} and{' '}
                {neighbours[1].flipsStrong} do. Further out the picture changes faster: at {lam(doc.fits[0].lambda_m)}{' '}
                {fitStats(doc, 0, ref).flips} pairs differ, and at {lam(doc.fits[doc.fits.length - 1].lambda_m)} the largest
                fold left is {formatFold(fitStats(doc, doc.fits.length - 1, ref).maxFold)}.
              </p>
              {doc === example ? (
                <Callout tone="note" title="How these fits were made">
                  Each fit repeats the notebook's last step: a warm-up fit at λ = 1000, then a fit at the chosen λ started from it
                  with the stricter tolerance. Cross-validation was not rerun; its choice of 0.0183 is the notebook's. Fitting the
                  same λ twice can move single rates by a few tenths of a percent, so treat a pair that reverses with a fold near
                  1 as a tie.
                </Callout>
              ) : null}
            </>
          ) : null}
        </div>

        <section aria-labelledby="own-title" className="mt-16">
          <div className="prose-kit">
            <h2 id="own-title" className="h2-kit">
              Load your own fits
            </h2>
            <p>
              The viewer reads one JSON file: one FRAME graph, fitted at one or more penalties. Nothing is uploaded; the file
              stays in your browser.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3 print:hidden">
            <input
              ref={fileInput}
              id="own-file"
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(e) => openFile(e.target.files?.[0])}
            />
            <label
              htmlFor="own-file"
              className="inline-flex h-10 cursor-pointer items-center rounded-md bg-primary px-4 font-sans text-sm font-medium text-primary-foreground has-[:focus-visible]:outline-2"
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  fileInput.current?.click()
                }
              }}
              tabIndex={0}
            >
              Choose a JSON file
            </label>
            {own ? <span className="font-sans text-sm text-ink-2">Showing {own.name}</span> : null}
          </div>
          {fileError ? (
            <p role="alert" className="mt-3 max-w-[70ch] font-sans text-sm text-foreground">
              {fileError}
            </p>
          ) : null}
          <div className="prose-kit mt-8">
            <h3>The format</h3>
            <pre className="overflow-x-auto rounded-lg bg-muted px-4 py-3 font-mono text-[0.8rem] leading-relaxed">
              {FORMAT_TEXT}
            </pre>
            <p>
              Node indices count from 0. <code className="font-mono text-[0.85em]">m</code> is aligned with{' '}
              <code className="font-mono text-[0.85em]">edges</code>, and each fit lists its rates in that one order. Arrows are
              drawn for pairs with an edge in both directions.
            </p>
            <h3>Writing it from a FRAME session</h3>
            <p>
              After the notebook's setup (<code className="font-mono text-[0.85em]">grid</code>,{' '}
              <code className="font-mono text-[0.85em]">coord</code>, <code className="font-mono text-[0.85em]">outer</code>) and
              each <code className="font-mono text-[0.85em]">sp_digraph.fit</code>, this writes the file. We ran it on two real
              fits of the wolf data and checked the result against the fits shown above.
            </p>
            <pre className="overflow-x-auto rounded-lg bg-muted px-4 py-3 font-mono text-[0.8rem] leading-relaxed">{snippet}</pre>
          </div>
        </section>

        <section aria-labelledby="notes-title" className="mt-16">
          <h2 id="notes-title" className="h2-kit">
            Sources
          </h2>
          <div className="mt-4 max-w-[70ch]">
            <NoteList notes={NOTES} />
          </div>
        </section>
      </main>

      <footer className="mt-10 bg-band print:hidden">
        <div className="mx-auto flex max-w-6xl px-4 py-8 text-sm text-ink-3 sm:px-8">
          <p>
            Drawn in your browser from the fits listed above. Files you load are not sent anywhere. Source and writer:{' '}
            <a href="https://github.com/themilan1337/frame-migration-viewer">github.com/themilan1337/frame-migration-viewer</a>.
          </p>
        </div>
      </footer>
    </div>
  )
}

const FORMAT_TEXT = `{
  "format": "frame-viewer",
  "version": 1,
  "title": "optional name",
  "nodes": [[lon, lat], ...],        // grid cells, in degrees
  "edges": [[i, j], ...],            // every directed edge
  "fits": [
    { "lambda_m": 0.0183,
      "train_loss": -784857.6,       // optional
      "m": [m_ij, ...] }             // FRAME's M[i, j], one per edge
  ],
  "samples": [[lon, lat], ...],      // optional
  "outline": [[lon, lat], ...],      // optional habitat polygon
  "cv_lambda_m": 0.0183              // optional, marks the CV choice
}`
