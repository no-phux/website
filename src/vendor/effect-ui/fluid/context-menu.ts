/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { ContextMenu as NativeContextMenu } from '@effect/ui-kit'
import type {
  ContextMenuParts,
  ContextMenuProps,
  ContextMenuEvents,
} from '@effect/ui-kit/ContextMenu'
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { cn } from './lib/utils.js'
import {
  backdropClass,
  positionerClass,
  panelClass,
  menuRow,
  type MenuRowsOptions,
  type RenderMenuRows,
} from './native-menu.js'

export { ContextMenu as ContextMenuHeadless } from '@effect/ui-kit'
export { ContextMenuProps } from '@effect/ui-kit/ContextMenu'
export type { ContextMenuParts, ContextMenuEvents } from '@effect/ui-kit/ContextMenu'
export type ContextMenuOptions<Msg, R = never> = View.Child.Options<
  ContextMenuProps,
  ContextMenuEvents,
  NoInfer<Msg>
> &
  MenuRowsOptions<Msg, R> & {
    readonly ariaLabel: string
    readonly trigger: View.Input<Msg, R>
    readonly renderTrigger?: (parts: ContextMenuParts) => View.Input<Msg, R>
    readonly renderRows?: RenderMenuRows<ContextMenuParts, Msg, R>
  }

/** Open and checked values belong to the parent; every native request is forwarded. */
export function ContextMenu<Msg, R = never>(h: Html.H<Msg>, options: ContextMenuOptions<Msg, R>) {
  return NativeContextMenu(h, {
    ...options,
    props: { ...options.props },
    view: (parts) =>
      h.div.class(options.className ?? '').children(
        options.renderTrigger === undefined
          ? parts.trigger(h.div).attr('aria-label', options.ariaLabel).children(options.trigger)
          : options.renderTrigger(parts),
        parts.backdrop(h.div)?.class(backdropClass),
        parts
          .positioner(h.div)
          .class(positionerClass)
          .children(
            parts
              .popup(h.div)
              .attrs({
                'aria-label': options.ariaLabel,
                'data-fluid-context-menu-panel': '',
                'data-fluid-dropdown-panel': '',
                'data-reduced-motion': options.reducedMotion ?? 'user',
              })
              .class(cn('w-72 gap-0.5', panelClass(options)))
              .children(
                options.renderRows?.(parts, (item) => menuRow(h, parts, options, item)) ??
                  options.props.items.map((item) => menuRow(h, parts, options, item)),
              ),
          ),
      ),
  })
}
