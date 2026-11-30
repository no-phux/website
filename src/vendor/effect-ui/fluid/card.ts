/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import type { View } from '@effect/ui'
import { cn } from './lib/utils.js'
import { resolvePresentation, type Presentation } from './card-presentation.js'
import { fluidHoverClasses, ObserveFluidHover } from './fluid-hover-motion.js'
import type { CardContext, CardOrientation } from './card-parts.js'

export * from './card-parts.js'
export interface CardGroupContext extends CardContext {
  readonly columns: number
  readonly count: number
  readonly separated: boolean
  readonly outlined: boolean
  readonly activeIndex: number | null
  readonly selectedIndex: number
}
export interface CardProps<Msg, R = never> extends Presentation {
  readonly onPress?: NoInfer<Msg>
  readonly href?: string
  readonly external?: boolean
  readonly label?: string
  readonly selected?: boolean
  readonly disabled?: boolean
  readonly dismissible?: boolean
  readonly dismissOnHover?: boolean
  readonly dismissLabel?: string
  readonly onDismiss?: NoInfer<Msg>
  readonly index?: number
  readonly className?: string
  readonly group?: CardGroupContext
  readonly image?: (context: CardContext) => View.Content<Msg, R>
  readonly children: (context: CardContext) => View.Children<Msg, R>
}
/** Native overlay link/button preserves independent card actions and keyboard activation. */
export function Card<Msg, R = never>(h: Html.H<Msg>, props: CardProps<Msg, R>) {
  const inherited = { ...props.group, ...props }
  const { shape, size } = resolvePresentation(inherited)
  const compact = size.variant === 'compact'
  const group = props.group
  const orientation = group?.orientation ?? 'card'
  const inline = orientation === 'inline'
  const inlineImage = inline && props.image !== undefined
  const clickable = Boolean(props.href) || props.onPress !== undefined
  const columns = group?.columns ?? 1
  const self = props.index ?? -1
  const selected = group?.selectedIndex ?? -1
  const active = group?.activeIndex ?? -1
  const divided = group !== undefined && !group.separated
  const bottom =
    divided &&
    self >= 0 &&
    self + columns < group.count &&
    ![self, self + columns].includes(active) &&
    ![self, self + columns].includes(selected)
  const right =
    divided &&
    self >= 0 &&
    self % columns < columns - 1 &&
    self + 1 < group.count &&
    ![self, self + 1].includes(active) &&
    ![self, self + 1].includes(selected)
  const context: CardContext = {
    shape: shape.variant,
    size: size.variant,
    surface: inherited.surface ?? 1,
    orientation,
    emphasized: props.selected ?? false,
    hasImage: props.image !== undefined,
  }
  const overlayClass =
    'absolute inset-0 z-20 outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[color:var(--focus-ring,#6B97FF)] rounded-[inherit]'
  const overlay =
    !clickable || props.disabled
      ? undefined
      : props.href
        ? h.a
            .class(overlayClass)
            .attrs({
              href: props.href,
              'aria-label': props.label,
              target: props.external ? '_blank' : undefined,
              rel: props.external ? 'noopener noreferrer' : undefined,
            })
            .on('click', () => props.onPress)
        : h.button
            .class(overlayClass)
            .attrs({
              type: 'button',
              'aria-label': props.label,
              'aria-pressed': props.selected === undefined ? undefined : String(props.selected),
            })
            .on('click', () => props.onPress)
  const layout = inline
    ? cn(
        'flex flex-row items-center',
        compact ? 'gap-2.5' : 'gap-3',
        !inlineImage && (compact ? 'pl-3' : 'pl-4'),
      )
    : cn('flex flex-col', compact ? 'pb-3' : 'pb-4')
  const children = props.children(context)
  const image = props.image?.(context)
  return h.div
    .attrs({
      'data-slot': 'card',
      'data-orientation': orientation,
      'data-selected': props.selected ? 'true' : undefined,
      'data-fluid-hover-index': group && self >= 0 ? String(self) : undefined,
      'aria-disabled': props.disabled ? 'true' : undefined,
    })
    .class(
      cn(
        'group/card relative z-10 min-w-0 min-h-[60px]',
        'transition-[background-color,border-radius] [transition-duration:80ms,180ms] ease-in-out motion-reduce:transition-none',
        layout,
        !group && clickable && !props.disabled && 'hover:bg-hover',
        props.dismissible &&
          inline &&
          ((props.dismissOnHover ?? true)
            ? '[&:hover_[data-slot=card-header]]:pr-10 [&:focus-within_[data-slot=card-header]]:pr-10'
            : '[&_[data-slot=card-header]]:pr-10'),
        !group
          ? cn(shape.container, 'overflow-hidden')
          : group.separated && group.outlined
            ? cn(shape.container, 'overflow-hidden border border-border/60')
            : '',
        props.disabled && 'opacity-50 pointer-events-none',
        props.className,
      ),
    )
    .children(
      props.selected &&
        h.span
          .attr('aria-hidden', 'true')
          .class(cn('absolute inset-0 -z-10 bg-active pointer-events-none', shape.container)),
      bottom &&
        h.span
          .attr('aria-hidden', 'true')
          .attr('data-fluid-hover-neighbors', `${self} ${self + columns}`)
          .class(
            'absolute inset-x-0 bottom-0 h-px bg-border/60 pointer-events-none -z-10 data-covered:invisible',
          ),
      right &&
        h.span
          .attr('aria-hidden', 'true')
          .attr('data-fluid-hover-neighbors', `${self} ${self + 1}`)
          .class(
            cn(
              'absolute top-0 right-0 w-px bg-border/60 pointer-events-none -z-10 data-covered:invisible',
              bottom ? 'bottom-px' : 'bottom-0',
            ),
          ),
      overlay,
      image,
      inlineImage
        ? h.div
            .class(
              cn(
                'flex min-w-0 flex-1 flex-col justify-center gap-2',
                compact ? 'py-2.5 pr-3' : 'py-3.5 pr-4',
              ),
            )
            .children(children)
        : children,
      props.dismissible &&
        h.button
          .attrs({ type: 'button', 'aria-label': props.dismissLabel ?? 'Dismiss' })
          .on('click', () => props.onDismiss)
          .class(
            cn(
              'absolute right-2 top-2 z-30 flex h-7 w-7 items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer outline-none transition-colors duration-80 motion-reduce:transition-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
              props.image ? 'bg-card/70 backdrop-blur-sm hover:bg-card' : 'hover:bg-hover',
              (props.dismissOnHover ?? true) &&
                'pointer-events-none opacity-0 transition-opacity duration-80 group-hover/card:pointer-events-auto group-hover/card:opacity-100 group-focus-within/card:pointer-events-auto group-focus-within/card:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100',
              shape.button,
            ),
          )
          .children(
            h.svg
              .attrs({
                width: compact ? '13' : '15',
                height: compact ? '13' : '15',
                viewBox: '0 0 24 24',
                fill: 'none',
                stroke: 'currentColor',
                'stroke-width': '1.5',
                'aria-hidden': 'true',
              })
              .children(h.path.attrs({ d: 'M18 6 6 18M6 6l12 12', 'stroke-linecap': 'round' })),
          ),
    )
}
export interface CardGroupProps<Msg, R = never> extends Presentation {
  readonly orientation?: CardOrientation
  readonly columns?: number
  readonly border?: 'none' | 'outlined'
  readonly separated?: boolean
  readonly selectedIndex?: number
  readonly activeIndex?: number | null
  readonly fluidHover?: boolean
  readonly reducedMotion?: 'user' | 'always' | 'never'
  readonly count: number
  readonly className?: string
  readonly children: (context: CardGroupContext) => View.Children<Msg, R>
}
export function CardGroup<Msg, R = never>(h: Html.H<Msg>, props: CardGroupProps<Msg, R>) {
  const { shape, size } = resolvePresentation(props)
  const columns = Math.max(1, Math.floor(props.columns ?? 1))
  const separated = props.separated ?? false
  const outlined = props.border === 'outlined'
  const orientation = props.orientation ?? 'card'
  const root = h.div.attrs({
    'data-slot': 'card-group',
    'data-orientation': orientation,
    'data-fluid-hover-root': props.fluidHover === false ? undefined : '',
  })
  return (
    props.fluidHover === false
      ? root
      : root.onMount(ObserveFluidHover({ reducedMotion: props.reducedMotion ?? 'user' }))
  )

    .class(
      cn(
        'relative grid',
        outlined && !separated && cn('border border-border/60 overflow-hidden', shape.container),
        separated ? 'gap-2' : 'gap-0',
        props.className,
      ),
    )
    .style({ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` })
    .children(
      props.fluidHover !== false &&
        h.div
          .attrs({ 'data-slot': 'fluid-hover-highlight', 'aria-hidden': 'true' })
          .class(cn(fluidHoverClasses, 'z-0', shape.container)),
      props.children({
        shape: shape.variant,
        size: size.variant,
        surface: props.surface ?? 1,
        orientation,
        columns,
        count: props.count,
        separated,
        outlined,
        activeIndex: props.activeIndex ?? null,
        selectedIndex: props.selectedIndex ?? -1,
      }),
    )
}
