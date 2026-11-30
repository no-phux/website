/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import { Accordion as NativeAccordion, AccordionItem } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { Component, Mount } from '@effect/ui'
import type { View } from '@effect/ui'
import { Effect } from 'effect'
import { sizeMap, type SizeVariant } from './lib/size.js'
import { shapeMap, type ShapeVariant } from './lib/shape.js'
import { cn } from './lib/utils.js'
import { fontWeights } from './lib/font-weight.js'
import { fluidHoverClasses, ObserveFluidHover } from './fluid-hover-motion.js'

export { ObserveFluidHover } from './fluid-hover-motion.js'

export { Accordion as AccordionHeadless, AccordionItem } from '@effect/ui-kit'
export interface AccordionEntry<Msg, R = never> {
  readonly value: string
  readonly label: string
  readonly content: View.Content<Msg, R> | string
  readonly disabled?: boolean
}
export interface AccordionProps<Msg, R = never> {
  readonly key: string
  readonly value: ReadonlyArray<string>
  readonly items: ReadonlyArray<AccordionEntry<Msg, R>>
  readonly onToggled: (value: ReadonlyArray<string>) => NoInfer<Msg>
  readonly multiple?: boolean
  readonly collapsible?: boolean
  readonly disabled?: boolean
  readonly keepMounted?: boolean
  readonly highlight?: 'item' | 'trigger'
  readonly hiddenUntilFound?: boolean
  readonly size?: SizeVariant
  readonly shape?: ShapeVariant
  readonly reducedMotion?: 'user' | 'always' | 'never'
  readonly className?: string
}
// The native primitive owns activation and ARIA. Fluid groups retain their
// original Arrow, Home and End navigation as well as native Tab order.
const ObserveAccordionKeyboard = Mount.make(
  'FluidAccordion/Keyboard',
  { args: {} },
  (highlight: HTMLElement) =>
    Effect.gen(function* () {
      const root = highlight.parentElement
      const view = highlight.ownerDocument.defaultView
      if (!root || !view) return Component.noop
      const navigate = (event: KeyboardEvent) => {
        if (
          event.defaultPrevented ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey
        )
          return
        const trigger = event.target
        if (
          !(trigger instanceof view.HTMLButtonElement) ||
          trigger.closest('[data-slot="fluid-accordion"]') !== root ||
          !trigger.hasAttribute('data-accordion-trigger')
        )
          return
        const { key } = event
        if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Home' && key !== 'End') return
        const triggers = Array.from(
          root.querySelectorAll<HTMLButtonElement>(
            ':scope > .fluid-accordion-item > h3 > button[data-accordion-trigger]:not(:disabled)',
          ),
        )
        const index = triggers.indexOf(trigger)
        if (index === -1) return
        const next =
          key === 'Home'
            ? triggers[0]
            : key === 'End'
              ? triggers.at(-1)
              : triggers[(index + triggers.length + (key === 'ArrowUp' ? -1 : 1)) % triggers.length]
        event.preventDefault()
        next?.focus()
      }
      yield* Effect.acquireRelease(
        Effect.sync(() => root.addEventListener('keydown', navigate)),
        () => Effect.sync(() => root.removeEventListener('keydown', navigate)),
      )
      return Component.noop
    }),
)

/** The caller owns open values. Stable item keys retain mounted child state. */
export function Accordion<Msg, R = never>(h: Html.H<Msg>, props: AccordionProps<Msg, R>) {
  const size = sizeMap[props.size ?? 'default']
  const shape = shapeMap[props.shape ?? 'rounded']
  return NativeAccordion(h, {
    key: props.key,
    props: {
      value: props.value,
      multiple: props.multiple,
      disabled: props.disabled,
      keepMounted: props.keepMounted ?? true,
      hiddenUntilFound: props.hiddenUntilFound,
    },
    onEmit: {
      Toggled: ({ value }) =>
        props.collapsible === false && value.length === 0 ? undefined : props.onToggled(value),
    },
    view: (accordion) =>
      accordion
        .root(h.div)
        .attrs({
          'data-slot': 'fluid-accordion',
          'data-fluid-hover-root': '',
          'data-highlight': props.highlight ?? 'item',
          'data-reduced-motion': props.reducedMotion ?? 'user',
        })
        .class(
          cn('relative isolate flex w-72 max-w-full flex-col gap-0.5 select-none', props.className),
        )
        .onMount(ObserveFluidHover({ reducedMotion: props.reducedMotion ?? 'user' }))
        .children(
          h.div
            .attrs({ 'data-slot': 'fluid-hover-highlight', 'aria-hidden': 'true' })
            .class(cn(fluidHoverClasses, 'z-0', shape.bg))
            .onMount(ObserveAccordionKeyboard({})),
          props.items.map((entry, index) =>
            AccordionItem(h, {
              key: entry.value,
              props: { value: entry.value, index, disabled: entry.disabled },
              view: (item) =>
                item
                  .root(h.div)
                  .class(cn('fluid-accordion-item relative', shape.item))
                  .children(
                    item
                      .header(h.h3)
                      .class('m-0')
                      .children(
                        item
                          .trigger(h.button)
                          .attrs({
                            'data-accordion-trigger': entry.value,
                            'data-fluid-hover-index': String(index),
                            'aria-disabled':
                              props.collapsible === false && item.open && props.value.length === 1
                                ? 'true'
                                : undefined,
                          })
                          .class(
                            cn(
                              'group relative z-10 flex w-full items-center cursor-pointer outline-none border-0 bg-transparent text-left focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] disabled:opacity-50 disabled:cursor-default',
                              size.gap,
                              shape.item,
                              size.px,
                              size.variant === 'compact' ? 'py-1' : 'py-2',
                            ),
                          )
                          .children(
                            h.span.class(cn('inline-grid flex-1 text-left', size.text)).children(
                              h.span
                                .attr('aria-hidden', 'true')
                                .class('col-start-1 row-start-1 invisible')
                                .style({ fontVariationSettings: fontWeights.semibold })
                                .children(entry.label),
                              h.span
                                .class(
                                  'fluid-accordion-label col-start-1 row-start-1 transition-[color,font-variation-settings] duration-80',
                                )
                                .style({
                                  fontVariationSettings: item.open
                                    ? fontWeights.semibold
                                    : fontWeights.normal,
                                })
                                .children(entry.label),
                            ),
                            h.svg
                              .attrs({
                                viewBox: '0 0 24 24',
                                width: String(size.icon),
                                height: String(size.icon),
                                fill: 'none',
                                stroke: 'currentColor',
                                'stroke-linecap': 'round',
                                'stroke-linejoin': 'round',
                                'aria-hidden': 'true',
                              })
                              .class(
                                'fluid-accordion-chevron shrink-0 transition-[color,transform,stroke-width] duration-80',
                              )
                              .style({ transform: item.open ? 'rotate(90deg)' : 'rotate(0deg)' })
                              .children(h.path.attr('d', 'm9 18 6-6-6-6')),
                          ),
                      ),
                    item
                      .panel(h.div.class('fluid-accordion-panel'))
                      ?.children(
                        h.div
                          .class(
                            cn(
                              'pt-1 text-muted-foreground',
                              size.px,
                              size.text,
                              size.variant === 'compact' ? 'pb-2.5' : 'pb-3',
                            ),
                          )
                          .children(entry.content),
                      ),
                  ),
            }),
          ),
        ),
  })
}
