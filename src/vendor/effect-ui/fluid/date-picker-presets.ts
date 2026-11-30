/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import { DateTime } from 'effect'
import type { DateRange, RangeDatePickerProps } from './range-date-picker.js'
import { ObserveFluidHover, fluidHoverClasses } from './fluid-hover-motion.js'
import { cn } from './lib/utils.js'
import { shapeMap } from './lib/shape.js'
import { sizeMap } from './lib/size.js'

export function datePickerPresets<Msg>(
  h: Html.H<Msg>,
  options: {
    props: RangeDatePickerProps
    value: DateRange | null
    onPick: (value: DateRange) => Msg
    allowed: (value: DateRange) => boolean
  },
) {
  const { props, value } = options
  if (!props.presets?.length) return undefined
  const stacked = props.orientation === 'vertical'
  const size = sizeMap[props.compact ? 'compact' : 'default']
  const shape = shapeMap[props.shape ?? 'rounded'].item
  return h.div
    .class(
      cn(
        'shrink-0 max-sm:order-last max-sm:mt-1 max-sm:border-t max-sm:border-r-0 max-sm:w-auto max-sm:pt-1',
        stacked
          ? 'order-last mt-1 border-t border-border pt-1'
          : 'w-[152px] border-r border-border pr-1',
      ),
    )
    .children(
      h.div
        .attrs({
          role: 'group',
          'aria-label': 'Presets',
          'data-slot': 'date-picker-presets',
          'data-fluid-hover-root': '',
          'data-reduced-motion': props.reducedMotion ?? 'user',
        })
        .class('relative flex flex-col gap-0.5 p-1')
        .onMount(ObserveFluidHover({ reducedMotion: props.reducedMotion ?? 'user', nearest: 'xy' }))
        .children(
          h.span
            .attrs({ 'data-slot': 'fluid-hover-highlight', 'aria-hidden': 'true' })
            .class(cn(fluidHoverClasses, shape)),
          props.presets.map((preset, index) => {
            const selected =
              value !== null &&
              DateTime.formatIsoDate(preset.value.start) === DateTime.formatIsoDate(value.start) &&
              DateTime.formatIsoDate(preset.value.end) === DateTime.formatIsoDate(value.end)
            return h.button
              .key(preset.id)
              .attrs({
                type: 'button',
                'data-preset': preset.id,
                'data-fluid-hover-index': String(index),
                'aria-pressed': String(selected),
              })
              .disabled(
                props.disabled === true ||
                  props.readOnly === true ||
                  !options.allowed(preset.value),
              )
              .class(
                cn(
                  'relative z-10 flex shrink-0 cursor-pointer items-center text-left whitespace-nowrap outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] disabled:opacity-50',
                  shape,
                  size.control,
                  size.itemPx,
                  size.text,
                  selected
                    ? 'text-foreground font-semibold'
                    : 'text-muted-foreground data-fluid-hover-active:text-foreground',
                ),
              )
              .on('click', options.onPick(preset.value))
              .children(preset.label)
          }),
        ),
    )
}
