/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import type { ColorPickerProps, ColorSwatchItem } from './color-picker-props.js'
import { parseColor, rgbToHexStr } from './color-picker-math.js'
import { CHECKER_BG } from './color-picker-engine.js'
import { shapeMap, nestedRadius } from './lib/shape.js'
import { cn } from './lib/utils.js'
import { ObserveFluidHover, fluidHoverClasses } from './fluid-hover-motion.js'
import { TooltipGroup } from './tooltip.js'

export const swatchItem = (item: ColorSwatchItem) =>
  typeof item === 'string' ? { color: item, label: undefined } : item
export function normalizedSwatch(color: string) {
  const parsed = parseColor(color)
  return parsed === null
    ? undefined
    : rgbToHexStr(parsed.r, parsed.g, parsed.b, parsed.a).toLowerCase()
}

export function colorPickerSwatches<M>(
  h: Html.H<M>,
  props: ColorPickerProps,
  tooltipIndex: number | null,
  tooltipRequested: (index: number | null) => M,
) {
  if (!props.swatches?.length) return undefined
  const swatches = props.swatches
  const shape = shapeMap[props.shape ?? 'rounded']
  const current = normalizedSwatch(props.value)
  const selected = swatches.findIndex(
    (item) => normalizedSwatch(swatchItem(item).color) === current,
  )
  return TooltipGroup(h, {
    key: 'swatches',
    render: (tooltip) => [
      h.div
        .attrs({
          role: 'group',
          'aria-label': 'Color swatches',
          'data-fluid-hover-root': '',
          'data-color-swatches': '',
        })
        .class('group/swatches relative -m-1 flex flex-wrap')
        .onMount(ObserveFluidHover({ reducedMotion: props.reducedMotion ?? 'user', nearest: 'xy' }))
        .children(
          h.span.attrs({ 'data-slot': 'fluid-hover-highlight', 'aria-hidden': 'true' }).class(
            cn(
              fluidHoverClasses,
              shape.container,
              'bg-transparent before:pointer-events-none before:absolute before:inset-[3px] before:bg-[var(--swatch-press)] before:transition-[box-shadow,background-color] before:[transition-duration:180ms,80ms] before:[transition-timing-function:cubic-bezier(0.23,1,0.32,1),ease]',
              {
                pill: 'before:rounded-full',
                rounded: 'before:rounded-[9px]',
                sharp: 'before:rounded-none',
              }[shape.variant],
              '[--swatch-press:var(--hover)] before:shadow-[0_0_0_1px_var(--swatch-press)] group-has-[[data-color-swatch]:active]/swatches:[--swatch-press:var(--active)] group-has-[[data-color-swatch]:active]/swatches:before:shadow-[0_0_0_0px_var(--swatch-press)] group-has-[[data-color-swatch][aria-pressed=true][data-fluid-hover-active]]/swatches:invisible',
            ),
          ),
          swatches.map((item, index) => {
            const { color, label } = swatchItem(item)
            const cell = h.button
              .key(`${color}-${index}`)
              .attrs({
                type: 'button',
                'aria-label': label ?? `Select color ${color}`,
                'aria-pressed': String(index === selected),
                'data-color-swatch': String(index),
                'data-fluid-hover-index': String(index),
              })
              .disabled(props.disabled === true)
              .class(
                cn(
                  'group relative z-10 shrink-0 cursor-pointer p-1 outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] disabled:cursor-default',
                  shape.container,
                ),
              )
              .children(
                h.span
                  .attrs({ 'aria-hidden': 'true', 'data-color-swatch-band': '' })
                  .class(
                    cn(
                      'absolute inset-0.5 bg-foreground opacity-0 group-aria-pressed:opacity-100 group-aria-pressed:group-hover:opacity-80 group-active:inset-[3px] transition-[opacity,inset,border-radius] duration-80 motion-reduce:transition-none',
                      props.reducedMotion === 'always' && 'transition-none',
                    ),
                  )
                  .style({ borderRadius: `${nestedRadius(shape.containerRadius, 2)}px` }),
                h.span
                  .attr('aria-hidden', 'true')
                  .class(cn('relative block size-7 overflow-hidden', shape.bg))
                  .style({ ...CHECKER_BG, boxShadow: 'inset 0 0 0 1px rgba(127,127,127,0.25)' })
                  .children(h.span.class('absolute inset-0').style({ backgroundColor: color })),
              )
            return label === undefined
              ? cell
              : tooltip({
                  key: `${color}-${index}`,
                  label,
                  shape: props.shape ?? 'rounded',
                  className: props.reducedMotion === 'always' ? 'transition-none' : '',
                  props: {
                    open: tooltipIndex === index,
                    disabled: props.disabled,
                    delay: 300,
                    sideOffset: 2,
                  },
                  onEmit: {
                    RequestedOpen: () => tooltipRequested(index),
                    RequestedClose: () => tooltipRequested(null),
                  },
                  trigger: (parts) => parts.trigger(cell),
                })
          }),
        ),
    ],
  })
}
