/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Input as NativeInput } from '@effect/ui-kit'
import type { InputElement } from '@effect/ui-kit/Input'
import type { Html } from '@effect/ui/html'
import { nestedRadius, shapeMap } from './lib/shape.js'
import { sizeMap } from './lib/size.js'
import { fontWeights } from './lib/font-weight.js'
import { cn } from './lib/utils.js'
import { formControlClasses, type FormControlProps } from './form-control.js'
import { BindInputStepper, ObserveInputFiles } from './input-resources.js'

type TextInputType = 'text' | 'email' | 'password' | 'search' | 'tel' | 'url' | 'date'
interface InputPresentation<Msg> extends Omit<
  FormControlProps<Msg>,
  'value' | 'onUpdate' | 'readOnly'
> {
  readonly element?: InputElement<Msg>
}
interface ControlledInputProps<Msg> extends FormControlProps<Msg> {
  readonly element?: InputElement<Msg>
}
export interface InputProps<Msg> extends ControlledInputProps<Msg> {
  readonly type?: TextInputType
}
export interface NumberInputProps<Msg> extends ControlledInputProps<Msg> {
  readonly min?: number
  readonly max?: number
  readonly step?: number | 'any'
}
export interface FileInputProps<Msg> extends InputPresentation<Msg> {
  readonly accept?: string
  readonly multiple?: boolean
  readonly onFiles?: (files: ReadonlyArray<File>) => NoInfer<Msg> | undefined
}

const icon = <Msg>(h: Html.H<Msg>, size: number, path: string, className?: string) =>
  h.svg
    .attrs({
      width: String(size),
      height: String(size),
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    })
    .class(className)
    .children(h.path.attr('d', path))

function presentInput<Msg>(
  input: InputElement<Msg>,
  props: InputPresentation<Msg>,
  type: TextInputType | 'number' | 'file',
  extraClass?: string,
) {
  const size = sizeMap[props.size ?? 'default']
  return input
    .id(props.id)
    .attrs({
      type,
      required: props.required ? '' : undefined,
      name: props.name,
      placeholder: props.placeholder,
      'aria-invalid': props.invalid ? 'true' : undefined,
      'aria-label': props.ariaLabel,
      'aria-describedby': props.describedBy,
      'data-slot': 'input',
    })
    .class(
      cn(
        formControlClasses,
        shapeMap[props.shape ?? 'rounded'].input,
        size.control,
        size.px,
        size.field,
        extraClass,
        props.className,
      ),
    )
    .style({ fontVariationSettings: fontWeights.normal })
}

function controlledInput<Msg>(h: Html.H<Msg>, props: ControlledInputProps<Msg>) {
  return NativeInput(h, {
    element: props.element,
    props: { value: props.value, disabled: props.disabled },
    onUpdate: props.readOnly ? undefined : props.onUpdate,
  })
    .prop('defaultValue', props.value)
    .attr('readonly', props.readOnly ? '' : undefined)
}

/** The parent accepts or rejects each proposed text value. */
export function Input<Msg>(h: Html.H<Msg>, props: InputProps<Msg>) {
  return presentInput(controlledInput(h, props), props, props.type ?? 'text')
}

/** Uncontrolled file picker. The native form retains its FileList until reset or replacement. */
export function FileInput<Msg>(h: Html.H<Msg>, props: FileInputProps<Msg>) {
  const size = sizeMap[props.size ?? 'default']
  const compact = size.variant === 'compact'
  const picker = presentInput(
    (props.element ?? h.input).disabled(props.disabled === true),
    props,
    'file',
    cn(
      'peer text-muted-foreground data-has-file:text-foreground',
      'file:mr-2 file:cursor-pointer file:border-0 file:bg-transparent file:p-0 file:font-[inherit] file:text-[length:inherit] file:text-foreground',
      compact ? 'py-1 pl-7' : 'py-[7px] pl-9',
    ),
  )
    .attrs({ accept: props.accept, multiple: props.multiple ? '' : undefined })
    .onMount(ObserveInputFiles({}))
  return h.span
    .attr('data-slot', 'input-file')
    .class('relative block w-full min-w-0')
    .children(
      props.onFiles === undefined
        ? picker
        : picker.on('change', ({ files }) => props.onFiles?.(files)),
      icon(
        h,
        size.icon,
        'M6 22h12a2 2 0 0 0 2-2V8l-6-6H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2zM14 2v6h6',
        cn(
          'pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground transition-colors duration-80 peer-data-has-file:text-foreground',
          compact ? 'left-2.5' : 'left-3',
        ),
      ),
    )
}

/** Native number input with larger pointer steppers and unmodified keyboard semantics. */
export function NumberInput<Msg>(h: Html.H<Msg>, props: NumberInputProps<Msg>) {
  const size = sizeMap[props.size ?? 'default']
  const shape = shapeMap[props.shape ?? 'rounded']
  const compact = size.variant === 'compact'
  const inset = compact ? 2 : 4
  const format = (value: number | 'any' | undefined) =>
    value === undefined ? undefined : String(value)
  const input = presentInput(
    controlledInput(h, props),
    props,
    'number',
    cn(
      '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
      compact ? 'pr-[54px]' : 'pr-[68px]',
    ),
  ).attrs({ min: format(props.min), max: format(props.max), step: format(props.step) })
  const stepButton = (direction: 'down' | 'up') =>
    h.button
      .attrs({
        type: 'button',
        tabindex: '-1',
        'aria-label': direction === 'up' ? 'Increase' : 'Decrease',
        'data-input-step': direction,
      })
      .disabled(props.disabled === true || props.readOnly === true)
      .class(
        cn(
          'group/step flex shrink-0 cursor-pointer items-center justify-center text-muted-foreground outline-none transition-colors duration-80 hover:bg-hover hover:text-foreground disabled:pointer-events-none',
          compact ? 'size-6' : 'size-7',
        ),
      )
      .style({ borderRadius: `${nestedRadius(shape.bgRadius, inset)}px` })
      .children(icon(h, size.icon, direction === 'up' ? 'M5 12h14M12 5v14' : 'M5 12h14'))
  return h.span
    .attr('data-slot', 'input-number')
    .class('relative block w-full min-w-0')
    .onMount(BindInputStepper({}))
    .children(
      input,
      h.span
        .class('absolute inset-y-0 flex items-center')
        .style({ right: `${inset}px` })
        .children(stepButton('down'), stepButton('up')),
    )
}
