/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { Collapsible } from '@effect/ui-kit'
import { Badge } from './badge.js'
import type { BadgeProps } from './badge.js'
import { type Presentation, resolvePresentation } from './card-presentation.js'
import { fontWeights } from './lib/font-weight.js'
import { cn } from './lib/utils.js'

export interface ThinkingStepsProps<Msg, R = never> extends Presentation {
  readonly key: string
  readonly open: boolean
  readonly onToggled: (open: boolean) => NoInfer<Msg>
  readonly disabled?: boolean
  readonly running?: boolean
  readonly label?: View.Input<Msg, R>
  readonly meta?: View.Input<Msg, R>
  readonly details?: ReadonlyArray<string>
  readonly children?: View.Children<Msg, R>
  readonly className?: string
  readonly triggerClassName?: string
  readonly contentClassName?: string
  readonly compose?: (
    header: View.Content<Msg, R>,
    panel: View.Content<Msg, R> | undefined,
  ) => View.Children<Msg, R>
}

/** Controlled disclosure. The native kit owns ARIA, panel retention and keyboard activation. */
export function ThinkingSteps<Msg, R = never>(h: Html.H<Msg>, props: ThinkingStepsProps<Msg, R>) {
  const { shape, size } = resolvePresentation(props)
  const compact = size.variant === 'compact'
  const details = props.details !== undefined
  return Collapsible(h, {
    key: props.key,
    props: { open: props.open, disabled: props.disabled ?? false, keepMounted: true },
    onEmit: { Toggled: ({ open }) => props.onToggled(open), Settled: () => undefined },
    view: (parts) => {
      const label = props.label ?? (details ? 'Details' : 'Thinking')
      const header = h.div.class('relative w-fit').children(
        parts
          .trigger(h.button)
          .attr('type', 'button')
          .class(
            cn(
              'group relative z-10 flex items-center gap-2.5 cursor-pointer outline-none select-none hover:bg-hover',
              shape.item,
              size.px,
              compact ? 'py-1.5' : 'py-2',
              'focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] focus-visible:ring-offset-0',
              details && 'py-1 px-3 gap-1.5',
              props.triggerClassName,
            ),
          )
          .children(
            h.span.class(cn('inline-grid text-left', size.text)).children(
              h.span
                .attr('aria-hidden', 'true')
                .class('col-start-1 row-start-1 invisible')
                .style({ fontVariationSettings: fontWeights.semibold })
                .children(label),
              h.span
                .class(
                  cn(
                    'col-start-1 row-start-1 transition-[color,font-variation-settings] duration-80 group-hover:text-foreground',
                    props.open ? 'text-foreground' : 'text-muted-foreground',
                    props.running && 'shimmer-text motion-reduce:animate-none',
                  ),
                )
                .style({
                  fontVariationSettings: props.open ? fontWeights.semibold : fontWeights.normal,
                })
                .children(label),
            ),
            props.meta != null &&
              h.span
                .class(cn('shrink-0 tabular-nums text-muted-foreground', size.text))
                .children(props.meta),
            h.svg
              .attrs({
                width: String(size.icon),
                height: String(size.icon),
                viewBox: '0 0 24 24',
                fill: 'none',
                'aria-hidden': 'true',
                stroke: 'currentColor',
                'stroke-width': props.open ? '2' : '1.5',
                'stroke-linecap': 'round',
                'stroke-linejoin': 'round',
              })
              .class(
                cn(
                  'shrink-0 transition-[rotate,color,stroke-width] duration-150 motion-reduce:transition-none',
                  props.open && 'rotate-90',
                ),
              )
              .children(h.path.attr('d', 'M9 18l6-6-6-6')),
          ),
      )
      const panel = parts
        .panel(h.div)
        ?.class(
          'overflow-clip h-(--collapsible-panel-height) transition-[height,opacity] duration-200 data-starting-style:h-0 data-starting-style:opacity-0 data-ending-style:h-0 data-ending-style:opacity-0 motion-reduce:transition-none [&[hidden]]:hidden',
        )
        .children(
          h.div.class(cn('px-3 pb-3 pt-1 text-muted-foreground', size.type.body)).children(
            h.div
              .class(cn('flex flex-col', details && 'gap-0.5 pt-0.5', props.contentClassName))
              .children(
                props.details?.map((text) => ThinkingStepDetailText(h, { ...props, text })),
                props.children,
              ),
          ),
        )
      return parts
        .root(h.div)
        .class(cn(details ? 'mt-1 -ml-3' : 'w-80 max-w-full', props.className))
        .children(props.compose?.(header, panel) ?? [header, panel])
    },
  })
}

export const ThinkingStepDetails = ThinkingSteps

export function ThinkingStepDetailText<Msg>(
  h: Html.H<Msg>,
  props: Presentation & { readonly text: string },
) {
  return h.span
    .class(cn(resolvePresentation(props).size.type.caption, 'text-muted-foreground'))
    .children(props.text)
}

export function ThinkingStepSources<Msg, R = never>(
  h: Html.H<Msg>,
  props: { readonly children: View.Children<Msg, R>; readonly className?: string },
) {
  return h.div.class(cn('flex flex-wrap gap-1.5 mt-1', props.className)).children(props.children)
}

export function ThinkingStepSource<Msg, R = never>(h: Html.H<Msg>, props: BadgeProps<Msg, R>) {
  return h.span.children(
    Badge(h, { ...props, variant: 'solid', color: props.color ?? 'gray', size: 'compact' }),
  )
}

