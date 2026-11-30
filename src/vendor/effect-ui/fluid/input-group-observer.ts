/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import { Component, Mount } from '@effect/ui'
import { Effect, Schema, Stream } from 'effect'

/** Hover is presentation only. Pointer geometry reads happen on demand after scrolling/resizing. */
export const ObserveInputGroup = Mount.make(
  'FluidInputGroup/Hover',
  {
    args: { mode: Schema.Literals(['fluid', 'standard']) },
  },
  (root: HTMLDivElement, initial, changes) =>
    Effect.gen(function* () {
      let mode = initial.mode
      const clear = () =>
        root
          .querySelectorAll('[data-fluid-hover-active]')
          .forEach((node) => node.removeAttribute('data-fluid-hover-active'))
      const move = (event: PointerEvent) => {
        clear()
        if (event.pointerType === 'touch') return
        const fields = [...root.querySelectorAll<HTMLElement>('[data-slot=input-field]')]
        const field = fields.find((node) => {
          if (node.hasAttribute('data-disabled')) return false
          if (mode === 'standard') return event.composedPath().includes(node)
          const rect = node.getBoundingClientRect()
          return event.clientY >= rect.top && event.clientY <= rect.bottom
        })
        field?.setAttribute('data-fluid-hover-active', '')
      }
      root.addEventListener('pointermove', move)
      root.addEventListener('pointerleave', clear)
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          root.removeEventListener('pointermove', move)
          root.removeEventListener('pointerleave', clear)
          clear()
        }),
      )
      yield* Stream.runForEach(changes, (next) =>
        Effect.sync(() => {
          mode = next.mode
          clear()
        }),
      ).pipe(Effect.forkScoped)
      return Component.noop
    }),
)

/** The whole visual container focuses its input, while label activation remains native. */
export const FocusInputField = Mount.make(
  'FluidInputGroup/Focus',
  { args: {} },
  (root: HTMLDivElement) =>
    Effect.gen(function* () {
      const input = root.querySelector<HTMLInputElement>('input')
      const container = root.querySelector('[data-slot=input-container]')
      if (!input || !container) return Component.noop
      const down = (event: Event) => {
        if (event.target !== input && !input.disabled) {
          event.preventDefault()
          input.focus()
        }
      }
      container.addEventListener('mousedown', down)
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => container.removeEventListener('mousedown', down)),
      )
      return Component.noop
    }),
)
