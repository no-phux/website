/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import type { View } from '@effect/ui'
import type { Menu, MenuProps } from '@effect/ui-kit/Menu'
import type { Html } from '@effect/ui/html'
import { sizeMap, type SizeVariant } from './lib/size.js'
import { popupShape, type ShapeVariant } from './lib/shape.js'
import { cn } from './lib/utils.js'

export interface MenuPresentation {
  readonly size?: SizeVariant
  readonly shape?: ShapeVariant
  readonly surface?: number
  readonly reducedMotion?: 'user' | 'always' | 'never'
  readonly className?: string
  readonly contentClassName?: string
}

export const positionerClass =
  'm-0 border-0 p-0 overflow-visible bg-transparent text-foreground outline-none'
export const backdropClass = 'fixed inset-0 m-0 border-0 p-0 bg-transparent'

export function panelClass(p: MenuPresentation) {
  const surface = Math.max(1, Math.min(8, Math.round((p.surface ?? 1) + 2)))
  const surfaces = [
    '',
    'bg-surface-1 shadow-surface-1',
    'bg-surface-2 shadow-surface-2',
    'bg-surface-3 shadow-surface-3',
    'bg-surface-4 shadow-surface-4',
    'bg-surface-5 shadow-surface-5',
    'bg-surface-6 shadow-surface-6',
    'bg-surface-7 shadow-surface-7',
    'bg-surface-8 shadow-surface-8',
  ]
  return cn(
    'fluid-native-menu flex flex-col min-w-[var(--anchor-width)] max-w-[var(--available-width)] max-h-[min(480px,var(--available-height))] overflow-y-auto p-1 select-none outline-none',
    popupShape(p.shape ?? 'rounded').container,
    surfaces[surface],
    p.contentClassName,
  )
}

export function rowClass(p: MenuPresentation) {
  const size = sizeMap[p.size ?? 'default']
  return cn(
    'relative z-10 flex shrink-0 items-center cursor-pointer outline-none select-none text-muted-foreground hover:bg-hover hover:text-foreground data-highlighted:bg-hover data-highlighted:text-foreground data-selected:text-foreground data-selected:bg-active data-checked:text-foreground data-checked:bg-active data-disabled:opacity-50 data-disabled:pointer-events-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] transition-[color,background-color] duration-80 motion-reduce:transition-none',
    size.control,
    size.gap,
    size.itemPx,
    size.text,
    popupShape(p.shape ?? 'rounded').item,
  )
}

export function checkIcon<Msg>(h: Html.H<Msg>, size: number) {
  return h.svg
    .attrs({
      width: String(size),
      height: String(size),
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2',
      'aria-hidden': 'true',
    })
    .children(
      h.path.attrs({ d: 'M4 12L9 17L20 6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    )
}

export type NativeMenuParts = Parameters<Parameters<typeof Menu>[1]['view']>[0]

type MenuRowParts = Pick<
  NativeMenuParts,
  'item' | 'checkboxItem' | 'radioItem' | 'checkboxItemIndicator' | 'radioItemIndicator'
>

export type RenderMenuRows<Parts, Msg, R = never> = (
  parts: Parts,
  row: (item: MenuProps['items'][number]) => View.Content<Msg, R>,
) => View.Children<Msg, R>

export interface MenuRowsOptions<Msg, R = never> extends MenuPresentation {
  readonly kinds?: Readonly<Record<string, 'action' | 'checkbox' | 'radio'>>
  readonly closeOnClick?: boolean
  readonly leading?: (item: MenuProps['items'][number]) => View.Content<Msg, R> | undefined
}

export function menuRow<Msg, R = never>(
  h: Html.H<Msg>,
  parts: MenuRowParts,
  options: MenuRowsOptions<Msg, R>,
  item: MenuProps['items'][number],
) {
  const size = sizeMap[options.size ?? 'default']
  const kind = options.kinds?.[item.value] ?? (item.checked === undefined ? 'action' : 'checkbox')
  const args = { element: h.div, value: item.value, closeOnClick: options.closeOnClick }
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
    .class(rowClass(options))
    .children(
      options.leading?.(item),
      rowLabel(h, item.label),
      indicator?.children(checkIcon(h, size.icon)),
    )
}

export function rowLabel<Msg>(h: Html.H<Msg>, label: string) {
  return h.span
    .class('flex-1 min-w-0 truncate [text-box:trim-both_cap_alphabetic] py-1 -my-1')
    .children(label)
}

export function menuLabelClass(options: MenuPresentation) {
  return cn(
    'px-2 py-1.5 shrink-0 text-muted-foreground',
    sizeMap[options.size ?? 'default'].type.caption,
  )
}

export const menuSeparatorClass = 'my-1 -mx-1 h-px shrink-0 bg-border/60'
