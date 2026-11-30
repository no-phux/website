/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Popover, PopoverDismissReason } from '@effect/ui-kit'
import { Schema } from 'effect'
import { ColorPicker } from './color-picker.js'
import { ColorPickerProps, ColorPickerFormat } from './color-picker-props.js'
import { CHECKER_BG } from './color-picker-engine.js'
import { parseColor } from './color-picker-math.js'
import { ObserveFluidHover, fluidHoverClasses } from './fluid-hover-motion.js'
import { fontWeights } from './lib/font-weight.js'
import { shapeMap } from './lib/shape.js'
import { sizeMap } from './lib/size.js'
import { cn } from './lib/utils.js'

export const ColorPickerPopoverProps = Schema.Struct({
  ...ColorPickerProps.fields,
  open: Schema.Boolean,
  triggerLabel: Schema.optionalKey(Schema.String),
  triggerAriaLabel: Schema.optionalKey(Schema.String),
  triggerClassName: Schema.optionalKey(Schema.String),
  triggerShowValue: Schema.optionalKey(Schema.Boolean),
  triggerShowRemove: Schema.optionalKey(Schema.Boolean),
})
export type ColorPickerPopoverProps = typeof ColorPickerPopoverProps.Type
export const ColorPickerPopoverEvents = UiSchema.TaggedEnum({
  ChangeRequested: { value: Schema.String, hex: Schema.String },
  Committed: { value: Schema.String, hex: Schema.String },
  FormatChangeRequested: { format: ColorPickerFormat },
  OpenChangeRequested: { open: Schema.Boolean, reason: PopoverDismissReason },
  RemoveRequested: {},
})
const Message = ColorPickerPopoverEvents

