/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Tabs as NativeTabs } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import type { View } from '@effect/ui'
import { generateLinearEasing, spring } from 'motion-dom-effect-ui-fluid'
import { ObserveFluidHover, fluidHoverClasses } from './fluid-hover-motion.js'
import { fontWeights } from './lib/font-weight.js'
import { sizeMap, type SizeVariant } from './lib/size.js'
import { shapeMap, type ShapeVariant } from './lib/shape.js'
import { cn } from './lib/utils.js'

export { Tabs as TabsHeadless, makeTabs } from '@effect/ui-kit'

const springEasing = (duration: number) => {
  const tween = spring({ keyframes: [0, 1], duration, bounce: 0 })
  return generateLinearEasing((progress) => tween.next(duration * progress).value, duration)
}
const indicatorEasing = springEasing(160)
const labelEasing = springEasing(80)

export interface TabsItem<Msg, R = never> {
  readonly value: string
  readonly label: string
  readonly icon?: View.Content<Msg, R>
  readonly panel?: View.Content<Msg, R> | string
  readonly disabled?: boolean
  readonly keepMounted?: boolean
}

export interface TabsProps<Msg, R = never> {
  readonly key: string
  readonly value: string | null
  readonly items: ReadonlyArray<TabsItem<Msg, R>>
  readonly onSelected: (value: string) => NoInfer<Msg>
  readonly ariaLabel?: string
  readonly orientation?: 'horizontal' | 'vertical'
  readonly direction?: 'ltr' | 'rtl'
  readonly activateOnFocus?: boolean
  readonly loopFocus?: boolean
  readonly keepMounted?: boolean
  readonly activeLabel?: boolean
  readonly size?: SizeVariant
  readonly shape?: ShapeVariant
  readonly reducedMotion?: 'user' | 'always' | 'never'
  readonly className?: string
}

/** Parent-owned selection. Native UI kit owns focus, ARIA ids and scoped indicator measurement. */
export function Tabs<Msg, R = never>(h: Html.H<Msg>, props: TabsProps<Msg, R>) {
  const size = sizeMap[props.size ?? 'default']
  const shape = shapeMap[props.shape ?? 'rounded']
  return NativeTabs(h, {
    key: props.key,
    props: {
      value: props.value,
      tabs: props.items.map(({ value, disabled, keepMounted }) => ({
        value,
        disabled,
        keepMounted,
      })),
      orientation: props.orientation ?? 'horizontal',
      activateOnFocus: props.activateOnFocus ?? false,
      loopFocus: props.loopFocus ?? true,
      keepMounted: props.keepMounted ?? false,
    },
    onEmit: { Selected: ({ value }) => props.onSelected(value) },
    view: (parts) =>
      parts
        .root(h.div)
        .attrs({ dir: props.direction, 'data-slot': 'fluid-tabs-root' })
        .children(
          parts
            .list(h.div)
            .attrs({
              'aria-label': props.ariaLabel ?? 'Tabs',
              'data-slot': 'fluid-tabs',
              'data-fluid-hover-root': '',
              'data-reduced-motion': props.reducedMotion ?? 'user',
            })
            .style({
              '--fluid-tabs-indicator-easing': indicatorEasing,
              '--fluid-tabs-label-easing': labelEasing,
            })
            .class(
              cn(
                'relative flex items-center gap-0.5 select-none overflow-x-auto max-w-[calc(100%_+_8px)] scrollbar-hide -mx-1 px-1 -my-1 py-1',
                props.orientation === 'vertical' &&
                  'flex-col items-stretch overflow-x-hidden overflow-y-auto',
                props.className,
              ),
            )
            .children(
              parts
                .indicator(h.div)
                ?.attrs({ 'data-tabs-selected-pill': '', 'aria-hidden': 'true' })
                .class(cn('fluid-tabs-indicator absolute bg-active pointer-events-none', shape.bg)),
              h.div
                .attrs({ 'data-slot': 'fluid-hover-highlight', 'aria-hidden': 'true' })
                .onMount(ObserveFluidHover({ reducedMotion: props.reducedMotion ?? 'user' }))
                .class(
                  cn(
                    fluidHoverClasses,
                    'fluid-tabs-hover bg-active data-visible:opacity-40',
                    shape.bg,
                  ),
                ),
              props.items.map((item, index) => {
                const selected = item.value === props.value
                const collapsed = props.activeLabel === true && item.icon !== undefined
                return parts
                  .tab({ element: h.button, value: item.value })
                  .attrs({
                    'aria-label': item.label,
                    'data-fluid-hover-index': String(index),
                    'data-tabs-collapsible': collapsed ? '' : undefined,
                    'data-slot': 'fluid-tabs-item',
                  })
                  .class(
                    cn(
                      'group/tab fluid-tabs-item relative z-10 flex shrink-0 items-center cursor-pointer bg-transparent border-none outline-none',
                      '[[data-tabs-selected-pill][hidden]~&]:aria-selected:bg-active',
                      'aria-disabled:opacity-50 aria-disabled:cursor-default focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--focus-ring,#6B97FF)]',
                      size.control,
                      size.px,
                      !collapsed && size.gap,
                      shape.bg,
                    ),
                  )
                  .children(
                    item.icon &&
                      h.span
                        .attr('aria-hidden', 'true')
                        .class(
                          cn(
                            'fluid-tabs-icon flex shrink-0 items-center justify-center transition-colors duration-80 [&>svg]:size-full',
                            selected
                              ? 'text-foreground'
                              : 'text-muted-foreground group-data-[fluid-hover-active]/tab:text-foreground',
                          ),
                        )
                        .style({ width: `${size.icon}px`, height: `${size.icon}px` })
                        .children(item.icon),
                    h.span
                      .class(
                        cn(
                          'fluid-tabs-label inline-grid overflow-hidden',
                          collapsed && 'fluid-tabs-collapsed',
                        ),
                      )
                      .style(
                        collapsed
                          ? {
                              gridTemplateColumns: selected ? '1fr' : '0fr',
                              opacity: selected ? '1' : '0',
                              marginInlineStart: selected
                                ? `${size.variant === 'compact' ? 6 : 8}px`
                                : '0px',
                            }
                          : {},
                      )
                      .children(
                        h.span
                          .class(
                            cn('min-w-0 overflow-hidden inline-grid whitespace-nowrap', size.text),
                          )
                          .children(
                            h.span
                              .attr('aria-hidden', 'true')
                              .class(
                                'col-start-1 row-start-1 invisible [text-box:trim-both_cap_alphabetic]',
                              )
                              .style({ fontVariationSettings: fontWeights.semibold })
                              .children(item.label),
                            h.span
                              .class(
                                cn(
                                  'col-start-1 row-start-1 transition-[color,font-variation-settings] duration-80 [text-box:trim-both_cap_alphabetic]',
                                  selected
                                    ? 'text-foreground'
                                    : 'text-muted-foreground group-data-[fluid-hover-active]/tab:text-foreground',
                                ),
                              )
                              .style({
                                fontVariationSettings: selected
                                  ? fontWeights.semibold
                                  : fontWeights.normal,
                              })
                              .children(item.label),
                          ),
                      ),
                  )
              }),
            ),
          props.items.map((item) =>
            item.panel === undefined
              ? undefined
              : parts
                  .panel({ element: h.div, value: item.value })
                  ?.attr('data-slot', 'fluid-tabs-panel')
                  .class('outline-none')
                  .children(item.panel),
          ),
        ),
  })
}
