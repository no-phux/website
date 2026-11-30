/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Mount, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { RadioGroupReset } from './checkbox-native-reset.js'
import { ObserveFluidHover, fluidHoverClasses } from './fluid-hover-motion.js'
import { ObserveRadioGroupMotion } from './radio-group-motion.js'
import { fontWeights } from './lib/font-weight.js'
import { shapeMap } from './lib/shape.js'
import { sizeMap } from './lib/size.js'
import { cn } from './lib/utils.js'

export const RadioItem = Schema.Struct({
  value: Schema.String,
  label: Schema.String,
  disabled: Schema.optionalKey(Schema.Boolean),
})
export interface RadioItem extends Schema.Schema.Type<typeof RadioItem> {}
export const RadioGroupProps = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  name: Schema.String,
  value: Schema.NullOr(Schema.String),
  items: Schema.Array(RadioItem),
  disabled: Schema.optionalKey(Schema.Boolean),
  readOnly: Schema.optionalKey(Schema.Boolean),
  required: Schema.optionalKey(Schema.Boolean),
  invalid: Schema.optionalKey(Schema.Boolean),
  form: Schema.optionalKey(Schema.String),
  describedBy: Schema.optionalKey(Schema.String),
  size: Schema.optionalKey(Schema.Literals(['default', 'compact'])),
  shape: Schema.optionalKey(Schema.Literals(['pill', 'rounded', 'sharp'])),
  reducedMotion: Schema.optionalKey(Schema.Literals(['user', 'always', 'never'])),
  className: Schema.optionalKey(Schema.String),
})
export interface RadioGroupProps extends Schema.Schema.Type<typeof RadioGroupProps> {}
export const RadioGroupEvents = UiSchema.TaggedEnum({
  ChangeRequested: { value: Schema.NullOr(Schema.String) },
})
const Message = UiSchema.TaggedEnum({
  Picked: { value: Schema.String },
  Reset: { value: Schema.NullOr(Schema.String) },
  Ignored: {},
})

