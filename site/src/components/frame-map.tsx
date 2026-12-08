import { useMemo, useRef, useState } from 'react'
import {
  centre,
  type Direction,
  formatFold,
  geoMean,
  laea,
  type LonLat,
  netArrow,
  type Pair,
  pairs,
  type ViewerDoc,
} from '@/lib/frame'

export type MapView = 'net' | 'both'

/** Folds at or above this are drawn at full width and tone. */
export const FOLD_CAP = 10
const W = 1000
/** Width factor of arrows in the both-directions view. */
export const WIDTH_BOTH = 0.7

interface Geometry {
  xy: [number, number][]
  outline: string | null
  land: string
  samples: [number, number][]
  viewBox: string
  height: number
  unit: number
}

/** Project once per file: nodes, habitat outline, samples and the land around them. */
function useGeometry(doc: ViewerDoc, land: LonLat[][] | null): Geometry {
  return useMemo(() => {
    const c = centre(doc.nodes)
    const proj = laea(c[0], c[1])
    const raw = (p: LonLat) => {
      const [x, y] = proj(p)
      return [x, -y] as [number, number]
    }
    const pts = [...doc.nodes, ...(doc.outline ?? [])].map(raw)
    const xs = pts.map((p) => p[0])
    const ys = pts.map((p) => p[1])
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const pad = 0.06 * Math.max(x1 - x0, y1 - y0)
    const s = W / (x1 - x0 + 2 * pad)
    const height = Math.round((y1 - y0 + 2 * pad) * s)
    const to = (p: LonLat): [number, number] => {
      const [x, y] = raw(p)
      return [(x - x0 + pad) * s, (y - y0 + pad) * s]
    }
    const path = (ring: LonLat[]) =>
      'M' + ring.map((p) => to(p).map((v) => v.toFixed(1)).join(',')).join('L') + 'Z'
    const r = Math.PI / 180
    const s0 = Math.sin(c[1] * r)
    const c0 = Math.cos(c[1] * r)
    // Rings that reach the far side of the globe would wrap around the projection's edge; none of them is near the data.
    const near = (ring: LonLat[]) =>
      ring.every(([lo, la]) => s0 * Math.sin(la * r) + c0 * Math.cos(la * r) * Math.cos((lo - c[0]) * r) > -0.5)
    const xy = doc.nodes.map(to)
    // Typical edge length, so arrowheads and hit areas scale with the grid.
    const lens = doc.edges.map(([i, j]) => Math.hypot(xy[i][0] - xy[j][0], xy[i][1] - xy[j][1])).sort((a, b) => a - b)
    return {
      xy,
      outline: doc.outline ? path(doc.outline) : null,
      land: land ? land.filter(near).map(path).join('') : '',
      samples: (doc.samples ?? []).map(to),
      viewBox: `0 0 ${W} ${height}`,
      height,
      unit: lens[Math.floor(lens.length / 2)] || 40,
    }
  }, [doc, land])
}

/** 0 at no asymmetry (or the smallest rate), 1 at the cap: drives width and tone together. */
const level = (fold: number) => Math.min(1, Math.log10(fold) / Math.log10(FOLD_CAP))

function arrowShape(a: [number, number], b: [number, number], t: number, unit: number, bend = 0) {
  // The two-way view draws twice the arrows in the same space, so each is thinner.
  const thin = bend ? WIDTH_BOTH : 1
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = Math.hypot(dx, dy)
  const ux = dx / len
  const uy = dy / len
  // Perpendicular to the right of travel; `bend` pushes the line there so the two directions of a pair separate.
  const nx = -uy
  const ny = ux
  const w = thin * unit * (0.03 + 0.11 * t)
  const head = thin * unit * 0.16 + w * 1.6
  const s = 0.2
  const e = 0.8
  const off = bend * unit * 0.12
  const p0 = [a[0] + dx * s + nx * off, a[1] + dy * s + ny * off]
  const tip = [a[0] + dx * e + nx * off, a[1] + dy * e + ny * off]
  const base = [tip[0] - ux * head, tip[1] - uy * head]
  const hw = head * 0.55
  return {
    line: `M${p0[0].toFixed(1)},${p0[1].toFixed(1)}L${base[0].toFixed(1)},${base[1].toFixed(1)}`,
    head: `M${tip[0].toFixed(1)},${tip[1].toFixed(1)}L${(base[0] + nx * hw).toFixed(1)},${(base[1] + ny * hw).toFixed(1)}L${(base[0] - nx * hw).toFixed(1)},${(base[1] - ny * hw).toFixed(1)}Z`,
    hit: `M${p0[0].toFixed(1)},${p0[1].toFixed(1)}L${tip[0].toFixed(1)},${tip[1].toFixed(1)}`,
    width: w,
  }
}