export function ThinkingStepImage<Msg>(
  h: Html.H<Msg>,
  props: Presentation & {
    readonly src: string
    readonly alt: string
    readonly caption?: string
    readonly className?: string
  },
) {
  const { shape, size } = resolvePresentation(props)
  return h.div
    .class(cn('mt-1.5', props.className))
    .children(
      h.img
        .attrs({ src: props.src, alt: props.alt })
        .class(
          cn(
            'w-full max-w-[200px] object-cover outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10',
            shape.container,
          ),
        ),
      props.caption &&
        h.span
          .class(cn(size.type.caption, 'text-muted-foreground mt-1 block'))
          .children(props.caption),
    )
}

const stepIcons = {
  search: 'M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  globe:
    'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0ZM2 12h20m-10-10a15.3 15.3 0 0 1 0 20 15.3 15.3 0 0 1 0-20Z',
  check: 'm5 12 4 4L19 6',
  image: 'M3 3h18v18H3zM21 16l-5-5-8 10m1-12h.01',
  brain:
    'M12 5a3 3 0 1 0-6 0 4 4 0 0 0-2 7 4 4 0 0 0 2 7 3 3 0 0 0 6 0m0-14a3 3 0 1 1 6 0 4 4 0 0 1 2 7 4 4 0 0 1-2 7 3 3 0 0 1-6 0m0-14v14',
  'circle-alert': 'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0ZM12 8v4m0 4h.01',
  circle: 'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0Z',
  loader:
    'M12 2v4m0 12v4M4.9 4.9l2.8 2.8m8.6 8.6 2.8 2.8M2 12h4m12 0h4M4.9 19.1l2.8-2.8m8.6-8.6 2.8-2.8',
}

export interface ThinkingStepProps<Msg, R = never> extends Presentation {
  readonly key?: string
  readonly label: string
  readonly icon?: keyof typeof stepIcons
  readonly description?: string
  readonly meta?: View.Input<Msg, R>
  readonly href?: string
  readonly status?: 'complete' | 'active' | 'pending' | 'upcoming' | 'error'
  readonly isLast?: boolean
  readonly animate?: boolean
  readonly children?: View.Children<Msg, R>
}

export function ThinkingStep<Msg, R = never>(h: Html.H<Msg>, props: ThinkingStepProps<Msg, R>) {
  if (props.status === 'pending') return null
  const { shape, size } = resolvePresentation(props)
  const active = props.status === 'active'
  const upcoming = props.status === 'upcoming'
  const failed = props.status === 'error'
  const labelClass = cn(
    'min-w-0',
    size.type.body,
    failed ? 'text-destructive' : upcoming ? 'text-muted-foreground' : 'text-foreground',
    active && 'shimmer-text motion-reduce:animate-none',
  )
  const labelStyle = {
    fontVariationSettings: upcoming ? fontWeights.normal : fontWeights.semibold,
  }
  const text = active ? props.label + '…' : props.label
  const href = props.href?.trim()
  const safeHref = href !== undefined && /^(https?:\/\/|\/(?![/\\]))/i.test(href) ? href : undefined
  const root = h.div.class('relative z-10').attrs({
    'data-thinking-step': props.status ?? 'complete',
    'data-thinking-enter': props.animate ? '' : undefined,
  })
  return (props.key === undefined ? root : root.key(props.key)).children(
    h.div.attr('data-thinking-step-body', '').children(
      h.div.class(cn('flex gap-2.5 px-2 py-1.5', shape.item)).children(
        h.span
          .attr('aria-hidden', 'true')
          .class('flex w-3.5 shrink-0 flex-col items-center')
          .children(
            h.span.class('pt-0.5').children(
              props.icon === undefined
                ? h.span
                    .class('flex size-3.5 items-center justify-center')
                    .children(h.span.class('size-1.5 rounded-full bg-muted-foreground/60'))
                : h.svg
                    .class(
                      failed
                        ? 'text-destructive'
                        : upcoming
                          ? 'text-muted-foreground opacity-60'
                          : 'text-muted-foreground',
                    )
                    .attrs({
                      width: size.variant === 'compact' ? '12' : '14',
                      height: size.variant === 'compact' ? '12' : '14',
                      viewBox: '0 0 24 24',
                      fill: 'none',
                      stroke: 'currentColor',
                      'stroke-width': '1.5',
                      'stroke-linecap': 'round',
                      'stroke-linejoin': 'round',
                    })
                    .children(h.path.attr('d', stepIcons[props.icon])),
            ),
            !props.isLast && h.span.class('mt-1 w-px flex-1 bg-border/60'),
          ),
        h.div
          .class('flex min-w-0 flex-1 flex-col gap-1')
          .children(
            h.span
              .class('flex items-baseline gap-2')
              .children(
                safeHref === undefined
                  ? h.span.class(labelClass).style(labelStyle).children(text)
                  : h.a
                      .attrs({ href: safeHref, target: '_blank', rel: 'noreferrer' })
                      .class(
                        cn(
                          labelClass,
                          'rounded-sm underline-offset-2 outline-none hover:underline focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
                        ),
                      )
                      .style(labelStyle)
                      .children(text, h.span.class('sr-only').children(' (opens in a new tab)')),
                props.meta != null &&
                  h.span
                    .class(cn(size.type.body, 'shrink-0 tabular-nums text-muted-foreground'))
                    .children(props.meta),
              ),
            props.description &&
              h.span.class(cn(size.type.body, 'text-muted-foreground')).children(props.description),
            props.children,
          ),
      ),
    ),
  )
}
