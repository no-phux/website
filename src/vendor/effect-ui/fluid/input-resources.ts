/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { Component, Mount } from '@effect/ui'
import { Effect } from 'effect'

export const BindInputStepper = Mount.make('FluidInput/Stepper', {}, (wrapper: HTMLSpanElement) =>
  Effect.gen(function* () {
    const input = wrapper.querySelector('input')
    const view = wrapper.ownerDocument.defaultView
    if (input === null || view === null) return Component.noop
    const getButton = (target: EventTarget | null) =>
      target instanceof view.Element
        ? target.closest<HTMLButtonElement>('button[data-input-step]')
        : null
    const keepFocus = (event: MouseEvent) => {
      if (getButton(event.target) !== null) event.preventDefault()
    }
    const step = (event: MouseEvent) => {
      const button = getButton(event.target)
      if (button === null || button.disabled || input.disabled || input.readOnly) return
      const direction = button.dataset.inputStep === 'down' ? -1 : 1
      if (input.step === 'any') {
        const min = input.min === '' ? -Infinity : Number(input.min)
        const max = input.max === '' ? Infinity : Number(input.max)
        const base = input.value === '' ? 0 : input.valueAsNumber
        input.value = String(Math.min(max, Math.max(min, base + direction)))
      } else if (direction > 0) input.stepUp()
      else input.stepDown()
      input.dispatchEvent(new view.Event('input', { bubbles: true }))
    }
    wrapper.addEventListener('mousedown', keepFocus)
    wrapper.addEventListener('click', step)
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        wrapper.removeEventListener('mousedown', keepFocus)
        wrapper.removeEventListener('click', step)
      }),
    )
    return Component.noop
  }),
)

export const ObserveInputFiles = Mount.make('FluidInput/Files', {}, (input: HTMLInputElement) =>
  Effect.gen(function* () {
    const form = input.form
    const view = input.ownerDocument.defaultView
    if (view === null) return Component.noop
    const paint = () => input.toggleAttribute('data-has-file', Boolean(input.files?.length))
    let frame = 0
    const reset = () => {
      view.cancelAnimationFrame(frame)
      frame = view.requestAnimationFrame(paint)
    }
    paint()
    input.addEventListener('change', paint)
    form?.addEventListener('reset', reset)
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => {
        view.cancelAnimationFrame(frame)
        input.removeEventListener('change', paint)
        form?.removeEventListener('reset', reset)
      }),
    )
    return Component.noop
  }),
)
