/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import type { View } from '@effect/ui'
import { fontWeights } from './lib/font-weight.js'
import { typeClass } from './lib/type-scale.js'
import { cn } from './lib/utils.js'
import { resolvePresentation, type Presentation } from './card-presentation.js'
export type CardOrientation = 'card' | 'inline'
export type CardBorder = 'none' | 'outlined'
export type CardLogo = string | readonly [string, string]
export interface CardContext extends Presentation {
  readonly orientation?: CardOrientation
  readonly emphasized?: boolean
  readonly hasImage?: boolean
}
export interface CardPartProps<Msg, R = never> extends CardContext {
  readonly children?: View.Children<Msg, R>
  readonly className?: string
}
const contentSpacing = (compact: boolean) => (compact ? 'px-3 pt-2.5' : 'px-4 pt-3')
export function CardHeader<Msg, R = never>(h: Html.H<Msg>, props: CardPartProps<Msg, R>) {
  const compact = props.size === 'compact'
  const spacing =
    props.orientation === 'inline'
      ? props.hasImage
        ? 'min-w-0'
        : cn('min-w-0 flex-1', compact ? 'py-2.5' : 'py-3.5')
      : compact
        ? 'px-3 pt-3'
        : 'px-4 pt-4'
  return h.div
    .attr('data-slot', 'card-header')
    .class(
      cn(
        'grid auto-rows-min items-start gap-1 has-data-[slot=card-action]:grid-cols-[1fr_auto]',
        spacing,
        props.className,
      ),
    )
    .children(props.children)
}
export function CardTitle<Msg, R = never>(h: Html.H<Msg>, props: CardPartProps<Msg, R>) {
  const trim = props.orientation === 'inline' ? '[text-box:trim-both_cap_alphabetic]' : ''
  return h.span
    .attr('data-slot', 'card-title')
    .class(
      cn(
        'inline-grid grid-cols-[minmax(0,1fr)]',
        typeClass('subtitle', props.size ?? 'default'),
        props.className,
      ),
    )
    .children(
      h.span
        .attr('aria-hidden', 'true')
        .class(cn('col-start-1 row-start-1 invisible min-w-0 overflow-x-clip text-ellipsis', trim))
        .style({ fontVariationSettings: fontWeights.semibold })
        .children(props.children),
      h.span
        .class(
          cn(
            'col-start-1 row-start-1 min-w-0 overflow-x-clip text-ellipsis text-foreground transition-[font-variation-settings] duration-80 motion-reduce:transition-none',
            trim,
          ),
        )
        .style({
          fontVariationSettings: props.emphasized ? fontWeights.semibold : fontWeights.normal,
        })
        .children(props.children),
    )
}
export function CardDescription<Msg, R = never>(h: Html.H<Msg>, props: CardPartProps<Msg, R>) {
  return h.p
    .attr('data-slot', 'card-description')
    .class(
      cn('text-muted-foreground', typeClass('subtitle', props.size ?? 'default'), props.className),
    )
    .children(props.children)
}
export function CardAction<Msg, R = never>(h: Html.H<Msg>, props: CardPartProps<Msg, R>) {
  return h.div
    .attr('data-slot', 'card-action')
    .class(
      cn(
        'relative z-30 col-start-2 row-span-2 row-start-1 self-start justify-self-end',
        props.className,
      ),
    )
    .children(props.children)
}
export function CardContent<Msg, R = never>(h: Html.H<Msg>, props: CardPartProps<Msg, R>) {
  return h.div
    .attr('data-slot', 'card-content')
    .class(
      cn(
        props.orientation === 'inline' ? '' : contentSpacing(props.size === 'compact'),
        props.className,
      ),
    )
    .children(props.children)
}
export function CardFooter<Msg, R = never>(h: Html.H<Msg>, props: CardPartProps<Msg, R>) {
  const compact = props.size === 'compact'
  return h.div
    .attr('data-slot', 'card-footer')
    .class(
      cn(
        'relative z-30 flex items-center gap-1',
        props.orientation === 'inline'
          ? props.hasImage
            ? 'flex-wrap'
            : cn('shrink-0 ml-auto', compact ? 'pr-3' : 'pr-4')
          : cn('flex-wrap', contentSpacing(compact)),
        props.className,
      ),
    )
    .children(props.children)
}
export interface CardImageProps {
  readonly src: string
  readonly alt?: string
  readonly className?: string
  readonly orientation?: CardOrientation
}
export function CardImage<Msg>(h: Html.H<Msg>, props: CardImageProps) {
  return h.img
    .attrs({ src: props.src, alt: props.alt ?? '', 'data-slot': 'card-image' })
    .class(
      cn(
        'object-cover rounded-[2px] outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10',
        props.orientation === 'inline' ? 'size-40 shrink-0' : 'w-full aspect-[16/9]',
        props.className,
      ),
    )
}
export interface CardMediaProps<Msg, R = never> extends Omit<CardContext, 'size'> {
  readonly logo?: CardLogo
  readonly logoAlt?: string
  readonly icon?: View.Content<Msg, R>
  readonly size?: number
  readonly density?: Presentation['size']
  readonly className?: string
}
export function CardMedia<Msg, R = never>(h: Html.H<Msg>, props: CardMediaProps<Msg, R>) {
  const { shape } = resolvePresentation({
    shape: props.shape ?? 'rounded',
    size: props.density ?? 'default',
  })
  const wrap = cn(props.orientation === 'inline' ? '' : 'mb-2', props.className)
  const pixels = props.size ?? 22
  if (props.logo) {
    const logos = typeof props.logo === 'string' ? [props.logo] : props.logo
    return h.span
      .attr('data-slot', 'card-media')
      .class(cn('inline-flex items-center gap-1.5 shrink-0', wrap))
      .children(
        logos.map((src, i) =>
          h.span.class('inline-flex items-center gap-1.5').children(
            i > 0 && h.span.attr('aria-hidden', 'true').class('w-2 h-px bg-border'),
            h.img
              .attrs({
                src,
                alt: props.logoAlt ?? '',
                width: String(pixels),
                height: String(pixels),
              })
              .class(
                cn(
                  'object-contain outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10',
                  shape.bg,
                ),
              )
              .style({ width: `${pixels}px`, height: `${pixels}px` }),
          ),
        ),
      )
  }
  return (
    props.icon &&
    h.span
      .attr('data-slot', 'card-media')
      .class(cn('inline-flex items-center justify-center shrink-0 size-8 bg-hover', shape.bg, wrap))
      .children(props.icon)
  )
}
export interface CardFeatureProps<Msg, R = never> extends Presentation {
  readonly icon?: View.Content<Msg, R>
  readonly title: string
  readonly description?: string
}
export function CardFeature<Msg, R = never>(h: Html.H<Msg>, props: CardFeatureProps<Msg, R>) {
  const { size } = resolvePresentation(props)
  return h.div
    .attr('data-slot', 'card-feature')
    .class(cn('flex items-start', size.gap))
    .children(
      props.icon,
      h.div
        .class('flex flex-col gap-0.5 min-w-0')
        .children(
          h.span
            .class(cn('text-foreground [text-box:trim-both_cap_alphabetic]', size.text))
            .style({ fontVariationSettings: fontWeights.semibold })
            .children(props.title),
          props.description &&
            h.span
              .class(cn('text-muted-foreground', typeClass('caption', size.variant)))
              .children(props.description),
        ),
    )
}
export type CardButtonVariant = 'primary' | 'secondary' | 'ghost' | 'link'
const buttonVariants = {
  primary: 'bg-foreground text-background hover:bg-foreground/90 active:bg-foreground/80',
  secondary: 'bg-accent text-foreground hover:bg-accent/80 active:bg-accent',
  ghost: 'text-muted-foreground hover:text-foreground hover:bg-hover active:bg-active',
  link: 'text-foreground underline-offset-4 hover:underline !px-0 !h-auto',
}
export interface CardButtonProps<Msg, R = never> extends Presentation {
  readonly children: View.Children<Msg, R>
  readonly onPress?: NoInfer<Msg>
  readonly href?: string
  readonly variant?: CardButtonVariant
  readonly icon?: View.Content<Msg, R>
  readonly iconPosition?: 'start' | 'end'
  readonly external?: boolean
  readonly disabled?: boolean
}
export function CardButton<Msg, R = never>(h: Html.H<Msg>, props: CardButtonProps<Msg, R>) {
  const { shape, size } = resolvePresentation(props)
  const end = (props.iconPosition ?? (props.external ? 'end' : 'start')) === 'end'
  const className = cn(
    'group/action relative z-30 inline-flex items-center justify-center gap-1.5 h-7 px-2.5 cursor-pointer outline-none',
    typeClass('caption', size.variant),
    'transition-colors duration-80 motion-reduce:transition-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] disabled:opacity-50 disabled:pointer-events-none',
    shape.button,
    buttonVariants[props.variant ?? 'ghost'],
  )
  const content = [
    !end && props.icon,
    h.span.class('[text-box:trim-both_cap_alphabetic]').children(props.children),
    end && props.icon,
    props.external &&
      h.svg
        .attrs({
          width: '13',
          height: '13',
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.5',
          'aria-hidden': 'true',
        })
        .class('shrink-0 -rotate-45')
        .children(h.path.attrs({ d: 'M5 12h14m-7-7 7 7-7 7' })),
  ]
  return props.href && !props.disabled
    ? h.a
        .class(className)
        .attrs({
          href: props.href,
          target: props.external ? '_blank' : undefined,
          rel: props.external ? 'noopener noreferrer' : undefined,
        })
        .style({ fontVariationSettings: fontWeights.normal })
        .on('click', () => props.onPress)
        .children(content)
    : h.button
        .class(className)
        .attrs({ type: 'button', disabled: props.disabled ? '' : undefined })
        .style({ fontVariationSettings: fontWeights.normal })
        .on('click', () => props.onPress)
        .children(content)
}
/** @deprecated Start a card with its title. */
export function CardEyebrow<Msg, R = never>(h: Html.H<Msg>, props: CardPartProps<Msg, R>) {
  return h.span
    .attr('data-slot', 'card-eyebrow')
    .class(
      cn(typeClass('caption', props.size ?? 'default'), 'text-muted-foreground', props.className),
    )
    .style({ fontVariationSettings: fontWeights.semibold })
    .children(props.children)
}
