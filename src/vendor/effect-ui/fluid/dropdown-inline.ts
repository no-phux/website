/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { Toolbar } from '@effect/ui-kit'
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { cn } from './lib/utils.js'
import { sizeMap } from './lib/size.js'
import { popupShape } from './lib/shape.js'
import { fluidHoverClasses, ObserveFluidHover } from './fluid-hover-motion.js'
import {
  checkIcon,
  menuLabelClass,
  menuSeparatorClass,
  panelClass,
  rowClass,
  rowLabel,
  type MenuPresentation,
} from './native-menu.js'

export interface DropdownInlineItem {
  readonly value: string
  readonly label: string
  readonly checked?: boolean | undefined
  readonly disabled?: boolean | undefined
}

export interface DropdownInlineOptions<Msg, R = never> extends MenuPresentation {
  readonly key: string
  readonly ariaLabel: string
  readonly sections: ReadonlyArray<{
    readonly label?: string
    readonly items: ReadonlyArray<DropdownInlineItem>
  }>
  readonly onPicked: (value: string) => NoInfer<Msg> | undefined
  readonly leading?: (item: DropdownInlineItem) => View.Content<Msg, R> | undefined
  readonly fluidHover?: boolean
}

/** An always-rendered group. Native Toolbar supplies keyboard navigation and Button supplies activation. */
export function DropdownInline<Msg, R = never>(
  h: Html.H<Msg>,
  options: DropdownInlineOptions<Msg, R>,
) {
  const items = options.sections.flatMap((section) => section.items)
  const size = sizeMap[options.size ?? 'default']
  const hover = options.fluidHover === true
  return Toolbar(h, {
    key: options.key,
    props: {
      orientation: 'vertical',
      loopFocus: true,
      items: items.map((item) => ({
        value: item.value,
        disabled: item.disabled,
        focusableWhenDisabled: false,
      })),
    },
    view: (parts) => {
      const root = parts
        .root(h.div)
        .attrs({
          role: 'group',
          'aria-label': options.ariaLabel,
          'data-slot': 'dropdown-inline',
          'data-fluid-hover-root': hover ? '' : undefined,
        })
        .class(cn('relative w-72 max-w-full gap-0.5', panelClass(options), options.className))
      return (
        hover
          ? root.onMount(
              ObserveFluidHover({
                reducedMotion: options.reducedMotion ?? 'user',
                nearest: 'y',
                gapClick: true,
                gapClickMaxDistance: 4,
              }),
            )
          : root
      ).children(
        hover &&
          h.div
            .attrs({ 'data-slot': 'fluid-hover-highlight', 'aria-hidden': 'true' })
            .class(fluidHoverClasses, popupShape(options.shape ?? 'rounded').bg),
        options.sections.flatMap((section, index) => [
          index > 0 && parts.separator(h.div).class(menuSeparatorClass),
          h.div
            .key(section.label ?? String(index))
            .attrs({
              role: section.label === undefined ? undefined : 'group',
              'aria-label': section.label,
            })
            .class('flex flex-col gap-0.5')
            .children(
              section.label !== undefined &&
                h.div.class(menuLabelClass(options)).children(section.label),
              section.items.map((item) =>
                parts
                  .button({ element: h.button, value: item.value })
                  .attrs({
                    'aria-pressed': item.checked === undefined ? undefined : String(item.checked),
                    'data-checked': item.checked === true ? '' : undefined,
                    'data-fluid-hover-index': hover ? item.value : undefined,
                  })
                  .class(
                    cn(
                      rowClass(options),
                      'w-full text-left',
                      hover && 'hover:bg-transparent data-[fluid-hover-active]:text-foreground',
                    ),
                  )
                  .on('click', () => (item.disabled ? undefined : options.onPicked(item.value)))
                  .children(
                    options.leading?.(item),
                    rowLabel(h, item.label),
                    item.checked === true && checkIcon(h, size.icon),
                  ),
              ),
            ),
        ]),
      )
    },
  })
}
