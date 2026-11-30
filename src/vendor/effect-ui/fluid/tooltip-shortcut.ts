/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import { cn } from './lib/utils.js'
export interface TooltipShortcutProps {
  readonly children: string | ReadonlyArray<string>
  readonly className?: string
}
/** Arrays preserve a key name such as Page Up; strings split modifier glyphs. */
export function TooltipShortcut<Msg>(h: Html.H<Msg>, props: TooltipShortcutProps) {
  const keys =
    typeof props.children === 'string'
      ? (props.children.match(/[⌘⇧⌥⌃]|[^⌘⇧⌥⌃+\s]+|\+$/g) ?? [])
      : props.children
  return h.span
    .class(cn('inline-flex shrink-0 items-center gap-0.5 -my-[5px]', props.className))
    .children(
      keys.map((key) =>
        h.kbd
          .class(
            cn(
              'inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-[2px] px-1 font-mono text-[length:var(--fs-micro,11px)] leading-none bg-background/15 text-background',
              !/[a-z0-9]/i.test(key) && 'font-sans',
            ),
          )
          .children(key),
      ),
    )
}
