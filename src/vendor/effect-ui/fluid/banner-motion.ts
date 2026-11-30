/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. */
import { Effect, FiberSet, Queue, Schema, Stream } from 'effect'
import { Mount } from '@effect/ui'
import {
  animateSingleValue,
  GroupAnimationWithThen,
  frame,
  cancelFrame,
  motionValue,
} from 'motion-dom-effect-ui-fluid'
import type {
  MotionValue,
  AnimationPlaybackControlsWithThen,
  ValueAnimationTransition,
} from 'motion-dom-effect-ui-fluid'
import { spring } from './banner-springs.js'

export interface BannerMotionConfig {
  readonly appear: {
    readonly row: ValueAnimationTransition<number>
    readonly banner: ValueAnimationTransition<number>
    readonly fromScale: number
  }
  readonly dismiss: {
    readonly row: ValueAnimationTransition<number>
    readonly shrinkTo: number
  }
}

export const bannerMotion: BannerMotionConfig = {
  appear: {
    row: { type: 'spring', duration: spring.moderate.duration * 2, bounce: 0 },
    banner: {
      type: 'spring',
      duration: spring.slow.duration,
      bounce: spring.slow.bounce,
      delay: spring.fast.duration,
    },
    fromScale: 0.4,
  },
  dismiss: {
    row: { duration: spring.moderate.exit.duration * 2, ease: 'easeInOut' },
    shrinkTo: 0.6,
  },
}

export const BANNER_EXIT_EVENT = 'fluid-banner-exit-complete'

export interface BannerAnimation {
  readonly present: boolean
  readonly initial: boolean
  readonly generation: number
  readonly fixed: boolean
  readonly reduceMotion: boolean
  readonly config: BannerMotionConfig
}

type FollowCompletion = (settled: Promise<unknown>, complete: () => void) => void

function animate(
  value: MotionValue<number>,
  target: number,
  transition: ValueAnimationTransition<number>,
  follow: FollowCompletion,
) {
  const { onComplete, ...options } = transition
  const animation = new GroupAnimationWithThen([animateSingleValue(value, target, options)])

  if (onComplete !== undefined) {
    follow(animation.finished, onComplete)
  }

  return animation
}

const focusable =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function focusNeighbour(root: HTMLElement) {
  const candidates = [...root.ownerDocument.querySelectorAll<HTMLElement>(focusable)].filter(
    (element) => !root.contains(element) && (element.checkVisibility?.() ?? true),
  )

  const range = root.ownerDocument.createRange()
  range.selectNode(root)
  const after = candidates.find((element) => range.comparePoint(element, 0) === 1)

  const before = candidates.findLast((element) => range.comparePoint(element, 0) === -1)

  ;(after ?? before)?.focus({ preventScroll: true })
}

function remainingRow(value: number, origin: number) {
  return origin > 0 ? value / origin : 0
}

