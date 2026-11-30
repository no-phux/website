/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { Mount } from '@effect/ui'
import { Effect, Schema, Stream } from 'effect'
import { animateSingleValue, motionValue } from 'motion-dom-effect-ui-fluid'
import { spring } from './banner-springs.js'

/** One interruptible spring follows this native thumb; no animation owns the slider value. */
export const AnimateSliderValue = Mount.makeStream(
  'FluidSlider/ValueTooltip',
  { args: { active: Schema.Boolean, reducedMotion: Schema.Literals(['user', 'always', 'never']) } },
  (node: HTMLElement, initial, changes) =>
    Stream.unwrap(
      Effect.gen(function* () {
        const view = node.ownerDocument.defaultView
        const root = node.closest('[data-slot=fluid-slider]')
        if (view === null || root === null) return Stream.empty
        let props = initial
        let hovered = root.matches(':hover')
        const media = view.matchMedia('(prefers-reduced-motion: reduce)')
        const progress = motionValue(0)
        let animation: ReturnType<typeof animateSingleValue> | undefined
        const paint = (value: number) => {
          node.style.opacity = String(value)
          node.style.transform = `translate(-50%, ${(1 - value) * 4}px)`
        }
        const unsubscribe = progress.on('change', paint)
        const update = () => {
          const target = hovered || props.active ? 1 : 0
          animation?.stop()
          if (
            props.reducedMotion === 'always' ||
            (props.reducedMotion === 'user' && media.matches)
          ) {
            progress.set(target)
            paint(target)
            return
          }
          animation = animateSingleValue(progress, target, {
            type: target ? spring.fast.type : 'keyframes',
            duration: target ? spring.fast.duration : spring.fast.exit.duration,
            bounce: spring.fast.bounce,
          })
        }
        const enter = () => {
          hovered = true
          update()
        }
        const leave = () => {
          hovered = false
          update()
        }
        root.addEventListener('pointerenter', enter)
        root.addEventListener('pointerleave', leave)
        media.addEventListener('change', update)
        paint(0)
        update()
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            animation?.stop()
            unsubscribe()
            root.removeEventListener('pointerenter', enter)
            root.removeEventListener('pointerleave', leave)
            media.removeEventListener('change', update)
          }),
        )
        yield* Effect.forkScoped(
          Stream.runForEach(changes, (next) =>
            Effect.sync(() => {
              props = next
              update()
            }),
          ),
        )
        return Stream.never
      }),
    ),
)
