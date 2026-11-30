/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Mount, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Queue, Schema, Stream } from 'effect'
import { fluidHoverClasses, ObserveFluidHover } from './fluid-hover-motion.js'
import { carouselSlideEasing } from './carousel-slide-motion.js'

export { ObserveCarouselSlide } from './carousel-slide-motion.js'

const Autoplay = Schema.Struct({
  duration: Schema.optionalKey(Schema.Finite.check(Schema.isGreaterThan(0))),
  paused: Schema.optionalKey(Schema.Boolean),
  loop: Schema.optionalKey(Schema.Boolean),
})
export const CarouselDotsProps = Schema.Struct({
  id: Schema.String,
  count: Schema.Natural,
  value: Schema.Natural,
  autoplay: Schema.optionalKey(Schema.Union([Schema.Boolean, Autoplay])),
  progress: Schema.optionalKey(Schema.Finite),
  reducedMotion: Schema.optionalKey(Schema.Boolean),
  disabled: Schema.optionalKey(Schema.Boolean),
  label: Schema.optionalKey(Schema.String),
  labels: Schema.optionalKey(Schema.Array(Schema.String)),
  shape: Schema.optionalKey(Schema.Literals(['pill', 'rounded', 'sharp'])),
  className: Schema.optionalKey(Schema.String),
})
export type CarouselDotsProps = typeof CarouselDotsProps.Type
export const CarouselDotsEvents = UiSchema.TaggedEnum({
  ChangeRequested: { index: Schema.Natural, reason: Schema.Literals(['manual', 'autoplay']) },
})
const Message = UiSchema.TaggedEnum({
  Selected: { index: Schema.Natural },
  Advanced: { index: Schema.Natural },
})
const fill = (progress: number) =>
  `translateX(calc(${Math.min(Math.max(progress, 0), 1) - 1} * (100% - 6px)))`

const canPlay = (props: CarouselDotsProps) =>
  Boolean(props.autoplay) &&
  props.progress === undefined &&
  props.count > 1 &&
  props.value < props.count

const ObserveProgress = Mount.makeStream(
  'Fluid.CarouselDotsProgress',
  { args: { configuration: CarouselDotsProps } },
  (root: HTMLElement, initial, changes) =>
    Stream.callback<typeof Message.Type>((queue) =>
      Effect.gen(function* () {
        const resource = yield* Effect.acquireRelease(
          Effect.sync(() => {
            const doc = root.ownerDocument
            const win = doc.defaultView
            if (!win) throw new Error('CarouselDots requires a browsing context')
            const motion = win.matchMedia('(prefers-reduced-motion: reduce)')
            let props = initial.configuration
            let progress = canPlay(props) ? 0 : 1
            let waiting = false
            let visible = false
            let previous = 0
            let frame = 0

            const paused = () =>
              props.disabled === true ||
              (typeof props.autoplay === 'object' && props.autoplay.paused === true)
            const reduce = () => props.reducedMotion ?? motion.matches
            const paint = () => {
              const track = root.querySelector<HTMLElement>('[data-carousel-fill]')
              if (track) track.style.transform = fill(props.progress ?? progress)
            }
            const shouldPlay = () =>
              visible && !doc.hidden && !paused() && !waiting && !reduce() && canPlay(props)
            const tick = (now: number) => {
              frame = 0
              if (!shouldPlay()) return
              const elapsed = now - previous
              previous = now
              const options = typeof props.autoplay === 'object' ? props.autoplay : {}
              if (elapsed < 100)
                progress = Math.min(1, progress + elapsed / (options.duration ?? 3000))
              paint()
              if (progress < 1) {
                frame = win.requestAnimationFrame(tick)
              } else if (options.loop !== false || props.value < props.count - 1) {
                waiting = true
                Queue.offerUnsafe(
                  queue,
                  Message.Advanced({ index: (props.value + 1) % props.count }),
                )
              }
            }
            const synchronize = () => {
              win.cancelAnimationFrame(frame)
              frame = 0
              paint()
              if (shouldPlay() && progress < 1) {
                previous = win.performance.now()
                frame = win.requestAnimationFrame(tick)
              }
            }
            const observer = new win.IntersectionObserver(
              (entries) => {
                visible = entries.some((entry) => entry.isIntersecting)
                synchronize()
              },
              { rootMargin: '120px 0px' },
            )
            observer.observe(root)
            doc.addEventListener('visibilitychange', synchronize)
            motion.addEventListener('change', synchronize)
            synchronize()
            return {
              update(next: CarouselDotsProps) {
                if (next.value !== props.value || canPlay(next) !== canPlay(props)) {
                  progress = canPlay(next) ? 0 : 1
                  waiting = false
                }
                props = next
                synchronize()
              },
              dispose() {
                observer.disconnect()
                doc.removeEventListener('visibilitychange', synchronize)
                motion.removeEventListener('change', synchronize)
                win.cancelAnimationFrame(frame)
              },
            }
          }),
          (resource) => Effect.sync(() => resource.dispose()),
        )
        yield* Effect.forkScoped(
          Stream.runForEach(changes, ({ configuration }) =>
            Effect.sync(() => resource.update(configuration)),
          ),
        )
      }),
    ),
)

