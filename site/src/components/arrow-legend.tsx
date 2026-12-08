import { FOLD_CAP, type MapView, WIDTH_BOTH } from '@/components/frame-map'

/** Sample arrows at fixed levels, drawn the way the map draws them (width and tone rise together). */
export function ArrowLegend({ view }: { view: MapView }) {
  const items =
    view === 'net'
      ? [
          { t: Math.log10(1.25), label: '1.25×' },
          { t: Math.log10(2), label: '2×' },
          { t: Math.log10(4), label: '4×' },
          { t: 1, label: `${FOLD_CAP}× or more` },
        ]
      : [
          { t: 0, label: `${1 / FOLD_CAP}× or less` },
          { t: 0.25, label: '0.3×' },
          { t: 0.5, label: '1×' },
          { t: 0.75, label: '3×' },
          { t: 1, label: `${FOLD_CAP}× or more` },
        ]
  const unit = 40
  const thin = view === 'net' ? 1 : WIDTH_BOTH
  return (
    <div className="font-sans text-xs text-ink-2">
      <p className="mb-2 text-sm font-medium text-foreground">
        {view === 'net' ? 'Larger rate over smaller, per cell pair' : 'Rate over the geometric mean of all rates in this fit'}
      </p>
      <ul className="flex flex-wrap items-end gap-x-5 gap-y-2">
        {items.map(({ t, label }) => {
          const w = thin * unit * (0.03 + 0.11 * t)
          const head = thin * unit * 0.16 + w * 1.6
          return (
            <li key={label} className="flex items-center gap-2">
              <svg width={44} height={18} viewBox="0 0 44 18" aria-hidden className="text-foreground">
                <g opacity={0.28 + 0.72 * t}>
                  <path d={`M3,9L${41 - head},9`} stroke="currentColor" strokeWidth={w} strokeLinecap="round" />
                  <path d={`M41,9L${41 - head},${9 - head * 0.55}L${41 - head},${9 + head * 0.55}Z`} fill="currentColor" />
                </g>
              </svg>
              <span className="nums">{label}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
