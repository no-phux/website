/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import type { View } from '@effect/ui'
import { fontWeights } from './lib/font-weight.js'
import { cn } from './lib/utils.js'
import { typeClass } from './lib/type-scale.js'
import type { Presentation } from './card-presentation.js'
import { buttonVariants, bgVariants, activeBgVariants } from './lib/button-variants.js'
import { shapeMap } from './lib/shape.js'
import { Button, type ButtonProps } from './button.js'
export interface BannerPartProps<Msg, R = never> extends Presentation {
  readonly children: View.Children<Msg, R>
  readonly className?: string
  readonly id?: string
}
export function BannerTitle<Msg, R = never>(h: Html.H<Msg>, props: BannerPartProps<Msg, R>) {
  return h.p
    .attrs({ 'data-slot': 'banner-title', id: props.id })
    .class(
      cn(
        'col-start-2 row-start-1 min-w-0 text-foreground',
        typeClass('subtitle', props.size ?? 'default'),
        props.className,
      ),
    )
    .style({ fontVariationSettings: fontWeights.semibold })
    .children(props.children)
}
export function BannerDescription<Msg, R = never>(h: Html.H<Msg>, props: BannerPartProps<Msg, R>) {
  return h.p
    .attrs({ 'data-slot': 'banner-description', id: props.id })
    .class(
      cn(
        'col-start-2 row-start-2 mt-0.5 min-w-0 text-foreground',
        typeClass('subtitle', props.size ?? 'default'),
        props.className,
      ),
    )
    .children(props.children)
}
export function BannerActions<Msg, R = never>(h: Html.H<Msg>, props: BannerPartProps<Msg, R>) {
  const compact = props.size === 'compact'
  return h.div
    .attr('data-slot', 'banner-actions')
    .class(
      cn(
        'col-start-3 row-start-1 flex flex-wrap items-center gap-2',
        compact ? '-my-[5px] ml-2.5' : '-my-1 ml-3',
        'group-data-described/banner:col-start-2 group-data-described/banner:row-start-3 group-data-described/banner:my-0 group-data-described/banner:ml-0',
        compact ? 'group-data-described/banner:mt-1.5' : 'group-data-described/banner:mt-2',
        '@max-sm/banner:col-start-2 @max-sm/banner:row-start-3 @max-sm/banner:my-0 @max-sm/banner:ml-0',
        compact ? '@max-sm/banner:mt-1.5' : '@max-sm/banner:mt-2',
        props.className,
      ),
    )
    .children(props.children)
}
export type BannerActionVariant = 'primary' | 'secondary' | 'ghost'
export interface BannerActionProps<Msg, R = never> extends Omit<
  ButtonProps<Msg, R>,
  'variant' | 'buttonSize'
> {
  readonly variant?: BannerActionVariant
  readonly href?: string
  readonly external?: boolean
}
const order = {
  primary: 'order-3 group-data-described/banner:order-1 @max-sm/banner:order-1',
  secondary: 'order-2',
  ghost: 'order-1 group-data-described/banner:order-3 @max-sm/banner:order-3',
}
export function BannerAction<Msg, R = never>(h: Html.H<Msg>, props: BannerActionProps<Msg, R>) {
  const variant = props.variant ?? 'secondary'
  const className = cn(order[variant], variant === 'ghost' && 'text-foreground', props.className)
  return props.href && !props.disabled && !props.loading
    ? h.a
        .attrs({
          href: props.href,
          target: props.external ? '_blank' : undefined,
          rel: props.external ? 'noopener noreferrer' : undefined,
          'aria-label': props.ariaLabel,
          'data-slot': 'banner-action',
        })
        .class(
          cn(
            buttonVariants({
              variant,
              size: 'compact',
              iconLeft: Boolean(props.leadingIcon),
              iconRight: Boolean(props.trailingIcon),
            }),
            shapeMap[props.shape ?? 'rounded'].button,
            className,
          ),
        )
        .on('click', () => props.onPress)
        .children(
          h.span
            .attr('aria-hidden', 'true')
            .class(
              cn(
                'absolute inset-px rounded-[inherit] transition-[box-shadow,background-color] [transition-duration:180ms,80ms] [transition-timing-function:cubic-bezier(0.23,1,0.32,1),ease] group-active:[transition-duration:80ms,80ms] motion-reduce:transition-none',
                props.active || props.popupExpanded
                  ? activeBgVariants[variant]
                  : bgVariants[variant],
              ),
            ),
          h.span
            .class('relative inline-flex items-center justify-center gap-[inherit]')
            .children(
              props.leadingIcon,
              h.span.class('[text-box:trim-both_cap_alphabetic]').children(props.children),
              props.trailingIcon,
            ),
        )
    : Button(h, { ...props, variant, buttonSize: 'compact', className }).attr(
        'data-slot',
        'banner-action',
      )
}
