/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { AnimateThumb } from './switch-motion.js'
import { cn } from './lib/utils.js'

export const SwitchProps = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  checked: Schema.Boolean,
  disabled: Schema.optionalKey(Schema.Boolean),
  size: Schema.optionalKey(Schema.Literals(['default', 'compact'])),
  shape: Schema.optionalKey(Schema.Literals(['pill', 'rounded', 'sharp'])),
  reducedMotion: Schema.optionalKey(Schema.Literals(['user', 'always', 'never'])),
  layout: Schema.optionalKey(Schema.Literals(['inline', 'settings-row'])),
  className: Schema.optionalKey(Schema.String),
})
export interface SwitchProps extends Schema.Schema.Type<typeof SwitchProps> {}
export const SwitchEvents = UiSchema.TaggedEnum({ ChangeRequested: { checked: Schema.Boolean } })
const Message = UiSchema.TaggedEnum({
  Activated: { pointer: Schema.Boolean },
  Hovered: { hovered: Schema.Boolean },
  Pressed: { pointerId: Schema.Number, x: Schema.Number },
  Moved: { pointerId: Schema.Number, x: Schema.Number },
  Released: { pointerId: Schema.Number, cancelled: Schema.Boolean },
})
const Model = Schema.Struct({
  hovered: Schema.Boolean,
  pointer: Schema.NullOr(
    Schema.Struct({ id: Schema.Number, start: Schema.Number, origin: Schema.Number }),
  ),
  dragging: Schema.Boolean,
  dragX: Schema.Number,
  suppressClick: Schema.Boolean,
})
export const switchMetrics = {
  default: { trackWidth: 34, trackHeight: 20, thumbSize: 16, pressExtend: 4, pressShrink: 4 },
  compact: { trackWidth: 28, trackHeight: 16, thumbSize: 12, pressExtend: 3, pressShrink: 3 },
}

