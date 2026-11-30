/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import { Mount, UiSchema } from '@effect/ui'
import type { View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { AnimateBanner } from './banner-motion.js'
import { resolvePresentation, type Presentation } from './card-presentation.js'
import { cn } from './lib/utils.js'
export * from './banner-parts.js'
export { bannerMotion } from './banner-motion.js'
export const BannerProps = Schema.Struct({
  open: Schema.Boolean,
  status: Schema.optionalKey(Schema.Literals(['default', 'info', 'success', 'warning', 'error'])),
  contrast: Schema.optionalKey(Schema.Literals(['low', 'high'])),
  variant: Schema.optionalKey(Schema.Literals(['inline', 'fixed'])),
  reducedMotion: Schema.optionalKey(Schema.Literals(['user', 'always', 'never'])),
})
export type BannerStatus = NonNullable<typeof BannerProps.Type.status>
export type BannerContrast = NonNullable<typeof BannerProps.Type.contrast>
export type BannerVariant = NonNullable<typeof BannerProps.Type.variant>
export const BannerEvents = UiSchema.TaggedEnum({ DismissRequested: {}, Exited: {} })
const Message = UiSchema.TaggedEnum({ Dismiss: {}, Opened: {}, Exited: {} })
const NativeBanner = Html.component({
  name: 'FluidBanner',
  props: BannerProps,
  model: Schema.Struct({ mounted: Schema.Boolean }),
  message: Message,
  events: BannerEvents,
  restore: false,
}).make({
  init: ($) => ({ mounted: $.props.open }),
  update: {
    Dismiss: ($) => $.emit(BannerEvents.DismissRequested()),
    Opened: ($) => ($.props.open ? $.evolve({ mounted: true }) : $.model),
    Exited: ($) =>
      $.props.open ? $.model : $.evolve({ mounted: false }).emit(BannerEvents.Exited()),
  },
  parts: (p, model) => ({
    root:
      p.props.open || model.mounted
        ? p.part('div', (b) =>
            b.onMount(
              AnimateBanner({
                present: p.props.open,
                initial: !model.mounted,
                fixed: p.props.variant === 'fixed',
                reducedMotion: p.props.reducedMotion ?? 'user',
              }).pipe(
                Mount.map((event) => (event === 'Opened' ? Message.Opened() : Message.Exited())),
              ),
            ),
          )
        : undefined,
    dismiss: p.part('button', (b) => b.attr('type', 'button').on('click', Message.Dismiss())),
  }),
})
export type BannerOptions<Msg, R = never> = View.Child.Options<
  typeof BannerProps.Type,
  typeof BannerEvents.Type,
  NoInfer<Msg>
> &
  Presentation & {
    readonly children: View.Children<Msg, R>
    /** Set when composing BannerDescription; avoids inspecting private VNodes. */
    readonly described?: boolean
    readonly icon?: View.Content<Msg, R>
    readonly dismissible?: boolean
    readonly dismissLabel?: string
    readonly role?: string
    readonly labelledBy?: string
    readonly describedBy?: string
    readonly className?: string
  }
const tone = {
  default: 'var(--foreground)',
  info: 'var(--info)',
  success: 'var(--success)',
  warning: 'var(--warning)',
  error: 'var(--destructive)',
}
export function Banner<Msg, R = never>(h: Html.H<Msg>, options: BannerOptions<Msg, R>) {
  const { shape, size } = resolvePresentation(options)
  const compact = size.variant === 'compact'
  const status = options.props.status ?? 'default'
  const contrast = options.props.contrast ?? 'low'
  const fixed = options.props.variant === 'fixed'
  const glyphSize = compact ? '16' : '20'
  const glyph =
    options.icon ??
    h.svg
      .attrs({
        width: glyphSize,
        height: glyphSize,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': 'true',
      })
      .class('shrink-0')
      .children(
        status === 'default'
          ? h.g
              .attrs({
                stroke: 'currentColor',
                'stroke-width': '1.5',
                'stroke-linecap': 'round',
                'stroke-linejoin': 'round',
              })
              .children(
                h.path.attr(
                  'd',
                  'M12 16v-4m0-4h.01M22 12c0 5.523-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2s10 4.477 10 10Z',
                ),
              )
          : h.g.children(
              status === 'warning'
                ? h.path.attrs({
                    d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z',
                    fill: 'currentColor',
                    stroke: 'currentColor',
                    'stroke-width': '1.5',
                    'stroke-linejoin': 'round',
                  })
                : h.circle.attrs({ cx: '12', cy: '12', r: '10.5', fill: 'currentColor' }),
              h.path
                .attrs({
                  d:
                    status === 'success'
                      ? 'm8.5 12.25 2.5 2.5 4.5-5'
                      : status === 'warning'
                        ? 'M12 9.5v3.5M12 17h.01'
                        : status === 'error'
                          ? 'M12 7.5v5M12 16.5h.01'
                          : 'M12 16.5v-5M12 7.5h.01',
                  'stroke-width': '2.25',
                  'stroke-linecap': 'round',
                  'stroke-linejoin': 'round',
                })
                .class('stroke-background'),
            ),
      )
  return NativeBanner(h, {
    ...options,
    view: (parts) =>
      parts
        .root?.(h.div)
        .class(cn('grid w-full', fixed && 'sticky top-0 z-[var(--z-sticky,30)]'))
        .style({
          marginBottom: '0px',
          gridTemplateRows: '1fr',
          overflow: fixed ? 'hidden' : 'visible',
        })
        .children(
          h.div.class('min-h-0').children(
            h.div
              .class('origin-top')
              .style({ opacity: '1', transform: 'none', pointerEvents: 'auto' })
              .children(
                h.div
                  .attrs({
                    'data-slot': 'banner',
                    'data-status': status,
                    'data-contrast': contrast,
                    'data-variant': fixed ? 'fixed' : 'inline',
                    'data-described': options.described ? '' : undefined,
                    'aria-labelledby': options.labelledBy,
                    'aria-describedby': options.describedBy,
                    role:
                      options.role ??
                      (status === 'warning' || status === 'error' ? 'alert' : 'status'),
                  })
                  .class(
                    cn(
                      'group/banner @container/banner relative grid w-full grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center text-foreground data-described:items-start',
                      compact ? 'p-3' : 'p-4',
                      !fixed && shape.container,
                      options.className,
                    ),
                  )
                  .style({
                    '--banner-tone': tone[status],
                    '--banner-fill':
                      contrast === 'low'
                        ? 'var(--hover)'
                        : `color-mix(in oklab, var(--banner-tone) ${status === 'default' ? 8 : 12}%, transparent)`,
                    backgroundColor: fixed ? 'var(--background)' : 'transparent',
                    backgroundImage: 'linear-gradient(var(--banner-fill), var(--banner-fill))',
                  })
                  .children(
                    h.span
                      .attr('aria-hidden', 'true')
                      .class(
                        cn(
                          'col-start-1 row-start-1 flex items-center justify-center text-[color:var(--banner-tone)]',
                          compact ? 'mr-2.5 h-[18px]' : 'mr-3 h-5',
                        ),
                      )
                      .children(glyph),
                    options.children,
                    options.dismissible &&
                      parts
                        .dismiss(h.button)
                        .attr('aria-label', options.dismissLabel ?? 'Dismiss')
                        .class(
                          cn(
                            'col-start-4 row-start-1 flex size-7 cursor-pointer items-center justify-center text-muted-foreground outline-none transition-colors duration-80 motion-reduce:transition-none hover:bg-hover hover:text-foreground focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
                            compact ? '-my-[5px] -mr-1.5 ml-1.5' : '-my-1 -mr-1.5 ml-2',
                            shape.button,
                          ),
                        )
                        .children(
                          h.svg
                            .attrs({
                              width: compact ? '13' : '15',
                              height: compact ? '13' : '15',
                              viewBox: '0 0 24 24',
                              stroke: 'currentColor',
                              fill: 'none',
                              'stroke-width': '1.5',
                              'stroke-linecap': 'round',
                              'aria-hidden': 'true',
                            })
                            .children(h.path.attr('d', 'M18 6 6 18M6 6l12 12')),
                        ),
                  ),
              ),
          ),
        ) ?? h.span.attr('hidden', ''),
  })
}
