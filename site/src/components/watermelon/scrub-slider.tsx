// Scrub Slider from Watermelon UI, https://ui.watermelon.sh/animated-components/scrub-slider
// (registry https://registry.watermelon.sh/r/scrub-slider.json)
// MIT, Copyright (c) 2026 Watermelon Platform Contributors, see licenses/watermelon-ui-LICENSE.txt at the repository root.
// Modified for this viewer (22 Nov 2026): the pointer handling is replaced by Radix Slider (keyboard, ARIA,
// steps, touch); a visible label, min/max and labelled major ticks were added; page tokens instead of fixed greys;
// ticks left of the thumb are inked so the value reads as a proportion. Kept from Watermelon: the row of ticks
// with a bar for a thumb, the thumb stretching while dragged, and the value badge that lifts on a spring.
// See THIRD_PARTY.md.
import { motion } from 'motion/react'
import { Slider as SliderPrimitive } from 'radix-ui'
import { useEffect, useId, useState } from 'react'
import { cn } from '@/lib/utils'

const SPRING = { type: 'spring', stiffness: 200, damping: 25 } as const
/** Half the thumb's hit box (w-6). Radix keeps the thumb's centre this far inside both ends, so the ticks do too. */
const HALF_THUMB = 12

/**
 * A stepped slider drawn as a ruler: one tick per step, the major ones labelled. The value is in the label row;
 * while the thumb is dragged or focused from the keyboard, a badge above it repeats the value where the finger
 * would otherwise hide it.
 */
export function ScrubSlider({
  label,
  value,
  onValueChange,
  min,
  max,
  step,
  format = String,
  formatScale = String,
  isMajor = () => false,
  className,
}: {
  label: string
  value: number
  onValueChange: (value: number) => void
  min: number
  max: number
  step: number
  /** Text for the value, the badge and aria-valuetext. */
  format?: (value: number) => string
  /** Text for the scale labels under the track (min, major ticks, max). */
  formatScale?: (value: number) => string
  /** Major ticks are taller and labelled under the track. */
  isMajor?: (value: number) => boolean
  className?: string
}) {
  const labelId = useId()
  const [dragging, setDragging] = useState(false)
  const [keyboard, setKeyboard] = useState(false)

  useEffect(() => {
    if (!dragging) return
    const up = () => setDragging(false)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [dragging])

  const count = Math.round((max - min) / step) + 1
  const ticks = Array.from({ length: count }, (_, i) => Number((min + i * step).toFixed(6)))
  const at = (v: number) => ((v - min) / (max - min)) * 100
  const scale = ticks.filter((v, i) => i === 0 || i === count - 1 || isMajor(v))
  const lifted = dragging || keyboard

  return (
    <div className={cn('font-sans', className)}>
      <div className="mb-1 flex items-baseline justify-between gap-4">
        <span id={labelId} className="text-sm font-medium text-foreground">
          {label}
        </span>
        <span className="nums text-sm text-ink-2" aria-hidden>
          {format(value)}
        </span>
      </div>
      <SliderPrimitive.Root
        value={[value]}
        onValueChange={([v]) => onValueChange(v)}
        min={min}
        max={max}
        step={step}
        onPointerDown={() => setDragging(true)}
        className="relative flex h-12 w-full cursor-pointer touch-none select-none items-center"
      >
        <SliderPrimitive.Track className="relative h-full grow">
          <div aria-hidden className="absolute inset-y-2.5" style={{ left: HALF_THUMB, right: HALF_THUMB }}>
            {ticks.map((v) => {
              const major = isMajor(v)
              return (
                <span
                  key={v}
                  className={cn(
                    'absolute top-1/2 w-px -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-150',
                    major ? 'h-full' : 'h-1/2',
                    v <= value ? 'bg-foreground/75' : major ? 'bg-tick' : 'bg-tick/60',
                  )}
                  style={{ left: `${at(v)}%` }}
                />
              )
            })}
          </div>
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          aria-labelledby={labelId}
          aria-valuetext={format(value)}
          onFocus={(e) => setKeyboard(e.currentTarget.matches(':focus-visible'))}
          onBlur={() => setKeyboard(false)}
          className="group relative block h-12 w-6 rounded-sm outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-1 focus-visible:outline-ring"
        >
          <motion.span
            aria-hidden
            className="absolute inset-x-0 top-1.5 bottom-1.5 mx-auto w-[3px] rounded-full bg-primary"
            animate={{ scaleY: dragging ? 1.15 : 1 }}
            transition={SPRING}
          />
          <motion.span
            aria-hidden
            className="nums shadow-float pointer-events-none absolute bottom-full left-1/2 z-10 mb-0.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-primary px-2 py-0.5 text-sm font-semibold text-primary-foreground"
            initial={false}
            animate={{ opacity: lifted ? 1 : 0, y: lifted ? -4 : 2, scale: lifted ? 1.05 : 1 }}
            transition={SPRING}
          >
            {format(value)}
          </motion.span>
        </SliderPrimitive.Thumb>
      </SliderPrimitive.Root>
      <div aria-hidden className="relative h-4 text-xs text-ink-3" style={{ marginLeft: HALF_THUMB, marginRight: HALF_THUMB }}>
        {scale.map((v, i) => (
          <span
            key={v}
            className={cn(
              'nums absolute top-0',
              i === 0 ? 'left-0' : i === scale.length - 1 ? 'right-0' : '-translate-x-1/2',
            )}
            style={i === 0 || i === scale.length - 1 ? undefined : { left: `${at(v)}%` }}
          >
            {formatScale(v)}
          </span>
        ))}
      </div>
    </div>
  )
}
