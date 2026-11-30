/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import type { Html } from '@effect/ui/html'
import type { View } from '@effect/ui'
import { fontWeights } from './lib/font-weight.js'
import { sizeMap, type SizeVariant } from './lib/size.js'
import { shapeMap, type ShapeVariant } from './lib/shape.js'
import { cn } from './lib/utils.js'

export interface BreadcrumbPartProps<Msg, R = never> {
  readonly children?: View.Children<Msg, R>
  readonly className?: string
  readonly size?: SizeVariant | undefined
  readonly shape?: ShapeVariant | undefined
}
export interface BreadcrumbCrumbProps<Msg, R = never> extends BreadcrumbPartProps<Msg, R> {
  readonly id: string
  readonly label: string
  readonly href?: string
  readonly disabled?: boolean
  readonly open?: boolean
  readonly truncated?: boolean
  readonly separator?: View.Content<Msg, R> | string | null
  readonly onPress?: NoInfer<Msg>
}

export function BreadcrumbList<Msg, R = never>(
  h: Html.H<Msg>,
  props: BreadcrumbPartProps<Msg, R> = {},
) {
  return h.ol
    .attr('data-slot', 'breadcrumb-list')
    .class(
      cn(
        'flex min-w-0 flex-nowrap items-center text-muted-foreground',
        sizeMap[props.size ?? 'default'].text,
        props.className,
      ),
    )
    .children(props.children)
}
export function BreadcrumbItem<Msg, R = never>(
  h: Html.H<Msg>,
  props: BreadcrumbPartProps<Msg, R> = {},
) {
  return h.li
    .attr('data-slot', 'breadcrumb-item')
    .class(
      cn(
        'inline-flex min-w-0 shrink-0 items-center has-[[data-slot=breadcrumb-page]]:shrink',
        props.className,
      ),
    )
    .children(props.children)
}
export function BreadcrumbEllipsis<Msg>(h: Html.H<Msg>) {
  return h.span
    .attrs({ 'data-slot': 'breadcrumb-ellipsis', 'aria-hidden': 'true' })
    .class('inline-flex items-center justify-center')
    .children(
      h.svg
        .attrs({ width: '16', height: '16', viewBox: '0 0 24 24', fill: 'currentColor' })
        .children([5, 12, 19].map((cx) => h.circle.attrs({ cx: String(cx), cy: '12', r: '1' }))),
    )
}

