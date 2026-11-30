/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { Component, Mount } from '@effect/ui'
import { Effect, Schema, Stream } from 'effect'
import { animateSingleValue, motionValue, type MotionNodeOptions } from 'motion-dom-effect-ui-fluid'

/** Scripted cursors use the source slow spring; the peek uses moderate. */
export const AnimateRailTransform = Mount.make(
  'Showcase.SidebarRail/Transform',
  {
    args: {
      x: Schema.Finite,
      y: Schema.Finite,
      unit: Schema.Literals(['px', '%']),
      tier: Schema.Literals(['cursor', 'peek']),
      reduced: Schema.Boolean,
    },
  },
  (node: HTMLElement, initial, changes) =>
    Effect.gen(function* () {
      const x = motionValue(initial.x)
      const y = motionValue(initial.y)
      let unit = initial.unit
      const paint = () => {
        node.style.transform = `translate(${x.get()}${unit}, ${y.get()}px)`
      }
      const offX = x.on('change', paint)
      const offY = y.on('change', paint)
      let mx: ReturnType<typeof animateSingleValue>
      let my: ReturnType<typeof animateSingleValue>
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          mx?.stop()
          my?.stop()
          offX()
          offY()
          x.destroy()
          y.destroy()
        }),
      )
      yield* Stream.runForEach(changes, (next) =>
        Effect.sync(() => {
          unit = next.unit
          mx?.stop()
          my?.stop()
          const transition: NonNullable<MotionNodeOptions['transition']> = next.reduced
            ? { duration: 0 }
            : next.tier === 'cursor'
              ? { type: 'spring', duration: 0.24, bounce: 0.12 }
              : next.x === 0
                ? { type: 'spring', duration: 0.16, bounce: 0 }
                : { duration: 0.12 }
          mx = animateSingleValue(x, next.x, transition)
          my = animateSingleValue(y, next.y, transition)
          paint()
        }),
      )
      return Component.noop
    }),
)