/** checked stays authoritative in the parent; requests never mutate it optimistically. */
export const Switch = Html.component({
  name: 'FluidSwitch',
  props: SwitchProps,
  model: Model,
  message: Message,
  events: SwitchEvents,
  restore: false,
}).make({
  init: () => ({ hovered: false, pointer: null, dragging: false, dragX: 2, suppressClick: false }),
  update: {
    Activated: ($, { pointer }) =>
      $.props.disabled || (pointer && $.model.suppressClick)
        ? $.model
        : $.emit(SwitchEvents.ChangeRequested({ checked: !$.props.checked })),
    Hovered: ($, { hovered }) => $.evolve({ hovered }),
    Pressed: ($, { pointerId, x }) => {
      if ($.props.disabled || $.model.pointer !== null) return $.model
      const metrics = switchMetrics[$.props.size ?? 'default']
      const width = metrics.thumbSize + metrics.pressExtend
      return $.evolve({
        pointer: {
          id: pointerId,
          start: x,
          origin: $.props.checked ? metrics.trackWidth - 2 - width : 2,
        },
        dragging: false,
        suppressClick: false,
      })
    },
    Moved: ($, { pointerId, x }) => {
      const pointer = $.model.pointer
      if ($.props.disabled || pointer === null || pointer.id !== pointerId) return $.model
      const delta = x - pointer.start
      if (!$.model.dragging && Math.abs(delta) < 2) return $.model
      const metrics = switchMetrics[$.props.size ?? 'default']
      return $.evolve({
        dragging: true,
        dragX: Math.max(
          2,
          Math.min(
            metrics.trackWidth - 2 - metrics.thumbSize - metrics.pressExtend,
            pointer.origin + delta,
          ),
        ),
      })
    },
    Released: ($, { pointerId, cancelled }) => {
      if ($.model.pointer === null || $.model.pointer.id !== pointerId) return $.model
      const metrics = switchMetrics[$.props.size ?? 'default']
      const checked =
        $.model.dragX > (2 + metrics.trackWidth - 2 - metrics.thumbSize - metrics.pressExtend) / 2
      const next = $.evolve({
        pointer: null,
        dragging: false,
        suppressClick: $.model.dragging && !cancelled,
      })
      return !$.props.disabled && !cancelled && $.model.dragging && checked !== $.props.checked
        ? next.emit(SwitchEvents.ChangeRequested({ checked }))
        : next
    },
  },
  view: (h, model) => {
    const props = h.props
    const metrics = switchMetrics[props.size ?? 'default']
    const pressed = model.pointer !== null && !props.disabled
    const width = metrics.thumbSize + (pressed ? metrics.pressExtend : model.hovered ? 2 : 0)
    const height = pressed ? metrics.thumbSize - metrics.pressShrink : metrics.thumbSize
    const x =
      model.dragging && !props.disabled
        ? model.dragX
        : props.checked
          ? metrics.trackWidth - 2 - width
          : 2
    const y = pressed ? 2 + metrics.pressShrink / 2 : 2
    const round = props.shape === 'sharp' ? 'rounded-none' : 'rounded-full'
    const state = {
      'data-checked': props.checked ? '' : undefined,
      'data-disabled': props.disabled ? '' : undefined,
    }
    return h.label
      .attr('data-slot', 'switch')
      .attr('for', props.id)
      .class(
        cn(
          'relative z-10 flex items-center cursor-pointer select-none touch-none',
          props.size === 'compact' ? 'gap-1 py-1' : 'gap-2 py-2',
          props.layout === 'settings-row'
            ? 'flex-row-reverse justify-between px-2 min-h-7'
            : props.size === 'compact'
              ? 'px-2.5'
              : 'px-3',
          props.disabled && 'opacity-50 pointer-events-none',
          props.className,
        ),
      )
      .children(
        h.button
          .id(props.id)
          .attrs({
            type: 'button',
            role: 'switch',
            'aria-checked': String(props.checked),
            'aria-labelledby': `${props.id}-label`,
            'data-slot': 'switch-track',
            ...state,
          })
          .disabled(props.disabled === true)
          .class(
            `relative shrink-0 ${round} outline-none cursor-pointer transition-[background-color,border-radius] [transition-duration:80ms,180ms] ease-in-out motion-reduce:transition-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] focus-visible:ring-offset-2 focus-visible:ring-offset-background`,
          )
          .style({
            width: `${metrics.trackWidth}px`,
            height: `${metrics.trackHeight}px`,
            backgroundColor: props.checked
              ? model.hovered
                ? 'color-mix(in oklab, var(--fluid-accent, #6B97FF), black 8%)'
                : 'var(--fluid-accent, #6B97FF)'
              : model.hovered
                ? 'color-mix(in oklab, var(--accent), rgb(var(--overlay)) 10%)'
                : 'var(--accent)',
          })
          .on('click', ({ pointerType }) => Message.Activated({ pointer: pointerType !== '' }))
          .on('mouseenter', Message.Hovered({ hovered: true }))
          .on('mouseleave', Message.Hovered({ hovered: false }))
          .on(
            'pointerdown',
            ({ pointerId, x, button }) =>
              button === 0 && !props.disabled ? Message.Pressed({ pointerId, x }) : undefined,
            { capturePointer: true },
          )
          .on('pointermove', ({ pointerId, x }) => Message.Moved({ pointerId, x }))
          .on('pointerup', ({ pointerId }) => Message.Released({ pointerId, cancelled: false }))
          .on('pointercancel', ({ pointerId }) => Message.Released({ pointerId, cancelled: true }))
          .children(
            h.span
              .attrs({ 'aria-hidden': 'true', 'data-slot': 'switch-thumb', ...state })
              .class(`absolute top-0 left-0 block ${round} bg-white shadow-sm`)
              .style({
                width: `${width}px`,
                height: `${height}px`,
                transform: `translateX(${x}px) translateY(${y}px)`,
              })
              .onMount(
                AnimateThumb({
                  x,
                  y,
                  width,
                  height,
                  dragging: model.dragging,
                  reducedMotion: props.reducedMotion ?? 'user',
                }),
              ),
          ),
        h.span
          .id(`${props.id}-label`)
          .class(
            cn(
              '[text-box:trim-both_cap_alphabetic] transition-[color] duration-80',
              props.size === 'compact'
                ? 'text-[length:var(--fs-body-compact,12px)] leading-[var(--lh-body-compact,18px)]'
                : 'text-[length:var(--fs-body,13px)] leading-[var(--lh-body,20px)]',
              props.checked ? 'text-foreground' : 'text-muted-foreground',
            ),
          )
          .children(props.label),
      )
  },
})
