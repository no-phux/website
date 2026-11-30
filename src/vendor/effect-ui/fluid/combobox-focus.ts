import { Component, Mount } from '@effect/ui'
import { Effect } from 'effect'

/** Restores query focus after the native chip-deletion handler advances focus. */
export const ComboboxChipFocus = Mount.make(
  'FluidCombobox/ChipFocus',
  { args: {} },
  (node: HTMLDivElement) =>
    Effect.gen(function* () {
      const view = node.ownerDocument.defaultView
      if (view === null) return Component.noop
      let live = true
      const onKey = (event: KeyboardEvent) => {
        if (event.isComposing || (event.key !== 'Backspace' && event.key !== 'Delete')) return
        if (
          !(event.target instanceof view.Element) ||
          !event.target.closest('[data-combo-chip]') ||
          event.target.closest('[data-disabled]')
        )
          return
        view.queueMicrotask(() => {
          if (live) node.querySelector<HTMLInputElement>('[role=combobox]')?.focus()
        })
      }
      node.addEventListener('keydown', onKey)
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          live = false
          node.removeEventListener('keydown', onKey)
        }),
      )
      return Component.noop
    }),
)
