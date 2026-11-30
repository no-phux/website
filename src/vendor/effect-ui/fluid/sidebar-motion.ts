/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import { Component, Mount } from '@effect/ui'
import { Effect, Schema, Stream } from 'effect'
import { animateSingleValue, motionValue, type MotionNodeOptions } from 'motion-dom-effect-ui-fluid'
const Args = Schema.Struct({
  width: Schema.Finite,
  open: Schema.Boolean,
  shown: Schema.Boolean,
  resizing: Schema.Boolean,
  flipping: Schema.Boolean,
  right: Schema.Boolean,
  reducedMotion: Schema.Literals(['user', 'always', 'never']),
})
/** Preserve distinct slow shell and moderate drag-flip springs; direct manipulation stays immediate. */
export const AnimateSidebar = Mount.make(
  'FluidSidebar/Animate',
  { args: Args },
  (root: HTMLElement, initial, changes) =>
    Effect.gen(function* () {
      const panel = root.querySelector<HTMLElement>('[data-sidebar-panel]')
      if (!panel) return Component.noop
      const layout = motionValue(initial.open ? initial.width : 0),
        x = motionValue(initial.shown ? 0 : (initial.right ? 1 : -1) * initial.width)
      const offLayout = layout.on('change', (v) => {
          root.style.width = `${v}px`
        }),
        offX = x.on('change', (v) => {
          panel.style.transform = `translate3d(${v}px,0,0)`
        })
      let widthAnimation: ReturnType<typeof animateSingleValue>,
        positionAnimation: ReturnType<typeof animateSingleValue>
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          widthAnimation?.stop()
          positionAnimation?.stop()
          offLayout()
          offX()
          layout.destroy()
          x.destroy()
        }),
      )
      let previous = initial
      yield* Stream.runForEach(changes, (next) =>
        Effect.sync(() => {
          const reduced =
            next.reducedMotion === 'always' ||
            (next.reducedMotion === 'user' &&
              root.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)')
                .matches)
          const flipped = next.flipping
          const immediate = reduced || (next.resizing && !flipped)
          const transition: NonNullable<MotionNodeOptions['transition']> = immediate
            ? { duration: 0 }
            : flipped
              ? next.open
                ? { type: 'spring', duration: 0.16, bounce: 0 }
                : { duration: 0.12 }
              : next.open
                ? { type: 'spring', duration: 0.24, bounce: 0.12 }
                : { duration: 0.16 }
          const positionTransition: NonNullable<MotionNodeOptions['transition']> = immediate
            ? { duration: 0 }
            : !next.open && next.shown
              ? { type: 'spring', duration: 0.16, bounce: 0 }
              : !next.shown && !previous.open
                ? { duration: 0.12 }
                : transition
          widthAnimation?.stop()
          positionAnimation?.stop()
          widthAnimation = animateSingleValue(layout, next.open ? next.width : 0, transition)
          positionAnimation = animateSingleValue(
            x,
            next.shown ? 0 : (next.right ? 1 : -1) * next.width,
            positionTransition,
          )
          previous = next
        }),
      )
      return Component.noop
    }),
)
