/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import type { Html } from '@effect/ui/html'
import { shapeMap } from './lib/shape.js'
import { sizeMap } from './lib/size.js'
import { fontWeights } from './lib/font-weight.js'
import { cn } from './lib/utils.js'
import {
  formControlClasses,
  InitializeTextareaDefault,
  type FormControlProps,
} from './form-control.js'

export { InitializeTextareaDefault } from './form-control.js'

export interface TextareaProps<Msg> extends FormControlProps<Msg> {
  readonly appearance?: 'default' | 'editor'
}

/** Parent-controlled value; no instance key, private model or resource Layer. */
export function Textarea<Msg>(h: Html.H<Msg>, props: TextareaProps<Msg>) {
  const size = sizeMap[props.size ?? 'default']
  const shape = shapeMap[props.shape ?? 'rounded']
  const compact = size.variant === 'compact'
  const element = h.textarea
    .id(props.id)
    .value(props.value)
    .prop('defaultValue', props.value)
    .onMount(InitializeTextareaDefault({ value: props.value }))
    .disabled(props.disabled === true)
    .attrs({
      readonly: props.readOnly ? '' : undefined,
      required: props.required ? '' : undefined,
      name: props.name,
      placeholder: props.placeholder,
      'aria-invalid': props.invalid ? 'true' : undefined,
      'aria-label': props.ariaLabel,
      'aria-describedby': props.describedBy,
      'data-slot': 'textarea',
    })
    .class(
      cn(
        formControlClasses,
        'field-sizing-content resize-none',
        compact ? 'min-h-[64px] py-1 max-h-[190px]' : 'min-h-[76px] py-[7px] max-h-[216px]',
        shape.variant === 'pill' ? shape.mergedBg : shape.input,
        size.px,
        size.field,
        props.appearance === 'editor' && 'min-h-[320px] max-h-none! font-mono',
        props.className,
      ),
    )
    .style({ fontVariationSettings: fontWeights.normal })
  return props.disabled || props.readOnly || props.onUpdate === undefined
    ? element
    : element.on('input', ({ value }) => props.onUpdate?.({ value }))
}
