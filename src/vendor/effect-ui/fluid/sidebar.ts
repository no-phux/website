/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Collapsible, Menu } from '@effect/ui-kit'
import type { CollapsibleProps, CollapsibleEvents } from '@effect/ui-kit/Collapsible'
import type { Html } from '@effect/ui/html'
import type { View } from '@effect/ui'
import { cn } from './lib/utils.js'
import type { DropdownOptions } from './dropdown.js'
import { PreserveMenuTriggerFocus } from './menu-trigger-focus.js'
export { PreserveMenuTriggerFocus } from './menu-trigger-focus.js'
import { rowClass, panelClass, positionerClass, backdropClass, checkIcon } from './native-menu.js'
import { popupShape } from './lib/shape.js'
import { sizeMap } from './lib/size.js'

export * from './sidebar-parts.js'
export { AnimateRailTransform } from './sidebar-rail-motion.js'

export type SidebarOptions<Msg, R = never> = View.Child.Options<
  CollapsibleProps,
  CollapsibleEvents,
  NoInfer<Msg>
> & {
  readonly header?: View.Content<Msg, R>
  readonly children: View.Children<Msg, R>
  readonly footer?: View.Content<Msg, R>
  readonly trigger?: View.Content<Msg, R>
  readonly ariaLabel?: string
  readonly width?: number
  readonly collapsible?: 'offcanvas' | 'none'
  readonly side?: 'left' | 'right'
  readonly variant?: 'sidebar' | 'inset' | 'floating'
  readonly className?: string
  readonly contentClassName?: string
}

/** Controlled desktop layout. The surrounding app supplies a bounded height. */
export function Sidebar<Msg, R = never>(h: Html.H<Msg>, p: SidebarOptions<Msg, R>) {
  const variant = p.variant ?? 'sidebar'
  const canCollapse = p.collapsible !== 'none'
  const open = !canCollapse || p.props.open
  return Collapsible(h, {
    key: p.key,
    props: { ...p.props, open },
    onEmit: p.onEmit,
    view: (parts) =>
      parts
        .root(h.aside)
        .attrs({
          'aria-label': p.ariaLabel ?? 'Sidebar',
          'data-slot': 'sidebar',
          'data-state': open ? 'expanded' : 'collapsed',
          'data-side': p.side ?? 'left',
          'data-variant': variant,
        })
        .class(
          cn(
            'peer relative flex h-full min-h-0 shrink-0 flex-col overflow-hidden text-foreground',
            variant === 'floating' && 'rounded-xl bg-surface-2 shadow-surface-2',
            variant === 'sidebar' &&
              ((p.side ?? 'left') === 'left' ? 'border-r border-border' : 'border-l border-border'),
            p.className,
          ),
        )
        .style({ width: `${open ? Math.max(160, p.width ?? 256) : 40}px` })
        .children(
          canCollapse &&
            h.div.class('flex shrink-0 items-center p-1').children(
              parts
                .trigger(h.button)
                .attrs({
                  type: 'button',
                  'aria-label': p.props.open ? 'Collapse sidebar' : 'Expand sidebar',
                })
                .class(
                  'flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-hover hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
                )
                .children(p.trigger ?? '☰'),
            ),
          parts
            .panel(h.div)
            ?.class(
              'flex min-h-0 w-full flex-1 flex-col overflow-hidden [&[hidden]:not([hidden=until-found])]:hidden',
            )
            .children(
              p.header && SidebarHeader(h, { children: [p.header] }),
              SidebarContent(h, { children: p.children, className: p.contentClassName }),
              p.footer && SidebarFooter(h, { children: [p.footer] }),
            ),
        ),
  })
}

export interface SidebarPartProps<Msg, R = never> {
  readonly children: View.Children<Msg, R>
  readonly className?: string | undefined
}
export function SidebarHeader<Msg, R = never>(h: Html.H<Msg>, p: SidebarPartProps<Msg, R>) {
  return h.div
    .attr('data-sidebar', 'header')
    .class(cn('flex shrink-0 flex-col gap-2 p-2', p.className))
    .children(p.children)
}
export function SidebarContent<Msg, R = never>(h: Html.H<Msg>, p: SidebarPartProps<Msg, R>) {
  return h.div
    .attr('data-sidebar', 'content')
    .class(
      cn(
        'scroll-fade flex min-h-0 w-full flex-1 flex-col overflow-y-auto overscroll-contain',
        p.className,
      ),
    )
    .children(p.children)
}
export function SidebarFooter<Msg, R = never>(h: Html.H<Msg>, p: SidebarPartProps<Msg, R>) {
  return h.div
    .attr('data-sidebar', 'footer')
    .class(cn('mt-auto flex shrink-0 flex-col gap-2 p-2', p.className))
    .children(p.children)
}
export type SidebarAccountFooterOptions<Msg, R = never> = Omit<
  DropdownOptions<Msg, R>,
  'renderTrigger'
