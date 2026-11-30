import { Component, Mount } from '@effect/ui'
import { Effect, Schema, Stream } from 'effect'
import { animateSingleValue, animateTarget, HTMLVisualElement, motionValue } from 'motion-dom-effect-ui-fluid'
import type { AnimationPlaybackControlsWithThen, MotionNodeOptions } from 'motion-dom-effect-ui-fluid'

export interface SwitchAnimation {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly dragging: boolean
  readonly transition: NonNullable<MotionNodeOptions['transition']>
  readonly reducedMotion: 'user' | 'always' | 'never'
}

function mount(element: HTMLElement, initial: SwitchAnimation) {
  const x = motionValue(initial.x)

  const props = (next: SwitchAnimation) => ({
    initial: false satisfies false,
    style: { x },
    animate: { y: next.y, width: next.width, height: next.height },
    transition: next.transition,
  })

  const visual = new HTMLVisualElement({
    visualState: {
      latestValues: { x: initial.x, y: initial.y, width: initial.width, height: initial.height },
      renderState: { style: {}, transform: {}, transformOrigin: {}, vars: {} },
    },
    props: props(initial),
    presenceContext: null,
    reducedMotionConfig: initial.reducedMotion,
  })

  visual.mount(element)
  visual.update(props(initial), null)
  visual.render()
  let previous = initial
  let horizontal: ReturnType<typeof animateSingleValue>
  let shapes: Array<AnimationPlaybackControlsWithThen> = []

  return {
    synchronize(next: SwitchAnimation) {
      visual.update(props(next), null)

      if (next.dragging) {
        horizontal?.stop()
        x.set(next.x)
      } else if (next.x !== previous.x || previous.dragging) {
        horizontal = animateSingleValue(x, next.x, next.transition)
      }

      if (
        next.y !== previous.y ||
        next.width !== previous.width ||
        next.height !== previous.height
      ) {
        shapes = animateTarget(visual, {
          y: next.y,
          width: next.width,
          height: next.height,
          transition: next.transition,
        })
      }

      previous = next
    },
    dispose() {
      horizontal?.stop()

      for (const shape of shapes) {
        shape.stop()
      }

      visual.unmount()
      x.destroy()
    },
  }
}

const Animation = Schema.Struct({
  x: Schema.Number,
  y: Schema.Number,
  width: Schema.Number,
  height: Schema.Number,
  dragging: Schema.Boolean,
  reducedMotion: Schema.Literals(['user', 'always', 'never']),
})

/** One animation engine per committed thumb; interruption releases every Motion resource. */
export const AnimateThumb = Mount.make(
  'FluidSwitch/AnimateThumb',
  { args: Animation },
  (element: HTMLSpanElement, initial, changes) =>
    Effect.gen(function* () {
      const resolve: (args: typeof Animation.Type) => SwitchAnimation = (args) => ({
        ...args,
        transition:
          args.reducedMotion === 'always' ||
          (args.reducedMotion === 'user' &&
            element.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)')
              .matches)
            ? { duration: 0 }
            : { type: 'spring', duration: 0.16, bounce: 0 },
      })
      const engine = yield* Effect.acquireRelease(
        Effect.sync(() => mount(element, resolve(initial))),
        (engine) => Effect.sync(() => engine.dispose()),
      )
      yield* Stream.runForEach(changes, (args) =>
        Effect.sync(() => engine.synchronize(resolve(args))),
      )
      return Component.noop
    }),
)
