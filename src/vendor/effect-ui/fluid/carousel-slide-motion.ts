/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { Component, Mount } from '@effect/ui'
import { Effect, Schema, Stream } from 'effect'
import { generateLinearEasing, spring } from 'motion-dom-effect-ui-fluid'

const travel = spring({ keyframes: [0, 1], duration: 160, bounce: 0 })
export const carouselSlideEasing = generateLinearEasing(
  (progress) => travel.next(160 * progress).value,
  160,
)
export const ObserveCarouselSlide = Mount.make(
  'Showcase/CarouselSlide',
  { args: { index: Schema.Natural, direction: Schema.Literals([-1, 1]) } },
  (root: HTMLElement, initial, changes) =>
    Effect.gen(function* () {
      const view = root.ownerDocument.defaultView
      if (!view) return Component.noop
      const motion = view.matchMedia('(prefers-reduced-motion: reduce)')
      let current = initial.index
      let entering: Animation | undefined
      let exiting: Animation | undefined
      const stop = () => {
        entering?.cancel()
        exiting?.cancel()
      }
      yield* Effect.acquireRelease(
        Effect.sync(() => motion.addEventListener('change', stop)),
        () =>
          Effect.sync(() => {
            motion.removeEventListener('change', stop)
            stop()
          }),
      )
      yield* Stream.runForEach(changes, ({ index, direction }) =>
        Effect.sync(() => {
          if (current === index) return
          current = index
          stop()
          if (motion.matches) return
          entering = root.querySelector('[data-slide-current]')?.animate(
            [
              { opacity: 0, transform: `translateX(${direction * 24}px)` },
              { opacity: 1, transform: 'translateX(0px)' },
            ],
            { duration: 160, easing: carouselSlideEasing },
          )
          exiting = root.querySelector('[data-slide-previous]')?.animate(
            [
              { opacity: 1, transform: 'translateX(0px)' },
              { opacity: 0, transform: `translateX(${-direction * 24}px)` },
            ],
            { duration: 120, easing: 'ease-out' },
          )
        }),
      )
      return Component.noop
    }),
)