> & {
  readonly mark?: View.Content<Msg, R>
}
/** Native Menu ownership with the checked user row and sidebar popup geometry. */
export function SidebarAccountFooter<Msg, R = never>(
  h: Html.H<Msg>,
  p: SidebarAccountFooterOptions<Msg, R>,
) {
  const size = sizeMap[p.size ?? 'default']
  const icon = (kind: 'user' | 'chevron') =>
    h.svg
      .attrs({
        width: kind === 'user' ? '18' : String(size.icon),
        height: kind === 'user' ? '18' : String(size.icon),
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '1.5',
        'aria-hidden': 'true',
      })
      .children(
        kind === 'user'
          ? [
              h.circle.attrs({ cx: '12', cy: '8', r: '4' }),
              h.path.attr('d', 'M5 21v-2a7 7 0 0 1 14 0v2'),
            ]
          : [h.path.attr('d', 'm8 9 4-4 4 4m-8 6 4 4 4-4')],
      )
  return Menu(h, {
    ...p,
    props: { modal: false, side: 'top', align: 'start', sideOffset: 6, ...p.props },
    view: (parts) =>
      h.ul
        .onMount(PreserveMenuTriggerFocus({}))
        .attr('aria-label', 'User')
        .class(cn('@container relative flex w-full min-w-0 flex-col select-none', p.className))
        .children(
          h.li.class('group/menu-item relative').children(
            parts
              .trigger({
                element: h.button
                  .attrs({
                    type: 'button',
                    'aria-label': p.ariaLabel,
                    'data-sidebar': 'menu-button',
                  })
                  .class(
                    cn(
                      'relative z-10 flex w-full cursor-pointer select-none items-center gap-2 px-2 text-left outline-none hover:bg-hover data-popup-open:bg-active focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
                      p.size === 'compact' ? 'h-7' : 'h-8',
                      popupShape(p.shape ?? 'rounded').item,
                    ),
                  ),
              })
              .children(
                h.span
                  .class('-ml-0.5 -mr-0.5 flex size-5 shrink-0 items-center justify-center')
                  .children(p.mark ?? icon('user')),
                h.span
                  .class(
                    'min-w-0 truncate text-[length:var(--fs-body,13px)] leading-[var(--lh-body,20px)] text-foreground',
                  )
                  .children(p.trigger),
                h.span
                  .class(
                    'ml-auto -mr-0.5 flex size-6 shrink-0 items-center justify-center text-muted-foreground',
                  )
                  .children(icon('chevron')),
              ),
            p.props.modal === true && parts.backdrop(h.div)?.class(backdropClass),
            parts
              .positioner(h.div)
              .class(positionerClass)
              .children(
                parts
                  .popup(h.div)
                  .attrs({
                    'aria-label': p.ariaLabel,
                    'data-fluid-dropdown-panel': '',
                    'data-reduced-motion': p.reducedMotion ?? 'user',
                  })
                  .class(
                    cn(
                      panelClass(p),
                      'min-w-[240px] -ml-1 w-[calc(var(--anchor-width)_+_10px)] [&_[role=menuitem]]:pl-2 [&_[role=menuitem]]:pr-1.5 [&_[role=menuitem]]:gap-2 [&_[role=menuitemradio]]:pl-2 [&_[role=menuitemradio]]:pr-1.5 [&_[role=menuitemradio]]:gap-2',
                    ),
                  )
                  .children(
                    p.props.items.map((item) => {
                      const kind =
                        p.kinds?.[item.value] ??
                        (item.checked === undefined ? 'action' : 'checkbox')
                      const args = {
                        element: h.div,
                        value: item.value,
                        closeOnClick: p.closeOnClick,
                      }
                      const row =
                        kind === 'checkbox'
                          ? parts.checkboxItem(args)
                          : kind === 'radio'
                            ? parts.radioItem(args)
                            : parts.item(args)
                      const indicator =
                        kind === 'checkbox'
                          ? parts.checkboxItemIndicator({ element: h.span, value: item.value })
                          : kind === 'radio'
                            ? parts.radioItemIndicator({ element: h.span, value: item.value })
                            : undefined
                      return row
                        .attrs({ 'data-fluid-dropdown-row': '', 'data-value': item.value })
                        .class(rowClass(p))
                        .children(
                          p.leading?.(item),
                          h.span
                            .class(
                              'flex-1 min-w-0 truncate [text-box:trim-both_cap_alphabetic] py-1 -my-1',
                            )
                            .children(item.label),
                          indicator?.children(checkIcon(h, size.icon)),
                        )
                    }),
                  ),
              ),
          ),
        ),
  })
}

export {
  SidebarShell,
  SidebarOwner,
  SidebarShellProps,
  SidebarInsetTopbar,
  SidebarTrigger,
} from './sidebar-shell.js'
export type {
  SidebarShellOptions,
  SidebarShellParts,
  SidebarShellContentInfo,
} from './sidebar-shell.js'