export interface Selection {
  pair: Pair
  /** Which arrow of the pair: the net one, or one direction in the both-directions view. */
  from: number
  to: number
  x: number
  y: number
  /** Width of the map box when the arrow was picked, to keep the tip inside it. */
  w: number
}

export interface DrawnArrow {
  key: string
  pair: Pair
  from: number
  to: number
  t: number
}

export function drawnArrows(doc: ViewerDoc, fit: number, view: MapView, dir: Direction): DrawnArrow[] {
  const ps = pairs(doc, fit)
  if (view === 'net') {
    return ps.map((p) => {
      const a = netArrow(p, dir)
      return { key: `${p.i}-${p.j}`, pair: p, from: a.from, to: a.to, t: level(a.fold) }
    })
  }
  // Both directions: one arrow per directed rate, levelled against the fit's geometric mean (FRAME's Full plot),
  // so 1/FOLD_CAP of the mean is thinnest and FOLD_CAP times the mean is widest.
  const g = geoMean(doc.fits[fit].m)
  const scale = (m: number) => Math.min(1, Math.max(0, (Math.log10(m / g) + 1) / 2))
  return ps.flatMap((p) => {
    // Lineages move i -> j at m_ij; gene flow forward in time moves the other way at the same rate.
    const ij = dir === 'lineage' ? [p.i, p.j] : [p.j, p.i]
    const ji = dir === 'lineage' ? [p.j, p.i] : [p.i, p.j]
    return [
      { key: `${p.i}-${p.j}`, pair: p, from: ij[0], to: ij[1], t: scale(p.mij) },
      { key: `${p.j}-${p.i}`, pair: p, from: ji[0], to: ji[1], t: scale(p.mji) },
    ]
  })
}

export function FrameMap({
  doc,
  fit,
  view,
  dir,
  land,
  selection,
  onSelect,
  label,
}: {
  doc: ViewerDoc
  fit: number
  view: MapView
  dir: Direction
  land: LonLat[][] | null
  selection: Selection | null
  onSelect: (s: Selection | null, pinned: boolean) => void
  label: string
}) {
  const g = useGeometry(doc, land)
  const box = useRef<HTMLDivElement>(null)
  const [pinned, setPinned] = useState(false)
  const arrows = useMemo(() => drawnArrows(doc, fit, view, dir), [doc, fit, view, dir])
  const pairsDrawn = useMemo(() => pairs(doc, fit), [doc, fit])

  const select = (a: DrawnArrow, e: React.PointerEvent | React.MouseEvent, pin: boolean) => {
    const r = box.current!.getBoundingClientRect()
    onSelect({ pair: a.pair, from: a.from, to: a.to, x: e.clientX - r.left, y: e.clientY - r.top, w: r.width }, pin)
  }
  const isSel = (a: DrawnArrow) => selection !== null && selection.from === a.from && selection.to === a.to

  return (
    <div ref={box} className="relative">
      <svg
        viewBox={g.viewBox}
        role="img"
        aria-label={label}
        className="block h-auto w-full touch-manipulation select-none"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setPinned(false)
            onSelect(null, false)
          }
        }}
      >
        <path d={g.land} className="fill-[color-mix(in_oklab,var(--foreground)_5%,transparent)]" />
        {g.outline ? <path d={g.outline} className="fill-[color-mix(in_oklab,var(--foreground)_10%,transparent)]" /> : null}
        {/* The graph itself, faint: every node pair FRAME fits. */}
        <g className="stroke-[color-mix(in_oklab,var(--foreground)_14%,transparent)]" strokeWidth={1}>
          {pairsDrawn.map((p) => (
            <line key={`${p.i}-${p.j}`} x1={g.xy[p.i][0]} y1={g.xy[p.i][1]} x2={g.xy[p.j][0]} y2={g.xy[p.j][1]} />
          ))}
        </g>
        <g className="fill-ink-3">
          {g.samples.map((p, k) => (
            <circle key={k} cx={p[0]} cy={p[1]} r={2.6} />
          ))}
        </g>
        <g className="text-foreground" style={{ opacity: selection ? 0.45 : 1 }}>
          {arrows.map((a) => {
            const s = arrowShape(g.xy[a.from], g.xy[a.to], a.t, g.unit, view === 'both' ? 1 : 0)
            const op = 0.28 + 0.72 * a.t
            return (
              <g key={a.key} opacity={op}>
                <path d={s.line} stroke="currentColor" strokeWidth={s.width} strokeLinecap="round" fill="none" />
                <path d={s.head} fill="currentColor" />
              </g>
            )
          })}
        </g>
        {selection
          ? arrows.filter(isSel).map((a) => {
              const s = arrowShape(g.xy[a.from], g.xy[a.to], Math.max(a.t, 0.35), g.unit, view === 'both' ? 1 : 0)
              return (
                <g key="sel" className="text-foreground">
                  <path d={s.line} stroke="currentColor" strokeWidth={s.width} strokeLinecap="round" fill="none" />
                  <path d={s.head} fill="currentColor" />
                </g>
              )
            })
          : null}
        {/* Wide transparent strokes: what the pointer and the finger hit. */}
        <g stroke="transparent" fill="none" strokeLinecap="round">
          {arrows.map((a) => {
            const s = arrowShape(g.xy[a.from], g.xy[a.to], a.t, g.unit, view === 'both' ? 1 : 0)
            return (
              <path
                key={a.key}
                d={s.hit}
                strokeWidth={g.unit * (view === 'both' ? 0.22 : 0.4)}
                className="cursor-pointer"
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse' && !pinned) select(a, e, false)
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse' && !pinned) onSelect(null, false)
                }}
                onClick={(e) => {
                  setPinned(true)
                  select(a, e, true)
                }}
              />
            )
          })}
        </g>
      </svg>
      {selection ? <ArrowTip s={selection} doc={doc} dir={dir} /> : null}
    </div>
  )
}