function crumb<Msg, R>(
  h: Html.H<Msg>,
  kind: 'link' | 'button' | 'page',
  props: BreadcrumbCrumbProps<Msg, R>,
  measurement: true,
): Html.Element<Msg, R, Html.Events, HTMLSpanElement, 'span'>
function crumb<Msg, R>(
  h: Html.H<Msg>,
  kind: 'button',
  props: BreadcrumbCrumbProps<Msg, R>,
  measurement?: false,
): Html.Element<Msg, R, Html.Events, HTMLButtonElement, 'button'>
function crumb<Msg, R>(
  h: Html.H<Msg>,
  kind: 'link',
  props: BreadcrumbCrumbProps<Msg, R>,
  measurement?: false,
): Html.Element<Msg, R, Html.Events, HTMLAnchorElement, 'a'>
function crumb<Msg, R>(
  h: Html.H<Msg>,
  kind: 'page',
  props: BreadcrumbCrumbProps<Msg, R>,
  measurement?: false,
): Html.Element<Msg, R, Html.Events, HTMLSpanElement, 'span'>
function crumb<Msg, R>(
  h: Html.H<Msg>,
  kind: 'link' | 'button' | 'page',
  props: BreadcrumbCrumbProps<Msg, R>,
  measurement = false,
) {
  const size = sizeMap[props.size ?? 'default']
  const compact = size.variant === 'compact'
  const builder = measurement
    ? h.span
    : kind === 'link'
      ? h.a
      : kind === 'button'
        ? h.button
        : h.span
  return builder
    .attr('id', measurement ? undefined : props.id)
    .attrs({
      'aria-label': measurement ? undefined : props.label,
      'data-breadcrumb-target': measurement ? undefined : '',
      'data-slot': `breadcrumb-${kind}`,
      href: !measurement && kind === 'link' && !props.disabled ? props.href : undefined,
      type: !measurement && kind === 'button' ? 'button' : undefined,
      disabled: !measurement && kind === 'button' && props.disabled ? '' : undefined,
      'aria-disabled': !measurement && (kind === 'page' || props.disabled) ? 'true' : undefined,
      'aria-current': !measurement && kind === 'page' ? 'page' : undefined,
      role: !measurement && kind === 'page' ? 'link' : undefined,
      title: props.truncated && !props.open ? props.label : undefined,
    })
    .class(
      cn(
        'relative inline-flex min-w-0 shrink-0 items-center whitespace-nowrap',
        compact
          ? "[&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5"
          : "[&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        size.segmentItem,
        size.itemPx,
        compact ? 'gap-1' : 'gap-1.5',
        shapeMap[props.shape ?? 'rounded'].item,
        kind === 'page'
          ? 'shrink cursor-default text-foreground'
          : cn(
              compact ? 'max-w-40' : 'max-w-48',
              'shrink-0 cursor-pointer text-muted-foreground outline-none transition-colors duration-80 hover:text-foreground focus-visible:text-foreground focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] disabled:pointer-events-none disabled:opacity-50',
              props.open && 'text-foreground',
            ),
        compact
          ? '[li:not(:last-child)_&]:has-[>[data-slot=breadcrumb-separator]]:pr-1'
          : '[li:not(:last-child)_&]:has-[>[data-slot=breadcrumb-separator]]:pr-1.5',
        props.className,
      ),
    )
    .style({ fontVariationSettings: fontWeights.normal })
    .on('click', () =>
      measurement || props.disabled || kind === 'page' ? undefined : props.onPress,
    )
    .children(
      props.children ?? [
        h.span
          .attr('data-slot', 'breadcrumb-label')
          .class('min-w-0 truncate')
          .children(props.label),
      ],
      kind !== 'page' &&
        props.separator !== null &&
        h.span
          .attrs({ 'data-slot': 'breadcrumb-separator', 'aria-hidden': 'true' })
          .class(
            cn(
              'inline-flex select-none items-center justify-center text-muted-foreground [li:last-child_&]:hidden',
              compact ? '[&>svg]:!size-3' : '[&>svg]:!size-3.5',
            ),
          )
          .children(
            props.separator ??
              h.svg
                .attrs({
                  width: String(size.icon - 2),
                  height: String(size.icon - 2),
                  viewBox: '0 0 24 24',
                  fill: 'none',
                  stroke: 'currentColor',
                  'stroke-width': '1.5',
                })
                .children(h.path.attr('d', 'm9 18 6-6-6-6')),
          ),
    )
}

export function BreadcrumbLink<Msg, R = never>(
  h: Html.H<Msg>,
  props: BreadcrumbCrumbProps<Msg, R>,
) {
  return crumb(h, 'link', props)
}
export function BreadcrumbButton<Msg, R = never>(
  h: Html.H<Msg>,
  props: BreadcrumbCrumbProps<Msg, R>,
) {
  return crumb(h, 'button', props)
}
export function BreadcrumbPage<Msg, R = never>(
  h: Html.H<Msg>,
  props: BreadcrumbCrumbProps<Msg, R>,
) {
  return crumb(h, 'page', props)
}

/** Noninteractive geometry mirror shares the exact crumb classes and separator markup. */
export function BreadcrumbMeasurement<Msg, R = never>(
  h: Html.H<Msg>,
  props: BreadcrumbCrumbProps<Msg, R> & { readonly current?: boolean },
) {
  return crumb(h, props.current ? 'page' : 'button', props, true)
}