/** The parent accepts index requests; the scoped clock projects progress without rendering each frame. */
export const CarouselDots = Html.component({
  name: 'Fluid.CarouselDots',
  props: CarouselDotsProps,
  model: Schema.Void,
  message: Message,
  events: CarouselDotsEvents,
  restore: false,
}).make({
  init: () => undefined,
  update: {
    Selected: ($, { index }) =>
      $.props.disabled || index === $.props.value
        ? $.model
        : $.emit(CarouselDotsEvents.ChangeRequested({ index, reason: 'manual' })),
    Advanced: ($, { index }) =>
      $.props.disabled || index === $.props.value
        ? $.model
        : $.emit(CarouselDotsEvents.ChangeRequested({ index, reason: 'autoplay' })),
  },
  view: (h) => {
    const p = h.props
    const round = p.shape === 'sharp' ? 'rounded-none' : 'rounded-full'
    const motion =
      p.reducedMotion === true ? 'always' : p.reducedMotion === false ? 'never' : 'user'
    return h.div
      .id(p.id)
      .attrs({
        role: 'group',
        'aria-label': p.label ?? 'Slide navigation',
        'data-carousel-dots': '',
      })
      .class(`relative inline-flex items-center ${p.className ?? ''}`)
      .onMount(ObserveProgress({ configuration: p }))
      .children(
        h.div
          .attr('data-fluid-hover-root', '')
          .class('relative inline-flex items-center')
          .onMount(ObserveFluidHover({ reducedMotion: motion }))
          .children(
            h.div
              .attrs({ 'data-slot': 'fluid-hover-highlight', 'aria-hidden': 'true' })
              .class(`${fluidHoverClasses} ${round}`),
            Array.from({ length: p.count }, (_, index) => {
              const active = index === p.value
              return h.button
                .key(String(index))
                .attrs({
                  type: 'button',
                  'aria-label': p.labels?.[index] ?? `Go to slide ${index + 1}`,
                  'aria-current': active ? 'true' : undefined,
                  'data-fluid-hover-index': String(index),
                })
                .class(
                  `relative z-10 flex items-center ${round} p-1.5 outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]`,
                )
                .disabled(p.disabled ?? false)
                .on('click', Message.Selected({ index }))
                .children(
                  h.span
                    .class(
                      `relative block overflow-hidden ${round} h-1.5 bg-[color-mix(in_oklab,var(--foreground),transparent_85%)] transition-[width] duration-160 ${motion === 'always' ? 'transition-none' : motion === 'user' ? 'motion-reduce:transition-none' : ''} ${active ? 'w-6' : 'w-1.5'}`,
                    )
                    .style({ transitionTimingFunction: carouselSlideEasing })
                    .children(
                      active &&
                        h.span
                          .attrs({ 'aria-hidden': 'true', 'data-carousel-fill': '' })
                          .class(
                            `absolute inset-0 ${round} bg-[color-mix(in_oklab,var(--foreground),transparent_60%)]`,
                          )
                          .style({
                            transform: fill(p.progress ?? (canPlay(p) ? 0 : 1)),
                          }),
                    ),
                )
            }),
          ),
      )
  },
})