/** Unique item values and a name unique to this form identify the native radio group. */
export const RadioGroup = Html.component({
  name: 'FluidRadioGroup',
  props: RadioGroupProps,
  model: Schema.Struct({}),
  message: Message,
  events: RadioGroupEvents,
  restore: false,
}).make({
  init: () => ({}),
  update: {
    Picked: ($, { value }) => {
      const item = $.props.items.find((item) => item.value === value)
      return $.props.disabled ||
        $.props.readOnly ||
        item === undefined ||
        item.disabled ||
        $.props.value === value
        ? $.model
        : $.emit(RadioGroupEvents.ChangeRequested({ value }))
    },
    Reset: ($, { value }) => $.emit(RadioGroupEvents.ChangeRequested({ value })),
    Ignored: ($) => $.model,
  },
  view: (h) => {
    const p = h.props
    const size = sizeMap[p.size ?? 'default']
    const shape = shapeMap[p.shape ?? 'rounded']
    const compact = p.size === 'compact'
    const reducedMotion = p.reducedMotion ?? 'user'
    return h.fieldset
      .id(p.id)
      .attrs({
        role: 'radiogroup',
        'aria-label': p.label,
        'aria-describedby': p.describedBy,
        'aria-invalid': p.invalid ? 'true' : undefined,
        'aria-readonly': p.readOnly ? 'true' : undefined,
        'aria-required': p.required ? 'true' : undefined,
        form: p.form,
        'data-slot': 'fluid-selection-group',
      })
      .disabled(p.disabled === true)
      .class(cn('m-0 w-72 max-w-full min-w-0 border-0 p-0 select-none', p.className))
      .onMount(RadioGroupReset({ value: p.value }).pipe(Mount.map(Message.Reset)))
      .children(
        h.div
          .attr('data-fluid-hover-root', '')
          .class('group/radio-group relative flex min-w-0 flex-col gap-0.5')
          .onMount(ObserveFluidHover({ reducedMotion, nearest: 'y' }))
          .children(
            h.span
              .attrs({ 'aria-hidden': 'true', 'data-radio-selection': '' })
              .class(cn('pointer-events-none absolute left-0 top-0 bg-active opacity-0', shape.bg))
              .onMount(ObserveRadioGroupMotion({ reducedMotion })),
            h.span
              .attrs({ 'aria-hidden': 'true', 'data-slot': 'fluid-hover-highlight' })
              .class(cn(fluidHoverClasses, shape.bg)),
            h.span
              .attrs({ 'aria-hidden': 'true', 'data-radio-focus': '' })
              .class(
                cn(
                  'pointer-events-none absolute left-0 top-0 z-20 border border-[color:var(--focus-ring,#6B97FF)] opacity-0',
                  shape.focusRing,
                ),
              ),
            p.items.map((item) => {
              const selected = p.value === item.value
              const disabled = p.disabled === true || item.disabled === true
              return h.label
                .key(item.value)
                .attrs({
                  'data-slot': 'fluid-radio-item',
                  'data-checked': selected ? '' : undefined,
                  'data-disabled': disabled ? '' : undefined,
                  'aria-disabled': disabled ? 'true' : undefined,
                  'data-fluid-hover-index': item.value,
                })
                .class(
                  cn(
                    'group/radio-item relative z-10 flex cursor-pointer items-center outline-none has-focus-visible:ring-1 has-focus-visible:ring-[color:var(--focus-ring,#6B97FF)] group-data-[radio-enhanced]/radio-group:has-focus-visible:ring-0',
                    compact ? 'min-h-7 py-2' : 'min-h-9 py-3',
                    size.gap,
                    shape.item,
                    size.px,
                    selected && 'bg-active group-data-[radio-enhanced]/radio-group:bg-transparent',
                    disabled && 'opacity-50 cursor-default',
                  ),
                )
                .children(
                  h.span
                    .class(cn('relative shrink-0', compact ? 'size-[14px]' : 'size-4'))
                    .children(
                      h.input
                        .attrs({
                          type: 'radio',
                          name: p.name,
                          value: item.value,
                          form: p.form,
                          required: p.required ? '' : undefined,
                          'aria-label': item.label,
                          'aria-readonly': p.readOnly ? 'true' : undefined,
                          'data-slot': 'radio',
                        })
                        .checked(selected)
                        .disabled(disabled)
                        .class(
                          cn(
                            'peer m-0 size-full appearance-none cursor-pointer rounded-full border-solid border-[1.5px] border-border bg-transparent outline-none transition-[border-color] duration-80 group-data-[fluid-hover-active]/radio-item:not-checked:border-neutral-400 group-data-[fluid-hover-active]/radio-item:dark:not-checked:border-neutral-500 checked:border-transparent disabled:cursor-default motion-reduce:transition-none',
                          ),
                        )
                        .on('click', () => (p.readOnly ? Message.Ignored() : undefined), {
                          preventDefault: true,
                        })
                        .on(
                          'keydown',
                          ({ key }) =>
                            p.readOnly &&
                            (key.startsWith('Arrow') || key === ' ' || key === 'Enter')
                              ? Message.Ignored()
                              : key === 'Enter'
                                ? Message.Picked({ value: item.value })
                                : undefined,
                          { preventDefault: true },
                        )
                        .on('change', ({ checked }) =>
                          checked ? Message.Picked({ value: item.value }) : undefined,
                        ),
                      h.span
                        .attrs({ 'aria-hidden': 'true' })
                        .class(
                          'pointer-events-none absolute inset-0 flex items-center justify-center',
                        )
                        .children(
                          h.span
                            .class(
                              cn(
                                'rounded-full bg-foreground transition-[transform,opacity] duration-80',
                                p.reducedMotion !== 'never' && 'motion-reduce:transition-none',
                                compact ? 'size-[7px]' : 'size-2',
                              ),
                            )
                            .style({
                              opacity: selected ? '1' : '0',
                              transform: selected ? 'scale(1)' : 'scale(0.3)',
                              ...(p.reducedMotion === 'always' ? { transition: 'none' } : {}),
                            }),
                        ),
                    ),
                  h.span
                    .class(cn('inline-grid min-w-0 [overflow-wrap:anywhere]', size.text))
                    .children(
                      h.span
                        .attrs({ 'aria-hidden': 'true' })
                        .class(
                          'col-start-1 row-start-1 invisible [text-box:trim-both_cap_alphabetic]',
                        )
                        .style({ fontVariationSettings: fontWeights.semibold })
                        .children(item.label),
                      h.span
                        .class(
                          cn(
                            'col-start-1 row-start-1 transition-[color,font-variation-settings] duration-80 [text-box:trim-both_cap_alphabetic] motion-reduce:transition-none',
                            selected
                              ? 'text-foreground'
                              : 'text-muted-foreground group-data-[fluid-hover-active]/radio-item:text-foreground',
                          ),
                        )
                        .style({
                          fontVariationSettings: selected
                            ? fontWeights.semibold
                            : fontWeights.normal,
                        })
                        .children(item.label),
                    ),
                )
            }),
          ),
      )
  },
})
