/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import { Slider as NativeSlider } from '@effect/ui-kit'
import { Component, Mount } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { shapeMap, type ShapeVariant } from './lib/shape.js'
import { cn } from './lib/utils.js'
import { SliderValueEditor } from './slider-value.js'
import { AnimateSliderValue } from './slider-value-motion.js'
import { fontWeights } from './lib/font-weight.js'
import { nearestSliderStep, ObserveSliderSteps, sliderSteps } from './slider-steps.js'
export { Slider as SliderHeadless } from '@effect/ui-kit'
export type SliderValue = number | ReadonlyArray<number>
export interface SliderProps<Msg> {
  readonly key: string
  readonly value: SliderValue
  readonly label: string
  readonly onMoved: (value: SliderValue) => NoInfer<Msg>
  readonly onCommitted?: (value: SliderValue) => NoInfer<Msg>
  readonly min?: number
  readonly max?: number
  readonly step?: number
  readonly steps?: ReadonlyArray<number>
  readonly showSteps?: boolean
  readonly largeStep?: number
  readonly minStepsBetweenValues?: number
  readonly thumbCollisionBehavior?: 'push' | 'swap' | 'none'
  readonly disabled?: boolean
  readonly name?: string
  readonly thumbLabels?: ReadonlyArray<string>
  readonly variant?: 'compact' | 'comfortable' | 'pips' | 'scrubber'
  readonly shape?: ShapeVariant
  /** Explicit positions select the compact presentation, as upstream. Omitted keeps the existing bottom placement. */
  /** Optional visible prefix; empty hides it while the native slider keeps its accessible label. */
  readonly valueLabel?: string
  readonly valuePosition?: 'left' | 'right' | 'top' | 'bottom' | 'tooltip'
  readonly showValue?: boolean
  readonly formatValue?: (value: number) => string
  readonly reducedMotion?: 'user' | 'always' | 'never'
  readonly className?: string
}
/** Native kit owns pointer capture, keyboard, focus and its scoped drag stream. */
export function Slider<Msg>(h: Html.H<Msg>, props: SliderProps<Msg>) {
  const steps = sliderSteps(props.steps)
  const stepped = steps.length > 1
  const compact = stepped || props.variant === 'compact' || props.valuePosition !== undefined
  const scrubber = !compact && props.variant === 'scrubber'
  const valuePosition = props.valuePosition ?? 'bottom'
  const horizontalValue = valuePosition === 'left' || valuePosition === 'right'
  const values = typeof props.value === 'number' ? [props.value] : props.value
  const shape = shapeMap[props.shape ?? 'rounded']
  const format = props.formatValue ?? String
  const valueLabel = props.valueLabel ?? props.label
  const min = (stepped ? steps[0] : props.min) ?? 0
  const max = (stepped ? steps.at(-1) : props.max) ?? 100
  const step = props.step ?? 1
  const gap = Math.max(0, Math.ceil(props.minStepsBetweenValues ?? 0))
  const collision = props.thumbCollisionBehavior ?? 'none'
  const count = stepped ? steps.length : Math.floor((max - min) / step) + 1
  const numeric = (index: number) => (stepped ? (steps[index] ?? min) : index)
  const position = (value: number) => (max === min ? 0 : ((value - min) / (max - min)) * 100)
  const decoded = (value: SliderValue) =>
    typeof value === 'number' ? numeric(value) : value.map(numeric)
  const nativeValue = stepped
    ? typeof props.value === 'number'
      ? nearestSliderStep(steps, props.value)
      : values.map((value) => nearestSliderStep(steps, value))
    : props.value
  return NativeSlider(h, {
    key: props.key,
    props: {
      value: nativeValue,
      min: stepped ? 0 : min,
      max: stepped ? steps.length - 1 : max,
      step: stepped ? 1 : step,
      largeStep: props.largeStep,
      minStepsBetweenValues: props.minStepsBetweenValues,
      thumbCollisionBehavior: collision,
      disabled: props.disabled,
    },
    onEmit: {
      Moved: ({ value }) => props.onMoved(decoded(value)),
      Committed: ({ value }) => props.onCommitted?.(decoded(value)),
    },
    view: (slider) => {
      const displayedValues = slider.values.map(numeric)
      const editValue = (index: number, value: number) => {
        const target = stepped ? nearestSliderStep(steps, value) : value
        const distance = stepped ? gap : gap * step
        const previous = slider.values[index - 1]
        const next = slider.values[index + 1]
        const bounded = Math.max(
          previous === undefined ? (stepped ? 0 : min) : previous + distance,
          Math.min(
            next === undefined ? (stepped ? steps.length - 1 : max) : next - distance,
            target,
          ),
        )
        return typeof props.value === 'number'
          ? numeric(bounded)
          : slider.values.map((before, i) => numeric(i === index ? bounded : before))
      }
      const display = () =>
        h.span
          .attr('data-slider-value-position', valuePosition)
          .class(
            'inline-grid shrink-0 text-[length:var(--fs-body,13px)] leading-none text-muted-foreground tabular-nums transition-[font-variation-settings] duration-100 motion-reduce:transition-none [font-variation-settings:var(--slider-value-weight)] group-hover/slider:[font-variation-settings:var(--slider-value-active-weight)]',
          )
          .style({
            '--slider-value-weight': slider.dragging ? fontWeights.semibold : fontWeights.normal,
            '--slider-value-active-weight': fontWeights.semibold,
          })
          .children(
            [min, max].map((value) =>
              h.span
                .attr('aria-hidden', 'true')
                .class('invisible col-start-1 row-start-1 whitespace-nowrap')
                .style({ fontVariationSettings: fontWeights.semibold })
                .children(
                  `${valueLabel ? valueLabel + ': ' : ''}${format(value)}${values.length > 1 ? ` – ${format(value)}` : ''}`,
                ),
            ),
            h.span
              .class('col-start-1 row-start-1 inline-flex items-center whitespace-nowrap')
              .children(
                valueLabel && h.span.class('mr-1').children(`${valueLabel}:`),
                displayedValues.map((value, index) =>
                  h.span.class('inline-flex items-center').children(
                    index > 0 && h.span.class('mx-1').children('–'),
                    SliderValueEditor(h, {
                      key: `value-${index}`,
                      props: {
                        value,
                        display: format(value),
                        label: `Edit slider value${values.length > 1 ? (index === 0 ? ' (start)' : ' (end)') : ''}`,
                        min,
                        max,
                        step,
                        steps: stepped ? steps : undefined,
                        index,
                        disabled: props.disabled === true,
                      },
                      onEmit: {
                        Moved: ({ value }) => props.onMoved(editValue(index, value)),
                        Committed: ({ value }) => props.onCommitted?.(editValue(index, value)),
                      },
                    }),
                  ),
                ),
              ),
          )
      const control = h.div.class(
        cn(
          'fluid-slider-control relative w-full min-w-0 flex-1 touch-none cursor-ew-resize',
          compact
            ? props.valuePosition === undefined || horizontalValue || valuePosition === 'tooltip'
              ? 'h-9 min-h-9 px-[10px]'
              : 'h-5 min-h-5 px-[10px]'
            : cn('h-8 border border-border overflow-hidden', !scrubber && 'px-[11px]', shape.bg),
        ),
      )
      const boundControl = stepped
        ? control.onMount(
            ObserveSliderSteps({
              steps,
              value: props.value,
              disabled: props.disabled === true,
              gap,
              collision,
            }).pipe(
              Mount.map((event) =>
                event._tag === 'Moved'
                  ? props.onMoved(event.value)
                  : (props.onCommitted?.(event.value) ?? Component.noop),
              ),
            ),
          )
        : slider.control(control)
      const indicatorStart = displayedValues.length > 1 ? position(displayedValues[0] ?? min) : 0
      const indicatorEnd = position(displayedValues.at(-1) ?? min)
      return slider
        .root(h.div)
        .attrs({
          'aria-label': props.label,
          'data-slot': 'fluid-slider',
          'data-slider-engine': compact ? 'compact' : scrubber ? 'scrubber' : 'comfortable',
          'data-reduced-motion': props.reducedMotion ?? 'user',
        })
        .class(
          cn(
            'group/slider relative w-full select-none',
            compact &&
              (horizontalValue ? 'flex flex-row items-center gap-2 mb-2' : 'flex flex-col'),
            props.disabled && 'opacity-50',
            props.className,
          ),
        )
        .children(
          compact &&
            props.showValue !== false &&
            (valuePosition === 'left' || valuePosition === 'top') &&
            display(),
          boundControl.children(
            slider
              .track(h.div)
              .attr('data-slider-step-track', stepped ? '' : undefined)
              .class(
                cn(
                  'absolute',
                  compact
                    ? cn(
                        'left-[10px] right-[10px] h-[18px]',
                        props.valuePosition !== undefined &&
                          !horizontalValue &&
                          valuePosition !== 'tooltip'
                          ? 'top-px'
                          : 'top-[9px]',
                      )
                    : scrubber
                      ? 'inset-0'
                      : 'inset-x-3 inset-y-0',
                ),
              )
              .children(
                compact &&
                  h.div.class(
                    cn(
                      'absolute -inset-x-2 inset-y-0 border border-border',
                      props.shape === 'sharp' ? 'rounded-none' : 'rounded-full',
                    ),
                  ),
                slider
                  .indicator(h.div)
                  .attrs({
                    'data-slider-painted-fill': '',
                    'data-scalar-fill':
                      displayedValues.length === 1 && compact ? 'compact' : undefined,
                  })
                  .style(
                    stepped
                      ? { left: `${indicatorStart}%`, width: `${indicatorEnd - indicatorStart}%` }
                      : {},
                  )
                  .class(
                    cn(
                      'fluid-slider-fill absolute inset-y-0 pointer-events-none',
                      compact ? 'bg-selected/50 dark:bg-accent/40' : 'bg-active',
                      scrubber &&
                        !slider.dragging &&
                        'transition-[width] duration-80 motion-reduce:transition-none',
                    ),
                  ),
                (props.variant === 'pips' || props.showSteps === true) && count > 0 && count <= 101
                  ? Array.from({ length: count }, (_, index) => {
                      const mark = position(steps[index] ?? min + index * step)
                      return h.span
                        .attr('aria-hidden', 'true')
                        .attr('data-slider-step-mark', '')
                        .class(
                          cn(
                            'absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-muted-foreground opacity-30',
                            compact ? 'size-1' : 'size-[5px]',
                            compact &&
                              mark >= indicatorStart &&
                              mark <= indicatorEnd &&
                              'opacity-0',
                          ),
                        )
                        .style({ left: `${mark}%` })
                    })
                  : undefined,
                values.map((_, index) =>
                  slider.thumb({
                    index,
                    element: h.span
                      .attrs({ 'data-slider-thumb': String(index) })
                      .style(stepped ? { left: `${position(displayedValues[index] ?? min)}%` } : {})
                      .class(
                        cn(
                          'fluid-slider-thumb absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2',
                          compact
                            ? cn(
                                'size-4 bg-white shadow-sm',
                                props.shape === 'sharp' ? 'rounded-none' : 'rounded-full',
                              )
                            : scrubber
                              ? 'z-20 h-full w-2 group-hover/slider:[&>span]:bg-foreground/50 focus-within:[&>span]:bg-foreground'
                              : 'h-4 w-[2px] bg-foreground/30',
                        ),
                      )
                      .children(
                        compact &&
                          valuePosition === 'tooltip' &&
                          props.showValue !== false &&
                          h.span
                            .attr('data-slider-value-tooltip', String(index))
                            .attr('aria-hidden', 'true')
                            .class(
                              cn(
                                'pointer-events-none absolute left-1/2 -top-6 z-20 whitespace-nowrap bg-foreground px-2 py-1 text-[length:var(--fs-caption,12px)] leading-[var(--lh-caption,16px)] text-background tabular-nums',
                                shape.bg,
                              ),
                            )
                            .style({ opacity: '0', transform: 'translate(-50%,4px)' })
                            .onMount(
                              AnimateSliderValue({
                                active: slider.dragging || slider.activeThumbIndex === index,
                                reducedMotion: props.reducedMotion ?? 'user',
                              }),
                            )
                            .children(format(displayedValues[index] ?? 0)),
                        scrubber &&
                          h.span
                            .attr('aria-hidden', 'true')
                            .attr('data-slider-scrub-handle', '')
                            .class(
                              cn(
                                'pointer-events-none absolute inset-y-2 w-0.5 -translate-x-1/2 rounded-full bg-foreground/25 transition-[background-color,top,bottom] duration-80 group-hover/slider:inset-y-[7px] group-has-[:focus-visible]/slider:inset-y-[7px] motion-reduce:transition-none',
                                displayedValues[index] === min ? 'left-[13px]' : '-left-1',
                              ),
                            ),
                      ),
                    input: h.input.attrs({
                      name: stepped ? undefined : props.name,
                      'aria-valuetext': format(displayedValues[index] ?? 0),
                      'aria-label':
                        props.thumbLabels?.[index] ??
                        (values.length === 1 ? props.label : `${props.label} ${index + 1}`),
                    }),
                  }),
                ),
                stepped &&
                  props.name !== undefined &&
                  displayedValues.map((value) =>
                    h.input
                      .attrs({ type: 'hidden', name: props.name })
                      .value(String(value))
                      .disabled(props.disabled === true),
                  ),
              ),
            !compact &&
              h.div
                .attr('aria-hidden', 'true')
                .class(
                  'pointer-events-none absolute inset-0 flex items-center gap-3 px-4 text-[length:var(--fs-body,13px)] text-muted-foreground',
                )
                .children(
                  h.span.children(props.label),
                  h.span.class('flex-1'),
                  props.showValue !== false &&
                    h.span.class('tabular-nums').children(displayedValues.map(format).join(' – ')),
                ),
          ),
          compact &&
            props.showValue !== false &&
            (valuePosition === 'bottom' || valuePosition === 'right') &&
            (props.valuePosition === undefined
              ? slider
                  .value(h.output)
                  .class('text-[length:var(--fs-body,13px)] tabular-nums text-muted-foreground')
                  .children(displayedValues.map(format).join(' – '))
              : display()),
        )
    },
  })
}
