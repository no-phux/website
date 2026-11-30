/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Mount, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { CheckboxReset } from './checkbox-native-reset.js'
import { fontWeights } from './lib/font-weight.js'
import { sizeMap } from './lib/size.js'
import { cn } from './lib/utils.js'

export const CheckboxProps = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  externalLabel: Schema.optionalKey(Schema.Boolean),
  checked: Schema.Boolean,
  indeterminate: Schema.optionalKey(Schema.Boolean),
  disabled: Schema.optionalKey(Schema.Boolean),
  readOnly: Schema.optionalKey(Schema.Boolean),
  required: Schema.optionalKey(Schema.Boolean),
  invalid: Schema.optionalKey(Schema.Boolean),
  name: Schema.optionalKey(Schema.String),
  value: Schema.optionalKey(Schema.String),
  form: Schema.optionalKey(Schema.String),
  describedBy: Schema.optionalKey(Schema.String),
  size: Schema.optionalKey(Schema.Literals(['default', 'compact'])),
  shape: Schema.optionalKey(Schema.Literals(['pill', 'rounded', 'sharp'])),
  reducedMotion: Schema.optionalKey(Schema.Literals(['user', 'always', 'never'])),
  className: Schema.optionalKey(Schema.String),
})
export interface CheckboxProps extends Schema.Schema.Type<typeof CheckboxProps> {}
export const CheckboxEvents = UiSchema.TaggedEnum({
  ChangeRequested: { checked: Schema.Boolean, indeterminate: Schema.Boolean },
})
const Message = UiSchema.TaggedEnum({
  Changed: { checked: Schema.Boolean },
  Reset: { checked: Schema.Boolean, indeterminate: Schema.Boolean },
  Ignored: {},
})

/** Native semantics; a proposed toggle clears mixed state only if the parent accepts it. */
export const Checkbox = Html.component({
  name: 'FluidCheckbox',
  props: CheckboxProps,
  model: Schema.Struct({}),
  message: Message,
  events: CheckboxEvents,
  restore: false,
}).make({
  init: () => ({}),
  update: {
    Changed: ($, { checked }) =>
      $.props.disabled || $.props.readOnly
        ? $.model
        : $.emit(CheckboxEvents.ChangeRequested({ checked, indeterminate: false })),
    Reset: ($, { checked, indeterminate }) =>
      $.emit(CheckboxEvents.ChangeRequested({ checked, indeterminate })),
    Ignored: ($) => $.model,
  },
  view: (h) => {
    const p = h.props
    const mixed = p.indeterminate === true
    const marked = mixed || p.checked
    const compact = p.size === 'compact'
    const state = {
      'data-checked': p.checked && !mixed ? '' : undefined,
      'data-indeterminate': mixed ? '' : undefined,
      'data-disabled': p.disabled ? '' : undefined,
    }
    const root = p.externalLabel
      ? h.span.attr('data-slot', 'checkbox-control')
      : h.label.attrs({ for: p.id, 'data-slot': 'checkbox-field' })
    return root
      .class(
        cn(
          'inline-flex items-center cursor-pointer select-none',
          compact ? 'gap-1' : 'gap-2',
          p.disabled && 'opacity-50 cursor-default',
          p.className,
        ),
      )
      .children(
        h.span
          .class(
            cn(
              'inline-grid shrink-0 grid-cols-1 grid-rows-1 place-items-center',
              compact ? 'size-[14px]' : 'size-4',
            ),
          )
          .children(
            h.input
              .id(p.id)
              .attrs({
                type: 'checkbox',
                name: p.name,
                value: p.value ?? 'on',
                form: p.form,
                required: p.required ? '' : undefined,
                'aria-label': p.label,
                'aria-checked': mixed ? 'mixed' : String(p.checked),
                'aria-readonly': p.readOnly ? 'true' : undefined,
                'aria-invalid': p.invalid ? 'true' : undefined,
                'aria-describedby': p.describedBy,
                'data-slot': 'checkbox',
                ...state,
              })
              .checked(p.checked)
              .prop('indeterminate', mixed)
              .disabled(p.disabled === true)
              .class(
                cn(
                  'col-start-1 row-start-1 m-0 size-full appearance-none cursor-pointer border-[1.5px] border-solid border-border bg-transparent p-0 outline-none transition-[border-color] duration-80 hover:not-data-checked:border-foreground/40 group-hover/field:not-data-checked:border-foreground/40 data-checked:border-transparent group-hover/field:not-data-disabled:data-checked:border-foreground/40 data-indeterminate:border-transparent aria-invalid:not-data-checked:border-destructive/50 focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] disabled:cursor-default motion-reduce:transition-none',
                  p.shape === 'sharp'
                    ? 'rounded-none'
                    : compact
                      ? 'rounded-[4px]'
                      : 'rounded-[5px]',
                ),
              )
              .on('click', () => (p.readOnly ? Message.Ignored() : undefined), {
                preventDefault: true,
              })
              .on('change', ({ checked }) => Message.Changed({ checked }))
              .onMount(
                CheckboxReset({ checked: p.checked, indeterminate: mixed }).pipe(
                  Mount.map(Message.Reset),
                ),
              ),
            h.svg
              .attrs({
                viewBox: '0 0 24 24',
                fill: 'none',
                stroke: 'currentColor',
                'stroke-width': '2',
                'stroke-linecap': 'round',
                'stroke-linejoin': 'round',
                'aria-hidden': 'true',
                ...state,
              })
              .class('pointer-events-none col-start-1 row-start-1 max-w-none text-foreground')
              .attrs({ width: compact ? '16' : '18', height: compact ? '16' : '18' })
              .children(
                h.path
                  .attr('d', mixed ? 'M7 12H17' : 'M6 12L10 16L18 8')
                  .attr('pathLength', '1')
                  .class(
                    cn(
                      'transition-[stroke-dashoffset,opacity]',
                      marked
                        ? '[transition-duration:80ms,0ms] ease-out'
                        : '[transition-duration:40ms,0ms] [transition-delay:0ms,40ms] ease-in',
                      p.reducedMotion !== 'never' && 'motion-reduce:transition-none',
                    ),
                  )
                  .style({
                    opacity: marked ? '1' : '0',
                    strokeDasharray: '1',
                    strokeDashoffset: marked ? '0' : '1',
                    ...(p.reducedMotion === 'always' ? { transition: 'none' } : {}),
                  }),
              ),
          ),
        !p.externalLabel &&
          h.span
            .class(
              cn('inline-grid min-w-0 [overflow-wrap:anywhere]', sizeMap[p.size ?? 'default'].text),
            )
            .children(
              h.span
                .attr('aria-hidden', 'true')
                .class('col-start-1 row-start-1 invisible [text-box:trim-both_cap_alphabetic]')
                .style({ fontVariationSettings: fontWeights.semibold })
                .children(p.label),
              h.span
                .class(
                  cn(
                    'col-start-1 row-start-1 [text-box:trim-both_cap_alphabetic] duration-80',
                    p.reducedMotion !== 'always' && 'transition-[color,font-variation-settings]',
                    p.reducedMotion !== 'never' && 'motion-reduce:transition-none',
                  ),
                )
                .children(p.label),
            ),
      )
  },
})