/** Color and visibility remain parent-owned; the native popup owns positioning and focus. */
export const ColorPickerPopover = Html.component({
  name: 'FluidColorPickerPopover',
  props: ColorPickerPopoverProps,
  slots: ['footer'],
  model: Schema.Struct({}),
  message: Message,
  events: ColorPickerPopoverEvents,
}).make({
  init: () => ({}),
  update: {
    ChangeRequested: ($, value) =>
      $.props.disabled ? $.model : $.emit(ColorPickerPopoverEvents.ChangeRequested(value)),
    Committed: ($, value) =>
      $.props.disabled ? $.model : $.emit(ColorPickerPopoverEvents.Committed(value)),
    FormatChangeRequested: ($, value) =>
      $.props.disabled ? $.model : $.emit(ColorPickerPopoverEvents.FormatChangeRequested(value)),
    OpenChangeRequested: ($, value) =>
      $.props.disabled ? $.model : $.emit(ColorPickerPopoverEvents.OpenChangeRequested(value)),
    RemoveRequested: ($) =>
      $.props.disabled ? $.model : $.emit(ColorPickerPopoverEvents.RemoveRequested()),
  },
  view: (h) => {
    const size = sizeMap[h.props.size ?? 'default']
    const shape = shapeMap[h.props.shape ?? 'rounded']
    const color = parseColor(h.props.value)
    const hex =
      color === null
        ? h.props.value
        : `#${[color.r, color.g, color.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
    const compact = size.variant === 'compact'
    const fieldId = h.id('trigger-field')
    const innerRadius = {
      sharp: 'rounded-none',
      rounded: 'rounded-[5px]',
      pill: 'rounded-[17px]',
    }[shape.variant]
    const motion = h.props.reducedMotion
    const triggerContents = [
      h.props.triggerLabel &&
        h.span.class('select-none px-1 text-muted-foreground').children(h.props.triggerLabel),
      h.span
        .attr('aria-hidden', 'true')
        .class(
          cn(
            'relative inline-block shrink-0 overflow-hidden',
            shape.bg,
            compact ? 'size-4' : 'size-5',
          ),
        )
        .style({ ...CHECKER_BG, boxShadow: 'inset 0 0 0 1px rgba(127,127,127,0.25)' })
        .children(h.span.class('absolute inset-0').style({ backgroundColor: h.props.value })),
      h.props.triggerShowValue !== false &&
        h.span.class('text-foreground tabular-nums').children(hex.replace(/^#/, '')),
    ]
    const focus =
      'outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]'
    const popupClass = cn(
      'outline-none',
      motion !== 'always' && [
        'origin-top-left data-[side=top]:origin-bottom-left [--picker-enter:-4px] data-[side=top]:[--picker-enter:4px]',
        'transition-[opacity,translate,scale] duration-80 ease-[cubic-bezier(0.23,1,0.32,1)] data-ending-style:duration-60',
        'data-starting-style:opacity-0 data-ending-style:opacity-0 data-starting-style:scale-y-[0.96] data-ending-style:scale-y-[0.96]',
        'data-starting-style:translate-y-(--picker-enter) data-ending-style:translate-y-(--picker-enter) data-instant:transition-none',
        motion !== 'never' && 'motion-reduce:transition-none',
      ],
    )
    return Popover(h, {
      key: 'popup',
      props: {
        open: h.props.open && h.props.disabled !== true,
        side: 'bottom',
        align: 'start',
        ...(h.props.triggerShowRemove ? { anchor: fieldId } : {}),
        sideOffset: 6,
        positionMethod: 'fixed',
        modal: false,
      },
      onEmit: {
        RequestedOpen: ({ reason }) => Message.OpenChangeRequested({ open: true, reason }),
        RequestedClose: ({ reason }) => Message.OpenChangeRequested({ open: false, reason }),
        Settled: () => undefined,
      },
      view: (popover) => {
        const removable = h.props.triggerShowRemove === true
        const trigger = popover
          .trigger({
            element: h.button
              .attrs({
                type: 'button',
                id: `${h.props.id}-trigger`,
                'aria-label': h.props.triggerAriaLabel ?? h.props.triggerLabel ?? 'Choose color',
                'data-slot': 'color-picker-trigger',
                'data-fluid-hover-index': removable ? 'open' : undefined,
              })
              .disabled(h.props.disabled === true)
              .class(
                cn(
                  'relative flex cursor-pointer items-center disabled:opacity-50',
                  focus,
                  size.gap,
                  size.text,
                  removable
                    ? cn('z-[1] h-full', compact ? 'px-1' : 'px-1.5', innerRadius)
                    : cn(
                        'border border-border bg-transparent transition-colors duration-80 hover:bg-hover data-popup-open:bg-active',
                        size.control,
                        compact ? 'px-1.5' : 'px-2',
                        shape.input,
                        h.props.triggerClassName,
                      ),
                ),
              )
              .style({ fontVariationSettings: fontWeights.normal }),
          })
          .children(triggerContents)
        return h.div
          .class('inline-flex')
          .attrs({ 'data-slot': 'color-picker-popover' })
          .children(
            removable
              ? h.div
                  .id(fieldId)
                  .class(
                    cn(
                      'relative inline-flex items-center border border-border bg-transparent p-0.5',
                      size.control,
                      shape.input,
                      h.props.triggerClassName,
                    ),
                  )
                  .attrs({
                    'data-slot': 'color-picker-trigger-field',
                    'data-fluid-hover-root': '',
                  })
                  .onMount(ObserveFluidHover({ reducedMotion: motion ?? 'user', nearest: 'x' }))
                  .children(
                    h.span
                      .attrs({ 'data-slot': 'fluid-hover-highlight', 'aria-hidden': 'true' })
                      .class(cn(fluidHoverClasses, innerRadius)),
                    trigger,
                    h.button
                      .attrs({
                        type: 'button',
                        'aria-label': `Remove ${h.props.triggerLabel ?? 'color'}`,
                        'data-slot': 'color-picker-remove',
                        'data-fluid-hover-index': 'remove',
                      })
                      .disabled(h.props.disabled === true)
                      .class(
                        cn(
                          'relative z-[1] inline-flex h-full shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-50',
                          focus,
                          innerRadius,
                          compact ? 'w-6' : 'w-7',
                        ),
                      )
                      .on('click', Message.RemoveRequested())
                      .children(
                        h.svg
                          .attrs({
                            width: '14',
                            height: '14',
                            viewBox: '0 0 24 24',
                            fill: 'none',
                            stroke: 'currentColor',
                            'stroke-width': '1.5',
                            'stroke-linecap': 'round',
                            'stroke-linejoin': 'round',
                            'aria-hidden': 'true',
                          })
                          .children(h.path.attr('d', 'M18 6 6 18M6 6l12 12')),
                      ),
                  )
              : trigger,
            popover.portal(h.dialog)?.children(
              popover
                .positioner(h.div.class('z-[var(--z-popover,60)] max-w-[calc(100vw-16px)]'))
                .children(
                  popover
                    .popup(popover.initialFocus(h.div.class(popupClass).attr('tabindex', '-1')))
                    .children(
                      popover
                        .title(h.h2.class('sr-only'))
                        .children(h.props.label ?? 'Color picker'),
                      ColorPicker(h, {
                        key: 'picker',
                        props: { ...h.props, className: cn('shadow-surface-3', h.props.className) },
                        onEmit: {
                          ChangeRequested: Message.ChangeRequested,
                          Committed: Message.Committed,
                          FormatChangeRequested: Message.FormatChangeRequested,
                        },
                      }),
                      h.slots.footer,
                    ),
                ),
            ),
          )
      },
    })
  },
})
