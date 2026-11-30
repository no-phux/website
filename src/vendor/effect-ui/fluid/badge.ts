/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import type { Html } from '@effect/ui/html'
import type { View } from '@effect/ui'
import {
  badgeColors,
  badgeVariants,
  type BadgeColor,
  type BadgeSize,
} from './lib/badge-variants.js'
import { shapeMap, type ShapeVariant } from './lib/shape.js'
import type { SizeVariant } from './lib/size.js'
import { cn } from './lib/utils.js'

export interface BadgeProps<Msg, R = never> {
  readonly children?: View.Children<Msg, R>
  readonly variant?: 'solid' | 'dot' | 'ghost'
  readonly color?: BadgeColor
  readonly badgeSize?: BadgeSize
  readonly size?: SizeVariant
  readonly shape?: ShapeVariant
  readonly className?: string
}

/** Passive badge; the parent supplies presentation explicitly. */
export function Badge<Msg, R = never>(h: Html.H<Msg>, props: BadgeProps<Msg, R> = {}) {
  const size =
    props.badgeSize === undefined
      ? (props.size ?? 'default')
      : props.badgeSize === 'sm' || props.badgeSize === 'compact'
        ? 'compact'
        : 'default'
  const variant = props.variant ?? 'solid'
  const color = props.color ?? 'gray'
  const solid = variant === 'solid'
  const dotSize = size === 'compact' ? '6px' : '7px'
  return h.span
    .class(
      cn(
        badgeVariants({ variant, size }),
        shapeMap[props.shape ?? 'rounded'].item,
        props.className,
      ),
    )
    .style(
      solid
        ? {
            color: 'var(--foreground)',
            backgroundColor:
              color === 'gray'
                ? 'var(--accent)'
                : `color-mix(in srgb, ${badgeColors[color]} 15%, var(--background))`,
          }
        : {},
    )
    .children(
      !solid &&
        h.span
          .attr('aria-hidden', 'true')
          .class('shrink-0 rounded-full')
          .style({
            width: dotSize,
            height: dotSize,
            backgroundColor: color === 'gray' ? 'var(--muted-foreground)' : badgeColors[color],
          }),
      h.span
        .class('min-w-0 overflow-x-clip text-ellipsis [text-box:trim-both_cap_alphabetic]')
        .children(props.children),
    )
}

export { badgeColors, badgeVariants }
export type { BadgeColor, BadgeSize }
