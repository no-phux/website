/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { Component, Mount } from '@effect/ui'
import { Effect, Schema, Stream } from 'effect'
import { generateLinearEasing, spring } from 'motion-dom-effect-ui-fluid'

const travel = (duration: number) => {
  const curve = spring({ keyframes: [0, 1], duration, bounce: 0 })
  return generateLinearEasing((progress) => curve.next(duration * progress).value, duration)
}
const fast = travel(80)
const moderate = travel(160)
const rowSelector = '[data-slot=fluid-radio-item]'

export const ObserveRadioGroupMotion = Mount.make(
  'FluidRadioGroup/SharedIndicators',
  { args: { reducedMotion: Schema.Literals(['user', 'always', 'never']) } },
  (selectionPlane: HTMLElement, initial, changes) =>
    Effect.gen(function* () {
      const document = selectionPlane.ownerDocument
      const view = document.defaultView
      const root = selectionPlane.parentElement
      if (!view || !root) return Component.noop
      const media = view.matchMedia('(prefers-reduced-motion: reduce)')
      let policy = initial.reducedMotion
      const reduced = () => policy === 'always' || (policy === 'user' && media.matches)
      const indicator = (name: 'selection' | 'focus', inset: number, duration: number) => {
        const plane =
          name === 'selection'
            ? selectionPlane
            : root.querySelector<HTMLElement>(':scope > [data-radio-focus]')
        let previous: Element | null = null
        let animation: Animation | undefined
        let latest: string | undefined
        const hide = () => {
          if (!plane || previous === null) return
          animation?.cancel()
          previous = null
          plane.style.opacity = '0'
          if (!reduced() && name === 'focus')
            animation = plane.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 60 })
        }
        return {
          place(row: Element | null, immediate = false) {
            if (!plane) return
            if (!row) {
              hide()
              return
            }
            const parent = root.getBoundingClientRect()
            const target = row.getBoundingClientRect()
            const end = {
              transform: `translate3d(${target.left - parent.left - inset}px,${target.top - parent.top - inset}px,0)`,
              width: `${target.width + inset * 2}px`,
              height: `${target.height + inset * 2}px`,
            }
            const signature = end.transform + end.width + end.height
            if (!immediate && previous === row && latest === signature) return
            const move = previous !== null && previous !== row && !immediate && !reduced()
            const rendered = move ? view.getComputedStyle(plane) : undefined
            const start = rendered
              ? { transform: rendered.transform, width: rendered.width, height: rendered.height }
              : undefined
            animation?.cancel()
            Object.assign(plane.style, end, { opacity: '1' })
            if (start)
              animation = plane.animate([start, end], {
                duration,
                easing: name === 'focus' ? fast : moderate,
              })
            previous = row
            latest = signature
          },
          release() {
            animation?.cancel()
            plane?.removeAttribute('style')
          },
        }
      }
      const selection = indicator('selection', 0, 160)
      const focus = indicator('focus', 2, 80)
      const selectedRow = () => root.querySelector(':scope > ' + rowSelector + '[data-checked]')
      const radio = (target: EventTarget | null) =>
        target instanceof view.HTMLInputElement && target.type === 'radio' && root.contains(target)
          ? target
          : null
      let keyboardFocused = false
      const focusedRow = (target: EventTarget | null) => {
        const control = radio(target)
        return control && (keyboardFocused || control.matches(':focus-visible'))
          ? control.closest(rowSelector)
          : null
      }
      const refresh = (immediate = false) => {
        selection.place(selectedRow(), immediate)
        focus.place(focusedRow(document.activeElement), immediate)
      }
      const focused = (event: FocusEvent) => {
        if (event.type === 'focusin') focus.place(focusedRow(event.target))
        else if (radio(event.relatedTarget) === null) {
          keyboardFocused = false
          focus.place(null)
        }
      }
      const pointerDown = () => {
        keyboardFocused = false
        focus.place(null)
      }
      const navigation = (event: KeyboardEvent) => {
        const control = radio(event.target)
        if (!control || event.altKey || event.ctrlKey || event.metaKey) return
        if (event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End') {
          // WebKit does not mark the new radio focus-visible during native arrow selection.
          keyboardFocused = true
          focus.place(focusedRow(control))
        }
        if (
          event.defaultPrevented ||
          (event.key !== 'Home' && event.key !== 'End') ||
          control.getAttribute('aria-readonly') === 'true'
        )
          return
        const radios = Array.from(
          root.querySelectorAll<HTMLInputElement>('[data-slot=radio]:not(:disabled)'),
        )
        const next = event.key === 'Home' ? radios[0] : radios.at(-1)
        if (!next) return
        event.preventDefault()
        next.focus()
        next.click()
      }
      const preference = () => refresh(true)
      const resize = new view.ResizeObserver(() => refresh())
      const mutation = new view.MutationObserver(() => refresh())

      yield* Effect.acquireRelease(
        Effect.sync(() => {
          resize.observe(root)
          mutation.observe(root, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ['data-checked'],
          })
          root.addEventListener('focusin', focused)
          root.addEventListener('focusout', focused)
          root.addEventListener('keydown', navigation)
          root.addEventListener('pointerdown', pointerDown)
          media.addEventListener('change', preference)
          refresh(true)
          root.setAttribute('data-radio-enhanced', '')
        }),
        () =>
          Effect.sync(() => {
            resize.disconnect()
            mutation.disconnect()
            root.removeEventListener('focusin', focused)
            root.removeEventListener('focusout', focused)
            root.removeEventListener('keydown', navigation)
            root.removeEventListener('pointerdown', pointerDown)
            media.removeEventListener('change', preference)
            root.removeAttribute('data-radio-enhanced')
            selection.release()
            focus.release()
          }),
      )
      yield* Stream.runForEach(changes, (next) =>
        Effect.sync(() => {
          policy = next.reducedMotion
          refresh(true)
        }),
      )
      return Component.noop
    }),
)
