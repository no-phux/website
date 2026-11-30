/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Dialog as NativeDialog } from '@effect/ui-kit'
import type { DialogProps as NativeDialogProps, DialogEvents } from '@effect/ui-kit/Dialog'
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import { shapeMap, type ShapeVariant } from './lib/shape.js'
import { cn } from './lib/utils.js'
import { typeClass, type TypeScaleVariant } from './lib/type-scale.js'
import { fontWeights } from './lib/font-weight.js'
import { Button, type ButtonProps } from './button.js'
import { MakeModalBackgroundInert } from './modal-background.js'

export { DialogEvents } from '@effect/ui-kit/Dialog'
export { MakeModalBackgroundInert } from './modal-background.js'
export type DialogParts = Parameters<Parameters<typeof NativeDialog>[1]['view']>[0]
export interface DialogPresentation {
  readonly size?: 'sm' | 'lg' | 'xl'
  readonly density?: TypeScaleVariant
  readonly shape?: ShapeVariant
  readonly surface?: number
  readonly position?: 'center' | 'top'
  readonly className?: string
  readonly contentClassName?: string
  readonly headerClassName?: string
  readonly reducedMotion?: 'user' | 'always' | 'never'
}
export type DialogOptions<Msg, R = never> = View.Child.Options<
  NativeDialogProps,
  DialogEvents,
  NoInfer<Msg>
> &
  DialogPresentation & {
    readonly title: string
    readonly description?: string
    readonly trigger?: View.Input<Msg, R>
    readonly triggerButton?: Omit<ButtonProps<Msg, R>, 'onPress'>
    readonly content: (parts: DialogParts) => View.Input<Msg, R>
    readonly footer?: (parts: DialogParts) => View.Input<Msg, R>
    readonly showCloseButton?: boolean
  }

/** Controlled popup. Store RequestedOpen/RequestedClose in the parent; ignoring a request refuses it. */
export function Dialog<Msg, R = never>(h: Html.H<Msg>, options: DialogOptions<Msg, R>) {
  const surface = Math.round(Math.max(1, Math.min(8, (options.surface ?? 1) + 4)))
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
  const compact = options.density === 'compact'
  const position = options.position ?? 'center'
  const size = options.size ?? 'sm'
  const modal = options.props.topLayer !== false && (options.props.modal ?? true) === true
  const motion =
    options.reducedMotion === 'always'
      ? 'transition-none'
      : cn(
          'transition-[opacity,scale] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]',
          options.reducedMotion !== 'never' && 'motion-reduce:transition-none',
        )
  const closeIcon = h.svg
    .attrs({
      width: '16',
      height: '16',
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'aria-hidden': 'true',
    })
    .children(h.path.attrs({ d: 'M18 6 6 18M6 6l12 12', 'stroke-linecap': 'round' }))
  return NativeDialog(h, {
    ...options,
    view: (parts) =>
      h.div.class(options.className ?? '').children(
        (options.trigger !== undefined || options.triggerButton !== undefined) &&
          parts.trigger(
            Button(h, {
              variant: 'secondary',
              buttonSize: compact ? 'compact' : 'default',
              shape: options.shape ?? 'rounded',
              children: [h.span.children(options.trigger)],
              ...options.triggerButton,
            }),
          ),
        parts
          .portal(modal && parts.open ? h.dialog.onMount(MakeModalBackgroundInert({})) : h.dialog)
          ?.attr('data-fluid-dialog', '')
          .children(
            parts
              .backdrop(h.div)
              ?.class(
                cn(
                  options.props.topLayer === false ? 'absolute' : 'fixed',
                  'inset-0 z-[var(--z-overlay,40)] bg-black/40 dark:bg-black/80',
                  motion,
                  'data-starting-style:opacity-0 data-ending-style:opacity-0',
                ),
              ),
            parts
              .popup(h.div)
              .attr('data-fluid-dialog-panel', '')
              .class(
                cn(
                  options.props.topLayer === false ? 'absolute' : 'fixed',
                  'left-1/2 z-[var(--z-modal,50)] w-[calc(100%-2rem)] -translate-x-1/2 p-6 text-foreground focus:outline-none',
                  position === 'top' ? 'top-[12dvh]' : 'top-1/2 -translate-y-1/2',
                  size === 'sm' && (compact ? 'max-w-[360px]' : 'max-w-[400px]'),
                  size === 'lg' && (compact ? 'max-w-[480px]' : 'max-w-[540px]'),
                  size === 'xl' && (compact ? 'max-w-[800px]' : 'max-w-[880px]'),
                  surfaces[surface],
                  shapeMap[options.shape ?? 'rounded'].container,
                  motion,
                  'data-starting-style:opacity-0 data-starting-style:scale-[0.97] data-ending-style:opacity-0 data-ending-style:scale-[0.97]',
                  options.contentClassName,
                ),
              )
              .children(
                h.div.class(cn('flex flex-col gap-1.5 mb-4', options.headerClassName)).children(
                  parts
                    .title(h.h2)
                    .attr('data-fluid-dialog-title', '')
                    .class(cn(typeClass('title', options.density), 'text-foreground'))
                    .style({ fontVariationSettings: fontWeights.semibold })
                    .children(options.title),
                  options.description !== undefined &&
                    parts
                      .description(h.p)
                      .attr('data-fluid-dialog-description', '')
                      .class(cn(typeClass('body', options.density), 'text-muted-foreground'))
                      .children(options.description),
                ),
                options.content(parts),
                options.footer !== undefined &&
                  h.div.class('flex justify-end gap-2 mt-6').children(options.footer(parts)),
                options.showCloseButton !== false &&
                  parts
                    .close(
                      Button(h, {
                        variant: 'ghost',
                        buttonSize: 'icon-compact',
                        shape: options.shape ?? 'rounded',
                        ariaLabel: 'Close',
                        className: 'absolute right-3 top-3',
                        children: [closeIcon],
                      }),
                    )
                    .attr('data-fluid-dialog-close', ''),
              ),
          ),
      ),
  })
}
