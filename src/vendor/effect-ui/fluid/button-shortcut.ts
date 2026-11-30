/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import { cn } from './lib/utils.js'

const keyNames: Readonly<Record<string, string>> = {
  '⌘': 'Meta',
  Cmd: 'Meta',
  '⇧': 'Shift',
  '⌥': 'Alt',
  Option: 'Alt',
  '⌃': 'Control',
  Ctrl: 'Control',
  '↵': 'Enter',
  '⏎': 'Enter',
  Return: 'Enter',
  '⌫': 'Backspace',
  '⎋': 'Escape',
  Esc: 'Escape',
  '↑': 'ArrowUp',
  '↓': 'ArrowDown',
  '←': 'ArrowLeft',
  '→': 'ArrowRight',
  '␣': 'Space',
}
const split = (keys: string | ReadonlyArray<string>) =>
  typeof keys === 'string' ? (keys.match(/[⌘⇧⌥⌃]|[^⌘⇧⌥⌃+\s]+|\+$/g) ?? []) : keys
export const shortcutAria = (keys: string | ReadonlyArray<string> | undefined) =>
  keys === undefined || keys.length === 0
    ? undefined
    : split(keys)
        .map((key) => keyNames[key] ?? key)
        .join('+')
export const buttonShortcut = <Msg>(
  h: Html.H<Msg>,
  keys: string | ReadonlyArray<string>,
  inverted: boolean,
) =>
  h.span
    .attr('aria-hidden', 'true')
    .class('inline-flex shrink-0 items-center gap-0.5')
    .children(
      split(keys).map((key) =>
        h.kbd
          .class(
            cn(
              'inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-[2px] px-1 font-mono text-[length:var(--fs-micro,11px)] leading-none',
              inverted
                ? 'bg-background/15 text-background'
                : 'bg-foreground/[0.08] text-muted-foreground',
              !/[a-z0-9]/i.test(key) && 'font-sans',
            ),
          )
          .children(key),
      ),
    )