function mount(root: HTMLElement, initial: BannerAnimation, follow: FollowCompletion) {
  const content = root.firstElementChild?.firstElementChild

  if (!(content instanceof HTMLElement)) {
    throw new Error('Banner motion requires its content')
  }

  const row = motionValue(initial.initial ? 0 : 1)
  const shown = motionValue(initial.initial ? 0 : 1)

  const scale = motionValue(
    initial.initial && !initial.fixed && !initial.reduceMotion
      ? initial.config.appear.fromScale
      : 1,
  )

  const parent = root.parentElement
  const style = parent === null ? undefined : getComputedStyle(parent)

  const column =
    parent !== null &&
    parent.children.length > 1 &&
    style?.display.endsWith('flex') === true &&
    style.flexDirection.startsWith('column')

  const rowGap = style?.rowGap.replace(/px$/u, '') ?? ''
  const parsedGap = rowGap === '' ? Number.NaN : Number(rowGap)
  const gap = column && Number.isFinite(parsedGap) ? parsedGap : 0
  let overflow = initial.fixed ? 'hidden' : 'visible'
  let observed: BannerAnimation | undefined
  let controls: Array<AnimationPlaybackControlsWithThen> = []
  let unfollow: (() => void) | undefined

  let disposed = false

  const render = () => {
    if (disposed || observed === undefined) {
      return
    }

    const r = row.get()
    const s = scale.get()
    const y = observed.fixed && !observed.reduceMotion ? `${(r - 1) * 100}%` : '0%'
    root.style.overflow = overflow
    root.style.gridTemplateRows = `${r}fr`
    root.style.marginBottom = `${(r - 1) * gap}px`
    content.style.opacity = String(shown.get())
    const transforms = []

    if (y !== '0%') {
      transforms.push(`translateY(${y})`)
    }

    if (s !== 1) {
      transforms.push(`scale(${s})`)
    }

    content.style.transform = transforms.join(' ') || 'none'
    content.style.pointerEvents = shown.get() > 0.5 ? 'auto' : 'none'
  }

  const schedule = () => {
    frame.render(render)
  }

  const subscriptions = [
    row.on('change', schedule),
    shown.on('change', schedule),
    scale.on('change', schedule),
  ]

  const stop = () => {
    unfollow?.()

    for (const control of controls) {
      control.stop()
    }

    controls = []
  }

  const synchronize = (next: BannerAnimation) => {
    const previous = observed
    observed = next

    if (
      previous !== undefined &&
      previous.present === next.present &&
      previous.fixed === next.fixed &&
      previous.reduceMotion === next.reduceMotion
    ) {
      return
    }

    stop()
    const { appear: enter, dismiss: leave } = next.config
    const scaled = !next.fixed && !next.reduceMotion
    const slides = next.fixed && !next.reduceMotion

    if (next.present) {
      overflow = next.fixed ? 'hidden' : 'visible'
      controls.push(animate(row, 1, next.reduceMotion ? { duration: 0 } : enter.row, follow))

      if (slides) {
        unfollow = row.on('change', (value) => {
          shown.set(value)
        })
      } else {
        controls.push(animate(shown, 1, next.reduceMotion ? spring.fast : enter.banner, follow))

        if (scaled) {
          controls.push(animate(scale, 1, enter.banner, follow))
        }
      }
    } else {
      if (root.contains(root.ownerDocument.activeElement)) {
        focusNeighbour(root)
      }

      const complete = () => {
        if (!disposed && observed?.present === false && observed.generation === next.generation) {
          root.dispatchEvent(new CustomEvent(BANNER_EXIT_EVENT, { detail: next.generation }))
        }
      }

      if (next.reduceMotion) {
        const hide = animate(shown, 0, spring.fast.exit, follow)
        controls.push(hide)
        follow(hide.finished, complete)
      } else {
        overflow = 'hidden'
        const end = next.fixed ? 0 : Math.min(leave.shrinkTo, 0.99)
        const rowFrom = row.get()
        const shownFrom = shown.get()
        const scaleFrom = scale.get()
        unfollow = row.on('change', (value) => {
          const left =
            rowFrom > end ? (value - end) / (rowFrom - end) : remainingRow(value, rowFrom)

          shown.set(shownFrom * Math.min(1, Math.max(0, left)))

          if (scaled) {
            scale.set(Math.min(scaleFrom, Math.max(value, end)))
          }
        })
        const close = animate(row, 0, leave.row, follow)
        controls.push(close)
        follow(close.finished, complete)
      }
    }

    render()
  }

  synchronize(initial)

  return {
    synchronize,
    dispose() {
      disposed = true
      stop()
      cancelFrame(render)

      for (const unsubscribe of subscriptions) {
        unsubscribe()
      }

      row.destroy()
      shown.destroy()
      scale.destroy()
    },
  }
}

const MotionArgs = Schema.Struct({
  present: Schema.Boolean,
  initial: Schema.Boolean,
  fixed: Schema.Boolean,
  reducedMotion: Schema.Literals(['user', 'always', 'never']),
})
export const BannerMotionEvent = Schema.Literals(['Opened', 'Exited'])
/** Each committed banner owns its engine, listeners and completion fibers. */
export const AnimateBanner = Mount.makeStream(
  'FluidBanner/Motion',
  { args: MotionArgs },
  (element: HTMLDivElement, initial, changes) =>
    Stream.callback<typeof BannerMotionEvent.Type>((queue) =>
      Effect.gen(function* () {
        const run = yield* FiberSet.makeRuntime()
        const media = element.ownerDocument.defaultView?.matchMedia(
          '(prefers-reduced-motion: reduce)',
        )
        let current = initial
        let generation = 0
        let previousPresent = initial.present
        let previousFixed = initial.fixed
        let previousReduced: boolean | undefined
        const resolve: (args: typeof MotionArgs.Type) => BannerAnimation = (args) => {
          const reduceMotion =
            args.reducedMotion === 'always' ||
            (args.reducedMotion === 'user' && media?.matches === true)
          if (
            args.present !== previousPresent ||
            args.fixed !== previousFixed ||
            (previousReduced !== undefined && reduceMotion !== previousReduced)
          )
            generation++
          previousPresent = args.present
          previousFixed = args.fixed
          previousReduced = reduceMotion
          return {
            present: args.present,
            initial: args.initial,
            fixed: args.fixed,
            generation,
            reduceMotion,
            config: bannerMotion,
          }
        }
        const follow: FollowCompletion = (settled, complete) => {
          run(Effect.promise(() => settled).pipe(Effect.andThen(() => Effect.sync(complete))))
        }
        const engine = yield* Effect.acquireRelease(
          Effect.sync(() => mount(element, resolve(initial), follow)),
          (engine) => Effect.sync(() => engine.dispose()),
        )
        const refresh = () => engine.synchronize(resolve(current))
        const complete = () => Queue.offerUnsafe(queue, 'Exited')
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            element.addEventListener(BANNER_EXIT_EVENT, complete)
            media?.addEventListener('change', refresh)
          }),
          () =>
            Effect.sync(() => {
              element.removeEventListener(BANNER_EXIT_EVENT, complete)
              media?.removeEventListener('change', refresh)
            }),
        )
        if (initial.present) Queue.offerUnsafe(queue, 'Opened')
        yield* Effect.forkScoped(
          Stream.runForEach(changes, (args) =>
            Effect.sync(() => {
              current = args
              engine.synchronize(resolve(args))
              if (args.present) Queue.offerUnsafe(queue, 'Opened')
            }),
          ),
        )
      }),
    ),
)
