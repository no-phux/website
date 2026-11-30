/* @license Derived from Fluid Functionalism cc276ca0. MIT. See NOTICE. */
import { Field as NativeField } from '@effect/ui-kit'
import type { FieldProps as NativeFieldProps } from '@effect/ui-kit/Field'
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { fontWeights } from './lib/font-weight.js'
import { cn } from './lib/utils.js'
import { resolvePresentation, type Presentation } from './card-presentation.js'

export type FieldParts = Parameters<Parameters<typeof NativeField>[1]['view']>[0]
export type FieldOrientation = 'vertical' | 'horizontal' | 'responsive'
export interface FieldPartProps<Msg, R = never> extends Presentation {
  readonly children?: View.Children<Msg, R>
  readonly id?: string
  readonly className?: string
}
export interface FieldProps<Msg, R = never> extends Presentation {
  readonly key?: string
  readonly props: NativeFieldProps
  readonly orientation?: FieldOrientation
  readonly className?: string
  readonly view: (parts: FieldParts) => View.Input<Msg, R>
}
const orientations = {
  vertical: 'flex-col gap-1',
  horizontal:
    'flex-row items-center has-[>[data-slot=field-content]]:items-start has-[>[data-slot=field-content]]:[&>[data-slot=checkbox-control]]:mt-0.5',
  responsive:
    'flex-col gap-1 @md/field-group:flex-row @md/field-group:items-center @md/field-group:*:w-auto @md/field-group:has-[>[data-slot=field-content]]:items-start @md/field-group:has-[>[data-slot=field-content]]:[&>[data-slot=checkbox-control]]:mt-0.5',
}
/** Native Field owns generated labels, descriptions, invalidity and focus lifetime. */
export function Field<Msg, R = never>(h: Html.H<Msg>, options: FieldProps<Msg, R>) {
  const { size } = resolvePresentation(options)
  const orientation = options.orientation ?? 'vertical'
  return NativeField(h, {
    ...options,
    view: (parts) =>
      parts
        .root(h.div)
        .attr('data-slot', 'field')
        .attr('data-orientation', orientation)
        .class(
          cn(
            'group/field flex w-full',
            orientations[orientation],
            orientation === 'horizontal' && size.gap,
            orientation === 'responsive' &&
              (size.variant === 'compact' ? '@md/field-group:gap-1' : '@md/field-group:gap-2'),
            options.className,
          ),
        )
        .children(options.view(parts)),
  })
}
export function FieldSet<Msg, R = never>(h: Html.H<Msg>, props: FieldPartProps<Msg, R>) {
  return h.fieldset
    .attr('data-slot', 'field-set')
    .attr('id', props.id)
    .class(cn('m-0 flex min-w-0 flex-col gap-3 border-0 p-0', props.className))
    .children(props.children)
}
export function FieldGroup<Msg, R = never>(h: Html.H<Msg>, props: FieldPartProps<Msg, R>) {
  return h.div
    .attr('data-slot', 'field-group')
    .attr('id', props.id)
    .class(cn('@container/field-group flex w-full flex-col gap-3', props.className))
    .children(props.children)
}
export function FieldContent<Msg, R = never>(h: Html.H<Msg>, props: FieldPartProps<Msg, R>) {
  return h.div
    .attr('data-slot', 'field-content')
    .attr('id', props.id)
    .class(cn('flex min-w-0 flex-1 flex-col gap-1', props.className))
    .children(props.children)
}
export function FieldLegend<Msg, R = never>(
  h: Html.H<Msg>,
  props: FieldPartProps<Msg, R> & { readonly variant?: 'legend' | 'label' },
) {
  const legend = props.variant !== 'label'
  const { size } = resolvePresentation(props)
  return h.legend
    .attr('data-slot', 'field-legend')
    .attr('id', props.id)
    .attr('data-variant', props.variant ?? 'legend')
    .style({ fontVariationSettings: legend ? fontWeights.semibold : fontWeights.normal })
    .class(
      cn(
        'mb-1 p-0',
        legend
          ? cn(size.type.subtitle, 'text-foreground')
          : cn(size.type.body, 'text-muted-foreground'),
        props.className,
      ),
    )
    .children(props.children)
}
export function FieldLabel<Msg, R = never>(
  h: Html.H<Msg>,
  props: FieldPartProps<Msg, R> & { readonly htmlFor?: string },
) {
  const { size, shape } = resolvePresentation(props)
  return h.label
    .attr('data-slot', 'field-label')
    .attr('id', props.id)
    .attr('for', props.htmlFor)
    .style({ fontVariationSettings: fontWeights.normal })
    .class(
      cn(
        'w-fit text-muted-foreground group-data-[orientation=horizontal]/field:text-foreground group-data-[invalid]/field:text-destructive',
        size.type.body,
        'has-[>[data-slot=field]]:block has-[>[data-slot=field]]:w-full has-[>[data-slot=field]]:border has-[>[data-slot=field]]:border-border',
        {
          pill: 'has-[>[data-slot=field]]:rounded-3xl',
          rounded: 'has-[>[data-slot=field]]:rounded-xl',
          sharp: 'has-[>[data-slot=field]]:rounded-[1px]',
        }[shape.variant],
        size.variant === 'compact'
          ? 'has-[>[data-slot=field]]:p-2.5'
          : 'has-[>[data-slot=field]]:p-3',
        'has-[>[data-slot=field]]:transition-[background-color,border-color] has-[>[data-slot=field]]:duration-80 motion-reduce:transition-none has-[>[data-slot=field]]:hover:bg-hover has-[[data-checked]]:border-foreground/40 has-[>[data-slot=field]]:has-focus-visible:ring-1 has-[>[data-slot=field]]:has-focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
        props.className,
      ),
    )
    .children(props.children)
}
export function FieldTitle<Msg, R = never>(h: Html.H<Msg>, props: FieldPartProps<Msg, R>) {
  return h.div
    .attr('data-slot', 'field-title')
    .attr('id', props.id)
    .class(cn(resolvePresentation(props).size.type.body, 'text-foreground', props.className))
    .style({ fontVariationSettings: fontWeights.normal })
    .children(props.children)
}
export function FieldDescription<Msg, R = never>(h: Html.H<Msg>, props: FieldPartProps<Msg, R>) {
  return h.p
    .attr('data-slot', 'field-description')
    .attr('id', props.id)
    .class(
      cn(
        resolvePresentation(props).size.type.caption,
        'text-pretty text-muted-foreground',
        props.className,
      ),
    )
    .style({ fontVariationSettings: fontWeights.normal })
    .children(props.children)
}
export function FieldSeparator<Msg, R = never>(h: Html.H<Msg>, props: FieldPartProps<Msg, R>) {
  return h.div
    .attr('data-slot', 'field-separator')
    .attr('id', props.id)
    .class(cn('relative flex h-5 items-center', props.className))
    .children(
      h.div.attr('aria-hidden', 'true').class('absolute inset-x-0 top-1/2 h-px bg-border'),
      Boolean(props.children?.length) &&
        h.span
          .class(
            cn(
              'relative mx-auto bg-background px-2 text-muted-foreground',
              resolvePresentation(props).size.type.caption,
            ),
          )
          .style({ fontVariationSettings: fontWeights.normal })
          .children(props.children),
    )
}
/** Apply native parts.error to this builder to preserve the generated error id. */
export function FieldError<Msg, R = never>(
  h: Html.H<Msg>,
  props: FieldPartProps<Msg, R> & {
    readonly errors?: ReadonlyArray<{ readonly message?: string } | undefined>
  },
) {
  const messages = [
    ...new Set((props.errors ?? []).flatMap((error) => (error?.message ? [error.message] : []))),
  ]
  const children = props.children?.filter((child) => child !== null && child !== '')
  if (!children?.length && !messages.length) return undefined
  const { size } = resolvePresentation(props)
  return h.div
    .attr('data-slot', 'field-error')
    .attr('id', props.id)
    .attr('role', 'alert')
    .class(cn('flex items-start text-destructive', size.gap, size.type.caption, props.className))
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
          'aria-hidden': 'true',
        })
        .class('mt-px shrink-0')
        .children(
          h.circle.attrs({ cx: '12', cy: '12', r: '10' }),
          h.path.attrs({ d: 'M12 8v4m0 4h.01' }),
        ),
      h.div
        .class('min-w-0')
        .children(
          children?.length
            ? children
            : messages.length > 1
              ? h.ul
                  .class('m-0 flex list-none flex-col gap-1 p-0')
                  .children(messages.map((message) => h.li.children(message)))
              : messages,
        ),
    )
}