function lonlat([lo, la]: LonLat) {
  return `${Math.abs(la).toFixed(1)}°${la >= 0 ? 'N' : 'S'} ${Math.abs(lo).toFixed(1)}°${lo >= 0 ? 'E' : 'W'}`
}

/** Numbers for one arrow, set on a floating sheet next to the pointer. */
function ArrowTip({ s, doc, dir }: { s: Selection; doc: ViewerDoc; dir: Direction }) {
  const left = Math.min(Math.max(8, s.x + 14), s.w - 248)
  return (
    <div
      role="status"
      className="shadow-float pointer-events-none absolute z-10 w-60 rounded-lg bg-popover px-3.5 py-3 font-sans text-xs text-ink-2"
      style={{ left, top: Math.max(8, s.y + 14) }}
    >
      <ArrowNumbers s={s} doc={doc} dir={dir} />
    </div>
  )
}

export function ArrowNumbers({ s, doc, dir }: { s: Pick<Selection, 'pair' | 'from' | 'to'>; doc: ViewerDoc; dir: Direction }) {
  const p = s.pair
  const fmt = (v: number) => (v >= 1000 ? Math.round(v).toLocaleString('en') : v.toPrecision(3))
  const fold = 10 ** Math.abs(p.logRatio)
  const what = dir === 'lineage' ? 'Lineages, back in time' : 'Gene flow, forward in time'
  return (
    <>
      <p className="font-medium text-foreground">
        {what}: cell {s.from} to cell {s.to}
      </p>
      <p className="mt-0.5 text-ink-3">
        {lonlat(doc.nodes[s.from])} to {lonlat(doc.nodes[s.to])}
      </p>
      <dl className="nums mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5">
        <dt>
          m<sub>{p.i},{p.j}</sub> (lineages {p.i} to {p.j})
        </dt>
        <dd className="text-right text-foreground">{fmt(p.mij)}</dd>
        <dt>
          m<sub>{p.j},{p.i}</sub> (lineages {p.j} to {p.i})
        </dt>
        <dd className="text-right text-foreground">{fmt(p.mji)}</dd>
        <dt>Larger over smaller</dt>
        <dd className="text-right font-semibold text-foreground">{formatFold(fold)}</dd>
      </dl>
    </>
  )
}
