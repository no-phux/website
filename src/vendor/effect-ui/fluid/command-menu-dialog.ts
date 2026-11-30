/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Dialog as NativeDialog } from '@effect/ui-kit'
import type { DialogProps, DialogEvents } from '@effect/ui-kit/Dialog'
import { Component, Mount, type View } from '@effect/ui'
import { CommandMenuShortcutMount } from './command-menu-shortcut-mount.js'
import type { Html } from '@effect/ui/html'
import { CommandMenu, type CommandMenuOptions } from './command-menu.js'
import { shapeMap } from './lib/shape.js'
import { cn } from './lib/utils.js'
import { Button, type ButtonProps } from './button.js'

export type CommandMenuDialogOptions<Msg, R = never> = View.Child.Options<
  DialogProps,
  DialogEvents,
  NoInfer<Msg>
> & {
  readonly shortcut?: string | null
  readonly shortcutScopeId?: string
  readonly onShortcut?: (open: boolean) => Msg
  readonly title: string
  readonly description?: string
  readonly trigger?: View.Input<Msg, R>
  readonly triggerButton?: Omit<ButtonProps<Msg, R>, 'onPress'>
  readonly menu: CommandMenuOptions<Msg, R>
  readonly panelClassName?: string
}
/** Dialog requests and menu action/query requests are deliberately separate parent mappings. */
export function CommandMenuDialog<Msg, R = never>(
  h: Html.H<Msg>,
  options: CommandMenuDialogOptions<Msg, R>,
) {
  const motion =
    options.menu.reducedMotion === 'always'
      ? 'transition-none'
      : 'transition-[opacity,scale] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none'
  return NativeDialog(h, {
    ...options,
    view: (parts) =>
      h.div
        .class('contents')
        .attrs({
          'data-command-shortcut':
            options.onShortcut === undefined
              ? ''
              : (options.shortcut ?? (options.shortcut === null ? '' : 'mod+k')),
          'data-command-shortcut-scope': options.shortcutScopeId ?? '',
          'data-command-open': String(options.props.open),
        })
        .onMount(
          CommandMenuShortcutMount({}).pipe(
            Mount.map((open) => options.onShortcut?.(open) ?? Component.noop),
          ),
        )
        .children(
          (options.trigger !== undefined || options.triggerButton !== undefined) &&
            parts.trigger(
              Button(h, {
                variant: 'secondary',
                buttonSize: options.menu.size ?? 'default',
                shape: options.menu.shape ?? 'rounded',
                children: [h.span.children(options.trigger)],
                ...options.triggerButton,
              }),
            ),
          parts.portal(h.dialog)?.children(
            parts
              .backdrop(h.div)
              ?.class(
                cn(
                  'fixed inset-0 z-[var(--z-overlay,40)] bg-black/40 dark:bg-black/80 data-starting-style:opacity-0 data-ending-style:opacity-0',
                  motion,
                ),
              ),
            parts
              .popup(h.div)
              .attr('data-fluid-command-dialog', '')
              .class(
                cn(
                  'fixed left-1/2 top-[max(12dvh,calc(50dvh-220px))] z-[var(--z-modal,50)] flex w-[calc(100%-2rem)] -translate-x-1/2 max-h-[min(440px,76dvh)] flex-col overflow-hidden bg-surface-5 shadow-surface-5 text-foreground outline-none data-starting-style:opacity-0 data-starting-style:scale-[0.97] data-ending-style:opacity-0 data-ending-style:scale-[0.97]',
                  options.menu.size === 'compact' ? 'max-w-[480px]' : 'max-w-[540px]',
                  shapeMap[options.menu.shape ?? 'rounded'].container,
                  motion,
                  options.panelClassName,
                ),
              )
              .children(
                parts.title(h.h2).class('sr-only').children(options.title),
                parts
                  .description(h.p)
                  .class('sr-only')
                  .children(options.description ?? 'Search for a command to run.'),
                CommandMenu(h, options.menu),
              ),
          ),
        ),
  })
}
