/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { Component, Mount } from '@effect/ui'
import { Effect, Schema } from 'effect'

export const ObserveQuestionNavigation = Mount.make(
  'Fluid.AskUserQuestions/Navigation',
  { args: { restore: Schema.Boolean } },
  (root: HTMLElement, { restore }) =>
    Effect.gen(function* () {
      const view = root.ownerDocument.defaultView
      if (!view) return Component.noop
      const choices = () =>
        Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-question-option]'))
      const onKey = (event: KeyboardEvent) => {
        if (
          event.defaultPrevented ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          event.isComposing ||
          !(event.target instanceof view.HTMLButtonElement)
        )
          return
        const rows = choices()
        const currentIndex = rows.indexOf(event.target)
        if (currentIndex === -1) return
        if (/^[1-9]$/.test(event.key)) {
          const choice = rows[Number(event.key) - 1]
          if (!choice) return
          event.preventDefault()
          choice.focus()
          choice.click()
          return
        }
        const index =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? rows.length - 1
              : event.key === 'ArrowDown' || event.key === 'ArrowRight'
                ? (currentIndex + 1) % rows.length
                : event.key === 'ArrowUp' || event.key === 'ArrowLeft'
                  ? (currentIndex + rows.length - 1) % rows.length
                  : undefined
        if (index === undefined) return
        event.preventDefault()
        const target = rows[index]
        if (target !== undefined) {
          for (const row of rows) row.tabIndex = row === target ? 0 : -1
          target.focus()
        }
      }
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          root.addEventListener('keydown', onKey)
          const active = root.ownerDocument.activeElement
          if (
            restore &&
            (active === root.ownerDocument.body || root.closest('section')?.contains(active))
          )
            root
              .querySelector<HTMLElement>(
                'button[data-question-option][tabindex="0"], textarea, input',
              )
              ?.focus()
        }),
        () => Effect.sync(() => root.removeEventListener('keydown', onKey)),
      )
      return Component.noop
    }),
)
