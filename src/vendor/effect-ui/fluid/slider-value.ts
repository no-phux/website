/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { Component, Mount, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Schema } from 'effect'
import { fontWeights } from './lib/font-weight.js'
import { nearestSliderStep } from './slider-steps.js'

const FocusEditor = Mount.make(
  'FluidSlider/FocusValueEditor',
  { args: {} },
  (input: HTMLInputElement) =>
    Effect.sync(() => {
      input.focus()
      input.select()
      return Component.noop
    }),
)
const RestoreSliderFocus = Mount.make(
  'FluidSlider/RestoreValueFocus',
  { args: { index: Schema.Number } },
  (node: HTMLElement, { index }) =>
    Effect.sync(() => {
      node
        .closest('[data-slot=fluid-slider]')
        ?.querySelectorAll<HTMLInputElement>('input[type=range]')
        [index]?.focus({ preventScroll: true })
      return Component.noop
    }),
)
export function sliderEditedValue(
  raw: string,
  min: number,
  max: number,
  step: number,
  steps?: ReadonlyArray<number>,
) {
  const parsed = parseFloat(raw)
  if (!Number.isFinite(parsed)) return null
  if (steps !== undefined && steps.length > 1)
    return steps[nearestSliderStep(steps, parsed)] ?? null
  const clamped = Math.max(min, Math.min(max, parsed))
  const top = min + Math.floor((max - min) / step + Number.EPSILON) * step
  // Match the native range grid, including a max between two reachable steps.
  return Number(
    Math.max(min, Math.min(top, min + Math.round((clamped - min) / step) * step)).toPrecision(14),
  )
}
const Message = UiSchema.TaggedEnum({
  Start: {},
  Typed: { value: Schema.String },
  Finish: { restoreFocus: Schema.Boolean },
  Cancel: {},
})
const Events = UiSchema.TaggedEnum({
  Moved: { value: Schema.Finite },
  Committed: { value: Schema.Finite },
})
/** A draft belongs to this edit session; only a finished number is proposed to the caller. */
export const SliderValueEditor = Html.component({
  name: 'FluidSliderValueEditor',
  props: Schema.Struct({
    value: Schema.Finite,
    display: Schema.String,
    label: Schema.String,
    min: Schema.Finite,
    max: Schema.Finite,
    step: Schema.Finite,
    steps: Schema.optional(Schema.Array(Schema.Finite)),
    index: Schema.Number,
    disabled: Schema.Boolean,
  }),
  model: Schema.Struct({
    editing: Schema.Boolean,
    draft: Schema.String,
    restoreFocus: Schema.Boolean,
  }),
  message: Message,
  events: Events,
  restore: false,
}).make({
  init: () => ({ editing: false, draft: '', restoreFocus: false }),
  update: {
    Start: ($) =>
      $.props.disabled
        ? $.model
        : $.evolve({ editing: true, draft: String($.props.value), restoreFocus: false }),
    Typed: ($, { value }) => $.evolve({ draft: value }),
    Cancel: ($) => $.evolve({ editing: false, restoreFocus: true }),
    Finish: ($, { restoreFocus }) => {
      if (!$.model.editing || $.props.disabled) return $.model
      const value = sliderEditedValue(
        $.model.draft,
        $.props.min,
        $.props.max,
        $.props.step,
        $.props.steps,
      )
      const next = $.evolve({ editing: false, restoreFocus })
      return value === null ? next : next.emit(Events.Moved({ value }), Events.Committed({ value }))
    },
  },
  view: (h, model) => {
    if (model.editing && !h.props.disabled)
      return h.span.class('inline-flex w-[5ch] shrink-0').children(
        h.input
          .attrs({
            type: 'number',
            'aria-label': h.props.label,
            min: String(h.props.min),
            max: String(h.props.max),
            step: h.props.steps ? 'any' : String(h.props.step),
          })
          .value(model.draft)
          .class(
            'w-full min-w-0 border-0 border-b border-border bg-transparent p-0 text-center text-foreground outline-none pointer-coarse:text-[16px]',
          )
          .on('input', Message.Typed)
          .on('blur', Message.Finish({ restoreFocus: false }))
          .on(
            'keydown',
            ({ key }) =>
              key === 'Enter'
                ? Message.Finish({ restoreFocus: true })
                : key === 'Escape'
                  ? Message.Cancel()
                  : undefined,
            { preventDefault: true },
          )
          .onMount(FocusEditor({})),
      )
    const button = h.button
      .attr('type', 'button')
      .attr('tabindex', '-1')
      .attr('aria-label', h.props.label)
      .disabled(h.props.disabled)
      .class(
        'cursor-text border-0 bg-transparent p-0 font-[inherit] text-[inherit] leading-[inherit] tabular-nums outline-none',
      )
      .style({ fontVariationSettings: fontWeights.normal })
      .on('click', Message.Start())
      .children(h.props.display)
    return model.restoreFocus
      ? button.onMount(RestoreSliderFocus({ index: h.props.index }))
      : button
  },
})
