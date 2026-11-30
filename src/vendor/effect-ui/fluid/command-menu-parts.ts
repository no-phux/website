/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import type { Html } from '@effect/ui/html'
import type { CommandMenuItem } from './command-menu.js'
import { formatShortcut } from './command-menu-shortcuts.js'
import { sizeMap, type SizeVariant } from './lib/size.js'
import { cn } from './lib/utils.js'
export interface CommandMenuHint {
  readonly label: string
  readonly keys: string | ReadonlyArray<string>
}
export function CommandMenuShortcut<Msg>(
  h: Html.H<Msg>,
  options: {
    readonly keys: string | ReadonlyArray<string>
    readonly mac?: boolean
    readonly className?: string
  },
) {
  const keys = (typeof options.keys === 'string' ? [options.keys] : options.keys).flatMap((key) =>
    formatShortcut(key, options.mac ?? false),
  )
  return h.span
    .attr('data-slot', 'command-menu-shortcut')
    .class(cn('ml-auto inline-flex shrink-0 items-center gap-0.5 align-middle', options.className))
    .children(
      keys.map((key) =>
        h.kbd
          .class(
            cn(
              'inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-[2px] bg-foreground/[0.08] px-1 font-mono text-[length:var(--fs-micro,11px)] leading-none text-muted-foreground',
              !/[a-z0-9]/i.test(key) && 'font-sans',
            ),
          )
          .children(key),
      ),
    )
}
export function CommandMenuFooter<Msg>(
  h: Html.H<Msg>,
  options: {
    readonly size?: SizeVariant
    readonly mac?: boolean
    readonly inDialog?: boolean
    readonly withTabs?: boolean
    readonly activeItem?: CommandMenuItem | undefined
    readonly hints?: ReadonlyArray<CommandMenuHint>
  },
) {
  const compact = options.size === 'compact'
  const hints = options.hints ?? [
    { label: 'Select', keys: ['up', 'down'] },
    ...(options.withTabs ? [{ label: 'Tabs', keys: ['left', 'right'] }] : []),
    ...(options.inDialog ? [{ label: 'Close', keys: 'esc' }] : []),
  ]
  return h.div
    .attr('data-slot', 'command-menu-footer')
    .class(
      cn(
        'flex shrink-0 items-center overflow-hidden text-muted-foreground',
        compact ? 'h-8 gap-3 px-3' : 'h-10 gap-4 px-4',
        sizeMap[options.size ?? 'default'].type.caption,
      ),
    )
    .children(
      hints.map((hint) =>
        h.span.class('flex shrink-0 items-center gap-1.5').children(
          h.span.children(hint.label),
          CommandMenuShortcut(h, {
            keys: hint.keys,
            mac: options.mac ?? false,
            className: 'ml-0',
          }),
        ),
      ),
      options.activeItem &&
        !options.hints &&
        h.span
          .attr('data-slot', 'command-menu-footer-action')
          .class('ml-auto flex min-w-0 items-center gap-1.5 text-foreground')
          .children(
            h.span
              .class('truncate')
              .children(options.activeItem.action ?? options.activeItem.label),
            CommandMenuShortcut(h, { keys: 'enter', mac: options.mac ?? false, className: 'ml-0' }),
          ),
    )
}
