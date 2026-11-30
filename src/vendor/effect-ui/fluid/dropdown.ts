/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Menu } from '@effect/ui-kit'
import type { MenuProps, MenuEvents } from '@effect/ui-kit/Menu'
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { Button } from './button.js'
import { cn } from './lib/utils.js'
import { PreserveMenuTriggerFocus } from './menu-trigger-focus.js'
import {
  backdropClass,
  positionerClass,
  panelClass,
  menuRow,
  rowClass,
  rowLabel,
  type MenuRowsOptions,
  type NativeMenuParts,
  type RenderMenuRows,
} from './native-menu.js'

export { PreserveMenuTriggerFocus } from './menu-trigger-focus.js'
export { DropdownInline } from './dropdown-inline.js'
export { Menu as DropdownHeadless } from '@effect/ui-kit'
export { MenuEvents as DropdownEvents, MenuProps as DropdownProps } from '@effect/ui-kit/Menu'
export type DropdownParts = NativeMenuParts

interface DropdownSearchOptions {
  readonly label: string
  readonly placeholder?: string
  readonly emptyText?: string
}

type DropdownContentOptions<Msg, R> = View.Child.Options<MenuProps, MenuEvents, NoInfer<Msg>> &
  MenuRowsOptions<Msg, R> & {
    readonly ariaLabel: string
    readonly search?: DropdownSearchOptions
    readonly renderRows?: RenderMenuRows<DropdownParts, Msg, R>
  }

export type DropdownOptions<Msg, R = never> = DropdownContentOptions<Msg, R> & {
  readonly trigger: View.Input<Msg, R>
  readonly renderTrigger?: (parts: DropdownParts) => View.Input<Msg, R>
}

function dropdownPopup<Msg, R>(
  h: Html.H<Msg>,
  parts: DropdownParts,
  options: DropdownContentOptions<Msg, R>,
) {
  const row = (item: MenuProps['items'][number]) => menuRow(h, parts, options, item)
  const rows = options.renderRows?.(parts, row) ?? options.props.items.map(row)
  const search = options.search
  return parts
    .positioner(h.div)
    .class(positionerClass)
    .children(
      parts
        .popup(h.div)
        .attrs({
          'aria-label': search === undefined ? options.ariaLabel : undefined,
          'data-fluid-dropdown-panel': '',
          'data-reduced-motion': options.reducedMotion ?? 'user',
        })
        .class(cn('w-72', search === undefined && 'gap-0.5', panelClass(options)))
        .children(
          search === undefined
            ? rows
            : [
                parts
                  .input(h.input)
                  .attrs({
                    'aria-label': search.label,
                    placeholder: search.placeholder ?? search.label,
                    'data-slot': 'dropdown-search',
                  })
                  .class(
                    'sticky top-0 z-20 h-8 min-w-0 shrink-0 border-b border-border/60 bg-inherit px-2 text-sm text-foreground outline-none placeholder:text-muted-foreground',
                  ),
                parts
                  .list(h.div)
                  .attr('aria-label', options.ariaLabel)
                  .class('flex min-w-0 flex-col gap-0.5 outline-none')
                  .children(rows),
                parts
                  .empty(h.div)
                  ?.class('px-2 py-1.5 text-center text-xs text-muted-foreground')
                  .children(search.emptyText ?? 'No results found.'),
              ],
        ),
    )
}

/** Checked values, open and optional filter query belong to the parent. */
export function Dropdown<Msg, R = never>(h: Html.H<Msg>, options: DropdownOptions<Msg, R>) {
  return Menu(h, {
    ...options,
    props: {
      modal: false,
      sideOffset: 4,
      ...(options.search === undefined ? {} : { query: '' }),
      ...options.props,
    },
    view: (parts) =>
      h.div
        .class(options.className ?? '')
        .onMount(PreserveMenuTriggerFocus({}))
        .children(
          options.renderTrigger === undefined
            ? parts.trigger({
                element: Button(h, {
                  variant: 'secondary',
                  buttonSize: options.size ?? 'default',
                  shape: options.shape ?? 'rounded',
                  ariaLabel: options.ariaLabel,
                  children: [h.span.children(options.trigger)],
                }),
              })
            : options.renderTrigger(parts),
          options.props.modal === true && parts.backdrop(h.div)?.class(backdropClass),
          dropdownPopup(h, parts, options),
        ),
  })
}

export type DropdownSubmenuOptions<Msg, R = never> = DropdownContentOptions<Msg, R> & {
  readonly parent: Pick<DropdownParts, 'item'>
  readonly triggerValue: string
  readonly triggerLabel: string
  readonly triggerIcon?: View.Content<Msg, R> | undefined
}

/** Compose in the parent's renderRows slot. The same owner accepts each open request. */
export function DropdownSubmenu<Msg, R = never>(
  h: Html.H<Msg>,
  options: DropdownSubmenuOptions<Msg, R>,
) {
  return Menu(h, {
    ...options,
    props: {
      sideOffset: 4,
      ...(options.search === undefined ? {} : { query: '' }),
      ...options.props,
      parentItem: options.triggerValue,
    },
    view: (parts) =>
      h.div.class('contents').children(
        options.parent
          .item({
            element: parts.submenuTrigger(h.div),
            value: options.triggerValue,
            closeOnClick: false,
          })
          .attrs({ 'data-fluid-dropdown-row': '', 'data-value': options.triggerValue })
          .class(rowClass(options))
          .children(
            options.triggerIcon,
            rowLabel(h, options.triggerLabel),
            h.svg
              .attrs({
                viewBox: '0 0 16 16',
                width: '16',
                height: '16',
                'aria-hidden': 'true',
                fill: 'none',
                stroke: 'currentColor',
                'stroke-width': '1.5',
                'stroke-linecap': 'round',
                'stroke-linejoin': 'round',
              })
              .class('shrink-0 rtl:rotate-180')
              .children(h.path.attr('d', 'm6 4 4 4-4 4')),
          ),
        dropdownPopup(h, parts, options),
      ),
  })
}
