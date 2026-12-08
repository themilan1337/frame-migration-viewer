/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { closestFit, fitStats, geoMean, laea, netArrow, pairs, parseViewerDoc, type ViewerDoc } from './frame'

const tiny = (): ViewerDoc => ({
  format: 'frame-viewer',
  version: 1,
  nodes: [
    [-100, 50],
    [-99, 50],
    [-99.5, 51],
  ],
  edges: [
    [0, 1],
    [1, 0],
    [1, 2],
    [2, 1],
  ],
  fits: [
    { lambda_m: 10, m: [1, 1.5, 1, 1.2] },
    { lambda_m: 1, m: [2, 1, 1, 4] },
  ],
  cv_lambda_m: 1,
})

describe('parseViewerDoc', () => {
  it('sorts fits by lambda', () => {
    expect(parseViewerDoc(tiny()).fits.map((f) => f.lambda_m)).toEqual([1, 10])
  })
  it.each([
    [(d: ViewerDoc) => Object.assign(d, { format: 'feems' }), 'format'],
    [(d: ViewerDoc) => d.edges.push([0, 7]), 'node indices'],
    [(d: ViewerDoc) => d.fits[0].m.pop(), 'one rate per edge'],
    [(d: ViewerDoc) => (d.fits[0].m[0] = 0), 'positive'],
    [(d: ViewerDoc) => (d.nodes[0] = [200, 50]), 'lon, lat'],
  ])('names the problem (%#)', (change, message) => {
    const d = tiny()
    change(d)
    expect(() => parseViewerDoc(d)).toThrow(message)
  })
})

describe('pairs and arrows', () => {
  const doc = parseViewerDoc(tiny())
  it('gives log10(m_ij / m_ji) per pair', () => {
    const [a, b] = pairs(doc, 0)
    expect(a.logRatio).toBeCloseTo(Math.log10(2))
    expect(b.logRatio).toBeCloseTo(Math.log10(0.25))
  })
  it('points lineages toward the larger rate and gene flow the other way', () => {
    const [a, b] = pairs(doc, 0)
    expect(netArrow(a, 'lineage')).toMatchObject({ from: 0, to: 1 })
    expect(netArrow(a, 'geneflow')).toMatchObject({ from: 1, to: 0 })
    expect(netArrow(b, 'lineage')).toMatchObject({ from: 2, to: 1 })
    expect(netArrow(b, 'lineage').fold).toBeCloseTo(4)
  })
  it('counts flips against the reference fit', () => {
    const s = fitStats(doc, 1, closestFit(doc, doc.cv_lambda_m))
    expect(s).toMatchObject({ pairs: 2, pairs2fold: 0, flips: 1, flipsStrong: 1, strongInRef: 2 })
    expect(fitStats(doc, 0, 0)).toMatchObject({ flips: 0, pairs2fold: 2 })
  })
  it('takes the geometric mean', () => {
    expect(geoMean([1, 100])).toBeCloseTo(10)
  })
})

describe('laea', () => {
  it('puts the centre at the origin and east to the right, north up', () => {
    const p = laea(-100, 60)
    expect(p([-100, 60])[0]).toBeCloseTo(0)
    expect(p([-90, 60])[0]).toBeGreaterThan(0)
    expect(p([-100, 70])[1]).toBeGreaterThan(0)
  })
})

describe('the shipped wolf file', () => {
  // The same numbers as results/lambda_summary.csv, written by the Python export.
  const doc = parseViewerDoc(JSON.parse(readFileSync(new URL('../../public/data/wolf-frame.json', import.meta.url), 'utf8')))
  const ref = closestFit(doc, doc.cv_lambda_m)
  it('has the cross-validated fit', () => {
    expect(ref).not.toBeNull()
    expect(doc.fits[ref!].lambda_m).toBe(0.0183)
  })
  it('matches the Python summary one step either side of it', () => {
    const below = fitStats(doc, ref! - 1, ref)
    const above = fitStats(doc, ref! + 1, ref)
    expect([below.flips, below.flipsStrong]).toEqual([10, 0])
    expect([above.flips, above.flipsStrong]).toEqual([14, 3])
    expect(fitStats(doc, ref!, ref)).toMatchObject({ pairs: 199, pairs2fold: 90 })
  })
})
