/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { Component, Mount } from '@effect/ui'
import { Effect } from 'effect'

export const ObserveCheckboxGroupNavigation = Mount.make(
  'Fluid.CheckboxGroup/Navigation',
  {},
  (root: HTMLElement) =>
    Effect.gen(function* () {
      const view = root.ownerDocument.defaultView
      if (!view) return Component.noop
      const selector =
        ':scope > [data-fluid-hover-root] > [data-fluid-hover-index] input[type=checkbox]:enabled'
      const onKeyDown = (event: KeyboardEvent) => {
        if (
          event.defaultPrevented ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          !['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter'].includes(event.key) ||
          !(event.target instanceof view.HTMLInputElement)
        )
          return
        const rows = Array.from(root.querySelectorAll<HTMLInputElement>(selector))
        const index = rows.indexOf(event.target)
        if (index === -1) return
        event.preventDefault()
        if (event.key === 'Enter') {
          if (!event.repeat && event.target.getAttribute('aria-readonly') !== 'true') {
            event.target.click()
          }
          return
        }
        const end = rows.length - 1
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? end
              : event.key === 'ArrowDown'
                ? index === end
                  ? 0
                  : index + 1
                : index === 0
                  ? end
                  : index - 1
        rows[next]?.focus()
      }
      yield* Effect.acquireRelease(
        Effect.sync(() => root.addEventListener('keydown', onKeyDown)),
        () => Effect.sync(() => root.removeEventListener('keydown', onKeyDown)),
      )
      return Component.noop
    }),
)
