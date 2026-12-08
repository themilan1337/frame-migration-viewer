// The viewer's file format (frame-viewer, version 1) and everything the page computes from it.
// The Python side (src/frame_viewer/export.py) writes the same format and runs the same checks.

export type LonLat = [number, number]

export interface Fit {
  lambda_m: number
  train_loss?: number
  /** m[k] is FRAME's fitted M[i, j] for edges[k] = [i, j]. */
  m: number[]
}

export interface ViewerDoc {
  format: 'frame-viewer'
  version: 1
  title?: string
  nodes: LonLat[]
  edges: [number, number][]
  fits: Fit[]
  samples?: LonLat[]
  outline?: LonLat[]
  cv_lambda_m?: number
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isLonLat = (p: unknown): p is LonLat =>
  Array.isArray(p) && p.length >= 2 && isNum(p[0]) && isNum(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90

/** Check a parsed file; throws an Error whose message says what is wrong. Fits come back sorted by lambda_m. */
export function parseViewerDoc(raw: unknown): ViewerDoc {
  const d = raw as Record<string, unknown>
  if (!d || typeof d !== 'object' || d.format !== 'frame-viewer') throw new Error('"format" must be "frame-viewer".')
  if (d.version !== 1) throw new Error('"version" must be 1.')
  const { nodes, edges, fits } = d
  if (!Array.isArray(nodes) || nodes.length < 2) throw new Error('"nodes" must list at least two [lon, lat] pairs.')
  nodes.forEach((p, i) => {
    if (!isLonLat(p)) throw new Error(`node ${i} is not [lon, lat] in degrees.`)
  })
  const n = nodes.length
  if (!Array.isArray(edges) || edges.length === 0) throw new Error('"edges" must list [i, j] node pairs.')
  edges.forEach((e, k) => {
    if (!Array.isArray(e) || e.length !== 2 || !e.every((x) => Number.isInteger(x) && x >= 0 && x < n))
      throw new Error(`edge ${k} must be two node indices from 0 to ${n - 1}.`)
    if (e[0] === e[1]) throw new Error(`edge ${k} is a self-loop.`)
  })
  if (!Array.isArray(fits) || fits.length === 0) throw new Error('"fits" must hold at least one fit.')
  for (const f of fits as Record<string, unknown>[]) {
    const lam = f?.lambda_m
    if (!isNum(lam) || lam <= 0) throw new Error('Every fit needs a positive "lambda_m".')
    const m = f.m
    if (!Array.isArray(m) || m.length !== edges.length)
      throw new Error(`Fit at lambda_m = ${lam}: "m" must have one rate per edge (${edges.length}).`)
    if (!m.every((v) => isNum(v) && v > 0)) throw new Error(`Fit at lambda_m = ${lam}: every rate must be a positive number.`)
  }
  for (const key of ['samples', 'outline'] as const) {
    const v = d[key]
    if (v !== undefined && (!Array.isArray(v) || !v.every(isLonLat))) throw new Error(`"${key}" must list [lon, lat] pairs.`)
  }
  if (d.cv_lambda_m !== undefined && !isNum(d.cv_lambda_m)) throw new Error('"cv_lambda_m" must be a number.')
  const doc = d as unknown as ViewerDoc
  return { ...doc, fits: [...doc.fits].sort((a, b) => a.lambda_m - b.lambda_m) }
}

/** One node pair with edges both ways. logRatio = log10(m_ij / m_ji). */
export interface Pair {
  i: number
  j: number
  mij: number
  mji: number
  logRatio: number
}

export function pairs(doc: ViewerDoc, fitIndex: number): Pair[] {
  const m = doc.fits[fitIndex].m
  const rate = new Map<string, number>()
  doc.edges.forEach(([i, j], k) => rate.set(`${i},${j}`, m[k]))
  const out: Pair[] = []
  for (const [i, j] of doc.edges) {
    const back = rate.get(`${j},${i}`)
    if (i < j && back !== undefined) {
      const mij = rate.get(`${i},${j}`)!
      out.push({ i, j, mij, mji: back, logRatio: Math.log10(mij / back) })
    }
  }
  return out
}

export type Direction = 'lineage' | 'geneflow'

/**
 * The net arrow of a pair. FRAME's M[i, j] is the rate at which a lineage in cell i moves to cell j, back in time
 * (the msprime convention FRAME's simulator uses), so lineages net-move toward the larger rate and gene flow,
 * forward in time, runs the other way.
 */
export function netArrow(p: Pair, dir: Direction): { from: number; to: number; fold: number } {
  const lineageFrom = p.logRatio >= 0 ? p.i : p.j
  const lineageTo = lineageFrom === p.i ? p.j : p.i
  const fold = 10 ** Math.abs(p.logRatio)
  return dir === 'lineage' ? { from: lineageFrom, to: lineageTo, fold } : { from: lineageTo, to: lineageFrom, fold }
}

/** Geometric mean of a fit's rates: FRAME's colour bar shows log10(m / this). */
export function geoMean(m: number[]): number {
  return 10 ** (m.reduce((s, v) => s + Math.log10(v), 0) / m.length)
}

export function median(xs: number[]): number {
  const a = [...xs].sort((x, y) => x - y)
  const h = Math.floor(a.length / 2)
  return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2
}

export interface FitStats {
  pairs: number
  medianFold: number
  maxFold: number
  pairs2fold: number
  /** Pairs whose net direction differs from the reference fit; null without a reference. */
  flips: number | null
  /** The same, among pairs that are at least 2-fold in the reference fit. */
  flipsStrong: number | null
  strongInRef: number | null
}

export function fitStats(doc: ViewerDoc, k: number, ref: number | null): FitStats {
  const ps = pairs(doc, k)
  const abs = ps.map((p) => Math.abs(p.logRatio))
  const two = Math.log10(2)
  let flips: number | null = null
  let flipsStrong: number | null = null
  let strongInRef: number | null = null
  if (ref !== null) {
    const rp = new Map(pairs(doc, ref).map((p) => [`${p.i},${p.j}`, p.logRatio]))
    flips = 0
    flipsStrong = 0
    strongInRef = [...rp.values()].filter((r) => Math.abs(r) >= two).length
    for (const p of ps) {
      const r = rp.get(`${p.i},${p.j}`)
      if (r === undefined || r >= 0 === p.logRatio >= 0) continue
      flips++
      if (Math.abs(r) >= two) flipsStrong++
    }
  }
  return {
    pairs: ps.length,
    medianFold: ps.length ? 10 ** median(abs) : 1,
    maxFold: ps.length ? 10 ** Math.max(...abs) : 1,
    pairs2fold: abs.filter((a) => a >= two).length,
    flips,
    flipsStrong,
    strongInRef,
  }
}

/** Index of the fit whose lambda_m is closest (on a log scale) to lambda, or null. */
export function closestFit(doc: ViewerDoc, lambda: number | undefined): number | null {
  if (lambda === undefined) return null
  let best = 0
  doc.fits.forEach((f, k) => {
    if (Math.abs(Math.log(f.lambda_m / lambda)) < Math.abs(Math.log(doc.fits[best].lambda_m / lambda))) best = k
  })
  return Math.abs(Math.log(doc.fits[best].lambda_m / lambda)) < 1e-6 ? best : null
}

/** Lambert azimuthal equal-area projection centred on (lon0, lat0); returns x east, y north, in radians of arc. */
export function laea(lon0: number, lat0: number) {
  const r = Math.PI / 180
  const s0 = Math.sin(lat0 * r)
  const c0 = Math.cos(lat0 * r)
  return ([lon, lat]: LonLat): [number, number] => {
    const l = (lon - lon0) * r
    const p = lat * r
    const k = Math.sqrt(2 / (1 + s0 * Math.sin(p) + c0 * Math.cos(p) * Math.cos(l)))
    return [k * Math.cos(p) * Math.sin(l), k * (c0 * Math.sin(p) - s0 * Math.cos(p) * Math.cos(l))]
  }
}

/** Centre of a set of points: mean latitude, and the longitude mean taken on the circle (safe across 180°). */
export function centre(points: LonLat[]): LonLat {
  const r = Math.PI / 180
  let x = 0
  let y = 0
  let lat = 0
  for (const [lo, la] of points) {
    x += Math.cos(lo * r)
    y += Math.sin(lo * r)
    lat += la
  }
  return [Math.atan2(y, x) / r, lat / points.length]
}

export function formatLambda(v: number): string {
  return String(Number(v.toPrecision(3)))
}

export function formatFold(v: number): string {
  return v >= 10 ? `${Math.round(v)}×` : `${v.toFixed(2)}×`
}
