import NumberFlow, { type Format } from '@number-flow/react'

const PERCENT: Format = { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }

/** A change in percentage points for percent values, otherwise a signed number in the value's own format. */
function delta(value: number, previous: number, format: Format) {
  const d = value - previous
  if (format.style === 'percent') return `${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d * 100).toFixed(1)} points`
  return new Intl.NumberFormat('en', { ...format, signDisplay: 'exceptZero' }).format(d).replace('-', '−')
}

/**
 * A live number with its label. Digits roll to the new value, which shows the reader what changed; NumberFlow
 * skips the roll under prefers-reduced-motion. `previous` adds the diff line after an assumption changes: the
 * old value struck in the replaced-row colours of the diff table, then the signed change.
 * `layout="row"` puts label and value on one line, for paired comparisons.
 */
export function Readout({
  label,
  value,
  format = PERCENT,
  suffix,
  previous,
  swatch,
  layout = 'stack',
}: {
  label: string
  value: number
  format?: Format
  suffix?: string
  previous?: number
  swatch?: string
  layout?: 'stack' | 'row'
}) {
  const changed = previous !== undefined && previous !== value
  const text = (v: number) => new Intl.NumberFormat('en', format).format(v)
  const key = swatch ? <span aria-hidden className="inline-block h-0.5 w-4 shrink-0 rounded-full" style={{ background: swatch }} /> : null
  if (layout === 'row') {
    return (
      <div className="flex items-baseline justify-between gap-4 py-1.5">
        <dt className="flex items-center gap-2 text-sm text-ink-2">
          {key}
          {label}
        </dt>
        <dd className="nums text-2xl font-semibold leading-none tracking-[-0.02em] text-foreground">
          <NumberFlow value={value} format={format} />
        </dd>
      </div>
    )
  }
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-2 text-sm text-ink-2">
        {key}
        {label}
      </dt>
      <dd className="mt-1.5 flex items-baseline gap-1.5 text-foreground">
        <span className="nums text-[1.75rem] font-semibold leading-none tracking-[-0.025em]">
          <NumberFlow value={value} format={format} />
        </span>
        {suffix ? <span className="text-sm text-ink-2">{suffix}</span> : null}
      </dd>
      {/* Reserve the line so readouts do not jump when a diff appears. */}
      <dd className="mt-1.5 flex h-5 items-center gap-1.5 text-xs text-ink-2">
        {changed ? (
          <>
            <span className="sr-only">Before the last change: </span>
            <span className="nums rounded-xs bg-removed-wash px-1 text-removed-ink line-through decoration-[color-mix(in_srgb,currentColor_55%,transparent)]">
              {text(previous)}
            </span>
            <span className="nums">{delta(value, previous, format)}</span>
          </>
        ) : null}
      </dd>
    </div>
  )
}
