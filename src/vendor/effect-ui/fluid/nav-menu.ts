/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { NavigationLinks } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import type { View } from '@effect/ui'
import { fontWeights } from './lib/font-weight.js'
import { cn } from './lib/utils.js'
import { ObserveNavMotion } from './nav-menu-motion.js'
import { popupShape, type ShapeVariant } from './lib/shape.js'
import { sizeMap, type SizeVariant } from './lib/size.js'

export interface NavMenuItem<Msg, R = never> {
  readonly value: string
  readonly label: string
  readonly href: string
  readonly disabled?: boolean
  readonly icon?: View.Content<Msg, R>
  readonly badge?: View.Content<Msg, R>
}
export interface NavMenuProps<Msg, R = never> {
  readonly key: string
  readonly ariaLabel: string
  readonly items: ReadonlyArray<NavMenuItem<Msg, R>>
  readonly current?: string
  readonly size?: SizeVariant
  readonly shape?: ShapeVariant
  readonly reducedMotion?: 'user' | 'always' | 'never'
  readonly className?: string
}

/** Route state belongs to the caller; following links remains browser/router behavior. */
export function NavMenu<Msg, R = never>(h: Html.H<Msg>, p: NavMenuProps<Msg, R>) {
  const size = sizeMap[p.size ?? 'default']
  return NavigationLinks(h, {
    key: p.key,
    props: { orientation: 'vertical' },
    view: (parts) =>
      parts
        .root(h.nav)
        .attrs({ 'aria-label': p.ariaLabel })
        .children(
          parts
            .list(h.ul)
            .class(cn('relative isolate flex min-w-0 flex-col select-none', p.className))
            .onMount(
              ObserveNavMotion({
                current: p.current ?? null,
                layout: JSON.stringify(
                  p.items.map((item) => [item.value, item.label, item.disabled ?? false]),
                ),
                reducedMotion: p.reducedMotion ?? 'user',
              }),
            )
            .children(
              h.li
                .attrs({ 'aria-hidden': 'true', 'data-nav-selection': '' })
                .class(
                  cn(
                    'pointer-events-none absolute inset-x-0 top-0 -z-10 bg-active',
                    popupShape(p.shape ?? 'rounded').item,
                  ),
                )
                .style({ opacity: '0', height: '0px' }),
              h.li
                .attrs({ 'aria-hidden': 'true', 'data-nav-hover': '' })
                .class(
                  cn(
                    'pointer-events-none absolute inset-x-0 top-0 -z-10 bg-hover',
                    popupShape(p.shape ?? 'rounded').item,
                  ),
                )
                .style({ opacity: '0', height: '0px' }),
              p.items.map((item) =>
                parts
                  .item(h.li.key(item.value))
                  .attrs({ 'data-sidebar': 'menu-item' })
                  .class('group/menu-item relative')
                  .children(
                    parts
                      .link({
                        element: h.a.attrs({
                          href: item.disabled ? undefined : item.href,
                          'aria-disabled': item.disabled ? 'true' : undefined,
                          tabindex: item.disabled ? '-1' : undefined,
                          'data-sidebar': 'menu-button',
                          'data-value': item.value,
                        }),
                        active: p.current === item.value,
                      })
                      .class(
                        cn(
                          'relative z-10 flex w-full cursor-pointer select-none items-center gap-2 text-left outline-none pl-2 pr-2',
                          p.size === 'compact' ? 'h-7' : 'h-8',
                          size.text,
                          popupShape(p.shape ?? 'rounded').item,
                          'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
                          p.current === item.value ? 'text-foreground' : 'text-muted-foreground',
                          item.disabled && 'pointer-events-none opacity-50',
                        ),
                      )
                      .style({
                        fontVariationSettings:
                          p.current === item.value ? fontWeights.semibold : fontWeights.normal,
                      })
                      .children(
                        item.icon &&
                          h.span
                            .attr('aria-hidden', 'true')
                            .class('flex shrink-0 items-center justify-center')
                            .children(item.icon),
                        h.span
                          .class('inline-grid min-w-0 flex-1 text-left')
                          .children(
                            h.span
                              .attr('aria-hidden', 'true')
                              .class(
                                'col-start-1 row-start-1 invisible truncate pt-[0.25em] -mt-[0.25em] pb-[0.25em] -mb-[0.25em] [text-box:trim-both_cap_alphabetic]',
                              )
                              .style({ fontVariationSettings: fontWeights.semibold })
                              .children(item.label),
                            h.span
                              .class(
                                'col-start-1 row-start-1 truncate pt-[0.25em] -mt-[0.25em] pb-[0.25em] -mb-[0.25em] transition-[color,font-variation-settings] duration-80 motion-reduce:transition-none [text-box:trim-both_cap_alphabetic]',
                              )
                              .children(item.label),
                          ),
                        item.badge &&
                          h.span.class('ml-auto shrink-0 tabular-nums').children(item.badge),
                      ),
                  ),
              ),
            ),
        ),
  })
}
