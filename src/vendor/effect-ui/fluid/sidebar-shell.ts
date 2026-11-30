/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import type { View } from '@effect/ui'
import { generateLinearEasing, spring } from 'motion-dom-effect-ui-fluid'
import { SidebarOwner, SidebarShellProps } from './sidebar-owner.js'
import { cn } from './lib/utils.js'
import { Button } from './button.js'
import { sidebarDefaultBreakpoint, sidebarMobileQuery } from './sidebar-state.js'
export { SidebarOwner, SidebarShellProps } from './sidebar-owner.js'
export type SidebarShellParts = Parameters<Parameters<typeof SidebarOwner>[1]['view']>[0]
const sheetSpring = spring({ keyframes: [0, 1], duration: 160, bounce: 0 })
const sheetEnter = `160ms ${generateLinearEasing((progress) => sheetSpring.next(160 * progress).value, 160)}`

export interface SidebarShellContentInfo {
  readonly occurrence: 'desktop' | 'mobile'
  readonly open: boolean
  readonly peeking: boolean
  readonly ownerId: string
}
export type SidebarShellOptions<Msg, R = never> = View.Child.Options<
  typeof SidebarShellProps.Type,
  never,
  NoInfer<Msg>
> & {
  readonly content: (info: SidebarShellContentInfo) => View.Children<Msg, R>
  readonly mobileContent?: (info: SidebarShellContentInfo) => View.Children<Msg, R>
  readonly inset: (parts: SidebarShellParts) => View.Children<Msg, R>
  readonly showCloseButton?: boolean
  readonly title?: string
  readonly className?: string
  readonly panelClassName?: string
  readonly insetClassName?: string
}
/** Owned inset/peek/rail shell and modal sheet; use `parts.trigger(h.button)` in inset/topbar content. */
export function SidebarShell<Msg, R = never>(h: Html.H<Msg>, p: SidebarShellOptions<Msg, R>) {
  const right = p.props.side === 'right',
    variant = p.props.variant ?? 'sidebar'
  const reduced = p.props.reducedMotion ?? 'user'
  const breakpoint = p.props.mobileBreakpoint ?? sidebarDefaultBreakpoint
  const customBreakpoint = breakpoint !== sidebarDefaultBreakpoint
  const breakpointScope = `[data-sidebar-breakpoint="${breakpoint}"]`
  const joinedMargin = customBreakpoint
    ? right
      ? 'mr-(--sidebar-joined-margin)'
      : 'ml-(--sidebar-joined-margin)'
    : right
      ? 'min-[768px]:mr-0'
      : 'min-[768px]:ml-0'
  const motionPolicy =
    reduced === 'always'
      ? 'transition-none!'
      : reduced === 'user' && 'motion-reduce:transition-none!'
  return SidebarOwner(h, {
    key: p.key,
    props: p.props,
    view: (parts) => {
      const info = { open: parts.open, peeking: parts.peeking, ownerId: parts.ownerId }
      return parts
        .root(h.div)
        .attr('data-sidebar-breakpoint', customBreakpoint ? String(breakpoint) : undefined)
        .class(
          cn(
            'relative flex h-full min-h-0 w-full overflow-hidden',
            right && 'flex-row-reverse',
            p.className,
          ),
        )
        .children(
          customBreakpoint &&
            h
              .el('style')
              .attr('media', sidebarMobileQuery(breakpoint))
              .children(
                `${breakpointScope} > [data-slot="sidebar"] { display: none }
               ${breakpointScope} > [data-slot="sidebar-inset"] { --sidebar-joined-margin: calc(var(--spacing, 0.25rem) * 2) }`,
              ),
          !parts.mobile &&
            parts
              .desktop(h.div)
              .class(
                cn(
                  'peer relative h-full shrink-0',
                  !customBreakpoint && 'max-[768px]:hidden',
                  !parts.open && parts.peeking && 'z-[var(--z-sticky,30)]',
                ),
              )
              .children(
                !parts.open &&
                  parts.peekEnabled &&
                  parts
                    .peek(h.button)
                    .class(
                      cn(
                        'absolute inset-y-0 z-40 w-3 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
                        right ? 'right-0' : 'left-0',
                      ),
                    ),
                parts
                  .panel(h.aside)
                  .class(
                    cn(
                      'absolute inset-y-0 flex min-h-0 flex-col text-foreground',
                      right ? 'right-0' : 'left-0',
                      variant === 'inset' && 'py-2',
                      variant === 'floating' && 'p-2',
                      parts.peeking &&
                        'z-50 my-2 overflow-hidden rounded-xl bg-surface-2 shadow-surface-2',
                      p.panelClassName,
                    ),
                  )
                  .children(
                    h.div
                      .class(
                        cn(
                          'flex h-full min-h-0 flex-col',
                          variant === 'floating' && 'rounded-xl bg-surface-2 shadow-surface-2',
                          variant === 'sidebar' &&
                            (right ? 'border-l border-border' : 'border-r border-border'),
                        ),
                      )
                      .children(p.content({ ...info, occurrence: 'desktop' })),
                    parts
                      .rail(h.button)
                      .class(
                        cn(
                          'absolute inset-y-0 z-20 w-2 cursor-col-resize touch-none outline-none after:absolute after:inset-y-2 after:w-px after:bg-transparent hover:after:bg-foreground/25',
                          right ? 'left-0 after:left-0' : 'right-0 after:right-0',
                        ),
                      ),
                  ),
              ),
          h.section
            .attr('data-slot', 'sidebar-inset')
            .class(
              cn(
                'relative flex min-h-0 w-full min-w-0 flex-1 flex-col bg-background',
                variant === 'inset' && 'm-2 rounded-xl bg-surface-2 shadow-surface-2',
                variant === 'inset' && customBreakpoint && '[--sidebar-joined-margin:0px]',
                variant === 'inset' && parts.open && joinedMargin,
                p.insetClassName,
              ),
            )
            .children(p.inset(parts)),
          parts.dialog.portal(h.dialog)?.children(
            parts.dialog
              .backdrop(h.div)
              ?.class(
                cn(
                  'fixed inset-0 z-[var(--z-overlay,40)] bg-black/40 dark:bg-black/80',
                  'transition-opacity duration-160 ease-in-out data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-120',
                  motionPolicy,
                ),
              ),
            parts.dialog
              .popup(h.div)
              .attrs({ 'data-sidebar-mobile-panel': '', 'data-sidebar': 'sidebar' })
              .style({
                '--sidebar-offscreen': right ? '100%' : '-100%',
                '--sidebar-slide':
                  parts.dialog.transitionStatus === 'ending' ? '120ms ease-in-out' : sheetEnter,
              })
              .class(
                cn(
                  'fixed inset-y-0 z-[var(--z-modal,50)] flex w-72 max-w-[calc(100vw-32px)] min-h-0 flex-col overflow-hidden bg-surface-3 shadow-surface-3 text-foreground outline-none',
                  right ? 'right-0' : 'left-0',
                  '[transition:transform_var(--sidebar-slide)]',
                  'data-starting-style:[transform:translate3d(var(--sidebar-offscreen),0,0)] data-ending-style:[transform:translate3d(var(--sidebar-offscreen),0,0)]',
                  motionPolicy,
                ),
              )
              .children(
                parts.dialog
                  .title(h.h2)
                  .class('sr-only')
                  .children(p.title ?? 'Sidebar navigation'),
                p.showCloseButton === true &&
                  parts.dialog
                    .close(h.button)
                    .attrs({ 'aria-label': 'Close sidebar' })
                    .class(
                      'absolute right-2 top-2 z-10 flex size-8 items-center justify-center rounded-md hover:bg-hover focus-visible:ring-2',
                    )
                    .children('×'),
                (p.mobileContent ?? p.content)({
                  ...info,
                  open: parts.mobileOpen,
                  occurrence: 'mobile',
                }),
              ),
          ),
        )
    },
  })
}
export function SidebarInsetTopbar<Msg, R = never>(
  h: Html.H<Msg>,
  p: {
    readonly trigger: View.Content<Msg, R>
    readonly children: View.Children<Msg, R>
    readonly className?: string
  },
) {
  return h.header
    .class(cn('flex h-12 shrink-0 items-center gap-2 px-1.5', p.className))
    .children(p.trigger, p.children)
}

/** Original ghost/icon trigger presentation applied to the shell's native action part. */
export function SidebarTrigger<Msg>(
  h: Html.H<Msg>,
  p: {
    readonly parts: SidebarShellParts
    readonly compact?: boolean
    readonly className?: string
    readonly label?: string
  },
) {
  const icon = h.svg
    .attrs({
      width: p.compact ? '16' : '20',
      height: p.compact ? '16' : '20',
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'aria-hidden': 'true',
    })
    .children(
      h.rect.attrs({ x: '3', y: '3', width: '18', height: '18', rx: '2' }),
      h.path.attr('d', p.parts.side === 'right' ? 'M15 3v18' : 'M9 3v18'),
    )
  const trigger: ReturnType<Html.H<Msg>['button']['attr']> = p.parts.trigger(
    Button(h, {
      variant: 'ghost',
      buttonSize: p.compact ? 'icon-compact' : 'icon',
      ariaLabel: 'Toggle sidebar',
      className: cn(
        'transition-opacity delay-200 duration-160 motion-reduce:transition-none',
        p.parts.peeking ? 'opacity-0' : 'opacity-100',
        p.className,
      ),
      children: [p.label ?? icon],
    }),
  )
  return trigger
}
