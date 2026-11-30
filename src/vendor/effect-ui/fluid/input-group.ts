/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { Input } from './input.js'
import type { InputProps } from './input.js'
import { resolvePresentation, type Presentation } from './card-presentation.js'
import { fontWeights } from './lib/font-weight.js'
import { cn } from './lib/utils.js'
import { FocusInputField, ObserveInputGroup } from './input-group-observer.js'

export interface InputGroupProps<Msg, R = never> extends Presentation {
  readonly id?: string
  readonly hoverMode?: 'fluid' | 'standard'
  readonly className?: string
  readonly children: View.Children<Msg, R> | ((presentation: Presentation) => View.Children<Msg, R>)
}
/** Explicit size/shape props replace Foldkit's presentation context. No parent message binding. */
export function InputGroup<Msg, R = never>(h: Html.H<Msg>, props: InputGroupProps<Msg, R>) {
  return h.div
    .attr('id', props.id)
    .attr('data-slot', 'input-group')
    .class(cn('relative flex flex-col gap-3 w-72 max-w-full', props.className))
    .onMount(ObserveInputGroup({ mode: props.hoverMode ?? 'fluid' }))
    .children(typeof props.children === 'function' ? props.children(props) : props.children)
}
export interface InputFieldProps<Msg, R = never> extends InputProps<Msg> {
  readonly index?: number
  readonly label: string
  readonly labelHidden?: boolean
  readonly icon?: View.Content<Msg, R>
  readonly error?: string
}
/** Native controlled input; label/error ids and container focus stay inside the composition. */
export function InputField<Msg, R = never>(h: Html.H<Msg>, props: InputFieldProps<Msg, R>) {
  const { size, shape } = resolvePresentation(props)
  const error = Boolean(props.error)
  return h.div
    .attrs({
      'data-slot': 'input-field',
      'data-fluid-hover-index': String(props.index ?? 0),
      'data-disabled': props.disabled ? '' : undefined,
      'data-invalid': error ? '' : undefined,
    })
    .class(
      cn(
        'group/input-field flex flex-col gap-1 cursor-text',
        props.disabled && 'opacity-50 pointer-events-none',
        props.className,
      ),
    )
    .onMount(FocusInputField({}))
    .children(
      h.label
        .attr('for', props.id)
        .class(cn(props.labelHidden ? 'sr-only' : 'inline-grid', size.text))
        .children(
          h.span
            .attr('aria-hidden', 'true')
            .class('col-start-1 row-start-1 invisible')
            .style({ fontVariationSettings: fontWeights.semibold })
            .children(props.label),
          h.span
            .class(
              cn('col-start-1 row-start-1', error ? 'text-destructive' : 'text-muted-foreground'),
            )
            .style({ fontVariationSettings: fontWeights.normal })
            .children(props.label),
        ),
      h.div
        .attr('data-slot', 'input-container')
        .class(
          cn(
            `flex items-center ${size.gap} ${shape.input} ${size.px} ${size.control} ring-1 ring-inset transition-[color,background-color,border-radius,box-shadow] duration-80`,
            'bg-transparent group-data-[fluid-hover-active]/input-field:bg-hover group-focus-within/input-field:bg-transparent group-focus-within/input-field:ring-foreground/40',
            error ? 'ring-destructive/50' : 'ring-border',
          ),
        )
        .children(
          props.icon &&
            h.span
              .attr('aria-hidden', 'true')
              .class(
                'shrink-0 text-muted-foreground transition-[color,stroke-width] duration-80 group-data-[fluid-hover-active]/input-field:text-foreground group-focus-within/input-field:text-foreground [&_svg]:stroke-[1.5] group-data-[fluid-hover-active]/input-field:[&_svg]:stroke-[2] group-focus-within/input-field:[&_svg]:stroke-[2]',
              )
              .children(props.icon),
          Input(h, {
            ...props,
            invalid: error || props.invalid === true,
            describedBy: [props.describedBy, error ? `${props.id}-error` : undefined]
              .filter(Boolean)
              .join(' '),
            className: cn(
              'w-full rounded-none bg-transparent text-foreground placeholder:text-muted-foreground outline-none font-[inherit] p-0 ring-0 focus-visible:ring-0 border-0',
              size.field,
            ),
          }),
        ),
      error &&
        h.div
          .id(`${props.id}-error`)
          .attr('role', 'alert')
          .class(cn('flex items-center text-destructive', size.gap, size.type.caption))
          .style({ fontVariationSettings: fontWeights.normal })
          .children(
            h.svg
              .attrs({
                width: size.variant === 'compact' ? '12' : '14',
                height: size.variant === 'compact' ? '12' : '14',
                viewBox: '0 0 24 24',
                fill: 'none',
                stroke: 'currentColor',
                'stroke-width': '1.75',
                'stroke-linecap': 'round',
                'stroke-linejoin': 'round',
                'aria-hidden': 'true',
              })
              .class('shrink-0')
              .children(
                h.path.attr(
                  'd',
                  'M12 8v4m0 4h.01M22 12c0 5.523-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2s10 4.477 10 10Z',
                ),
              ),
            props.error,
          ),
    )
}
