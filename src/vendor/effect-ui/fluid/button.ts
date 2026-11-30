/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Button as NativeButton } from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import type { View } from '@effect/ui'
import {
  buttonVariants,
  bgVariants,
  activeBgVariants,
  loadingBgVariants,
  type ButtonSize,
} from './lib/button-variants.js'
import { shapeMap, type ShapeVariant } from './lib/shape.js'
import { cn } from './lib/utils.js'
import { buttonShortcut, shortcutAria } from './button-shortcut.js'

export interface ButtonProps<Msg, R = never> {
  readonly children?: View.Children<Msg, R>
  readonly leadingIcon?: View.Content<Msg, R>
  /** Display-only key caps; callers own shortcut event handling. Hidden for icon-only buttons. */
  readonly shortcut?: string | ReadonlyArray<string>
  readonly trailingIcon?: View.Content<Msg, R>
  readonly variant?: keyof typeof bgVariants
  readonly buttonSize?: ButtonSize
  readonly shape?: ShapeVariant
  readonly type?: 'button' | 'submit' | 'reset'
  readonly disabled?: boolean
  readonly loading?: boolean
  readonly active?: boolean
  readonly popupExpanded?: boolean
  readonly className?: string
  readonly ariaLabel?: string
  readonly onPress?: NoInfer<Msg>
}

function buttonPresentation<Msg, R>(h: Html.H<Msg>, props: ButtonProps<Msg, R>) {
  const variant = props.variant ?? 'primary'
  const inputSize = props.buttonSize ?? 'default'
  const size =
    inputSize === 'sm'
      ? 'compact'
      : inputSize === 'md' || inputSize === 'lg'
        ? 'default'
        : inputSize === 'icon-sm'
          ? 'icon-compact'
          : inputSize === 'icon-lg'
            ? 'icon'
            : inputSize
  const iconOnly = size === 'icon' || size === 'icon-compact' || size === 'icon-toolbar'
  const shortcut = iconOnly || !props.shortcut?.length ? undefined : props.shortcut
  const spinnerSize =
    size === 'compact' || size === 'icon-compact' || size === 'icon-toolbar' ? '14' : '16'
  const content = iconOnly
    ? [
        h.span
          .class(
            '[&_svg]:stroke-[1.5] [&_svg]:transition-[stroke-width] [&_svg]:duration-80 group-hover:[&_svg]:stroke-[2]',
          )
          .children(
            props.children?.length ? props.children : (props.leadingIcon ?? props.trailingIcon),
          ),
      ]
    : [
        props.leadingIcon &&
          h.span
            .class(
              '[&_svg]:stroke-[1.5] [&_svg]:transition-[stroke-width] [&_svg]:duration-80 group-hover:[&_svg]:stroke-[2]',
            )
            .children(props.leadingIcon),
        h.span.class('[text-box:trim-both_cap_alphabetic]').children(props.children),
        props.trailingIcon &&
          h.span
            .class(
              '[&_svg]:stroke-[1.5] [&_svg]:transition-[stroke-width] [&_svg]:duration-80 group-hover:[&_svg]:stroke-[2]',
            )
            .children(props.trailingIcon),
        shortcut && buttonShortcut(h, shortcut, variant === 'primary'),
      ]
  const background =
    props.active || props.popupExpanded
      ? activeBgVariants[variant]
      : props.loading
        ? loadingBgVariants[variant]
        : bgVariants[variant]
  return {
    shortcut: shortcutAria(shortcut),
    classes: cn(
      buttonVariants({
        variant,
        size,
        iconLeft: !iconOnly && Boolean(props.leadingIcon),
        iconRight: !iconOnly && Boolean(props.trailingIcon || shortcut),
      }),
      shapeMap[props.shape ?? 'rounded'].button,
      props.className,
    ),
    children: [
      h.span
        .attr('aria-hidden', 'true')
        .class(
          cn(
            'absolute inset-px rounded-[inherit] transition-[box-shadow,background-color] [transition-duration:180ms,80ms] [transition-timing-function:cubic-bezier(0.23,1,0.32,1),ease] group-active:[transition-duration:80ms,80ms]',
            background,
          ),
        ),
      h.span.class('relative inline-flex items-center justify-center gap-[inherit]').children(
        props.loading
          ? h.span
              .class('flex items-center justify-center gap-[inherit] opacity-0')
              .children(content)
          : content,
        props.loading &&
          h.span
            .attr('aria-hidden', 'true')
            .class('absolute inset-0 flex items-center justify-center')
            .children(
              h.svg
                .attrs({
                  width: spinnerSize,
                  height: spinnerSize,
                  viewBox: '0 0 16 16',
                  fill: 'none',
                })
                .children(
                  h.g
                    .class(
                      'origin-center [transform-box:fill-box] animate-[spinner-turn_1s_cubic-bezier(0.65,0,0.35,1)_infinite] motion-reduce:[animation-duration:2s]',
                    )
                    .children(
                      h.circle
                        .attrs({
                          cx: '8',
                          cy: '8',
                          r: '6.25',
                          stroke: 'currentColor',
                          'stroke-width': '1.5',
                          'stroke-linecap': 'round',
                          pathLength: '100',
                          transform: 'rotate(-90 8 8)',
                        })
                        .class(
                          'animate-[spinner-breathe_1s_cubic-bezier(0.65,0,0.35,1)_infinite] motion-reduce:[animation-duration:2s]',
                        ),
                    ),
                ),
            ),
      ),
    ],
  }
}

/** Passive: native keyboard activation, no instance key, resource or private model. */
export function Button<Msg, R = never>(h: Html.H<Msg>, props: ButtonProps<Msg, R> = {}) {
  const { classes, children, shortcut } = buttonPresentation(h, props)
  return NativeButton(h, {
    props: { disabled: props.disabled === true || props.loading === true, type: props.type },
    onPress: props.onPress,
  })
    .class(classes)
    .attrs({
      'aria-label': props.ariaLabel,
      'aria-busy': props.loading ? 'true' : undefined,
      'aria-keyshortcuts': shortcut,
    })
    .children(children)
}

export interface LinkButtonProps<Msg, R = never> extends Omit<
  ButtonProps<Msg, R>,
  'onPress' | 'disabled' | 'loading' | 'popupExpanded' | 'type'
> {
  readonly href: string
}

/** Button presentation with native anchor navigation, including before hydration. */
export function LinkButton<Msg, R = never>(h: Html.H<Msg>, props: LinkButtonProps<Msg, R>) {
  const { classes, children, shortcut } = buttonPresentation(h, props)
  return h.a
    .attrs({ href: props.href, 'aria-label': props.ariaLabel, 'aria-keyshortcuts': shortcut })
    .class(classes)
    .children(children)
}

export { buttonVariants }
export type { ButtonSize }
