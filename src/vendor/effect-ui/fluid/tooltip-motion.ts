/* @license Adapted from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { Component, Mount } from '@effect/ui'
import { Effect, Schema } from 'effect'
import { generateLinearEasing, spring } from 'motion-dom-effect-ui-fluid'

const followAxis = Schema.Literals(['x', 'y'])
export const FollowTooltipPointer = Mount.make(
  'FluidTooltip/FollowPointer',
  { args: { axis: followAxis } },
  (root: HTMLElement, { axis }) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const view = root.ownerDocument.defaultView
        if (!view) return () => undefined
        let frame = 0
        let current: { trigger: Element; pointer: number } | undefined
        const property = '--fluid-tooltip-follow'
        const flush = () => {
          frame = 0
          if (!current) return
          const rect = current.trigger.getBoundingClientRect()
          const center = axis === 'x' ? rect.x + rect.width / 2 : rect.y + rect.height / 2
          root.style.setProperty(property, `${current.pointer - center}px`)
        }
        const move = (event: PointerEvent) => {
          if (event.pointerType === 'touch' || !(event.target instanceof view.Element)) return
          const trigger = event.target.closest('[data-tooltip-trigger]')
          if (!trigger || !root.contains(trigger)) return
          current = { trigger, pointer: axis === 'x' ? event.clientX : event.clientY }
          if (frame === 0) frame = view.requestAnimationFrame(flush)
        }
        const reset = (event: FocusEvent) => {
          if (!(event.target instanceof view.Element) || !event.target.matches(':focus-visible'))
            return
          current = undefined
          root.style.removeProperty(property)
        }
        root.addEventListener('pointermove', move, { passive: true })
        root.addEventListener('focusin', reset)
        return () => {
          view.cancelAnimationFrame(frame)
          root.removeEventListener('pointermove', move)
          root.removeEventListener('focusin', reset)
          root.style.removeProperty(property)
        }
      }),
      (dispose) => Effect.sync(dispose),
    ).pipe(Effect.as(Component.noop)),
)

const fast = spring({ keyframes: [0, 1], duration: 80, bounce: 0 })
const easing = generateLinearEasing((progress) => fast.next(progress * 80).value, 80)

interface Bubble {
  readonly popup: HTMLElement
  readonly shape: HTMLElement
  readonly rect: DOMRect
  readonly label: HTMLElement | null
}

export const GlideTooltipGroup = Mount.make(
  'FluidTooltip/GlideGroup',
  { args: {} },
  (group: HTMLElement) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const view = group.ownerDocument.defaultView
        if (!view) return () => undefined
        const reduced = view.matchMedia('(prefers-reduced-motion: reduce)')
        const active = () =>
          Array.from(
            group.querySelectorAll<HTMLElement>('[data-fluid-group-tooltip][data-open]'),
          ).find((tip) => tip.closest('[data-fluid-tooltip-group]') === group)
        let frame = 0
        let previous: Bubble | undefined
        let lastExit = Number.NEGATIVE_INFINITY
        let pendingFrames = 0
        let animations: Animation[] = []
        let previousContent: HTMLElement | undefined
        const cancel = () => {
          animations.forEach((animation) => animation.cancel())
          animations = []
          previousContent?.replaceChildren()
          previousContent = undefined
        }
        const update = () => {
          frame = 0
          const popup = active()
          const now = view.performance.now()
          if (!popup) {
            if (lastExit === Number.NEGATIVE_INFINITY) lastExit = now
            return
          }
          const shape = popup.querySelector<HTMLElement>('[data-fluid-tooltip-shape]')
          if (!shape) return
          const rect = popup.getBoundingClientRect()
          if ((rect.width === 0 || rect.height === 0) && pendingFrames < 3) {
            pendingFrames++
            frame = view.requestAnimationFrame(update)
            return
          }
          if (rect.width === 0 || rect.height === 0) return
          const label = popup.querySelector<HTMLElement>('[data-fluid-tooltip-content]')
          const from = previous
          const recent = lastExit === Number.NEGATIVE_INFINITY || now - lastExit <= 160
          previous = { popup, shape, rect, label }
          lastExit = Number.NEGATIVE_INFINITY
          if (!from || from.popup === popup || !recent || reduced.matches) return
          const rendered = from.shape.getBoundingClientRect()
          const old = rendered.width === 0 || rendered.height === 0 ? from.rect : rendered
          const scale = rect.width / popup.offsetWidth || 1
          const x = (old.left + old.right - rect.left - rect.right) / 2 / scale
          const y = (old.top + old.bottom - rect.top - rect.bottom) / 2 / scale
          cancel()
          animations.push(
            shape.animate(
              [
                {
                  left: `${(old.left - rect.left) / scale}px`,
                  right: `${(rect.right - old.right) / scale}px`,
                  top: `${(old.top - rect.top) / scale}px`,
                  bottom: `${(rect.bottom - old.bottom) / scale}px`,
                },
                { left: '0px', right: '0px', top: '0px', bottom: '0px' },
              ],
              { duration: 80, easing },
            ),
          )
          const ghost = popup.querySelector<HTMLElement>('[data-fluid-tooltip-ghost]')
          if (ghost && from.label) {
            const clone = from.label.cloneNode(true)
            if (clone instanceof view.HTMLElement) {
              clone.inert = true
              clone.removeAttribute('id')
              for (const element of clone.querySelectorAll('[id]')) element.removeAttribute('id')
              ghost.append(clone)
              previousContent = ghost
              const exit = ghost.animate(
                [
                  { translate: `${x}px ${y}px`, opacity: 1 },
                  { translate: '0px 0px', opacity: 0 },
                ],
                { duration: 60, easing },
              )
              exit.onfinish = () => {
                if (previousContent === ghost) {
                  ghost.replaceChildren()
                  previousContent = undefined
                }
              }
              animations.push(exit)
            }
          }
          if (label)
            animations.push(
              label.animate(
                [
                  { translate: `${x}px ${y}px`, opacity: 0 },
                  { translate: '0px 0px', opacity: 1 },
                ],
                { duration: 80, easing },
              ),
            )
        }
        const schedule = () => {
          pendingFrames = 0
          if (frame === 0) frame = view.requestAnimationFrame(update)
        }
        const observed = new view.MutationObserver((changes) => {
          if (
            changes.some(
              ({ target }) =>
                !(target instanceof view.Element) || !target.closest('[data-fluid-tooltip-ghost]'),
            )
          )
            schedule()
        })
        observed.observe(group, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['data-open', 'hidden'],
        })
        reduced.addEventListener('change', cancel)
        schedule()
        return () => {
          observed.disconnect()
          reduced.removeEventListener('change', cancel)
          view.cancelAnimationFrame(frame)
          cancel()
        }
      }),
      (dispose) => Effect.sync(dispose),
    ).pipe(Effect.as(Component.noop)),
)
