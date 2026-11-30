import { Mount, UiSchema } from '@effect/ui'
import { Effect, Queue, Schema, Stream } from 'effect'
import type { SliderValue } from './slider.js'

export const sliderSteps = (steps: ReadonlyArray<number> | undefined) =>
  Array.from(new Set(steps?.filter(Number.isFinite))).sort((left, right) => left - right)

export function nearestSliderStep(steps: ReadonlyArray<number>, value: number) {
  let nearest = 0
  let distance = Infinity
  steps.forEach((step, index) => {
    const difference = Math.abs(step - value)
    if (difference < distance) {
      distance = difference
      nearest = index
    }
  })
  return nearest
}

type Collision = 'none' | 'push' | 'swap'
const clamped = (value: number, lower: number, upper: number) =>
  Math.max(lower, Math.min(upper, value))

function moveByIndex(
  values: ReadonlyArray<number>,
  index: number,
  next: number,
  lastStep: number,
  gap: number,
  collision: Collision,
) {
  const before = values[index - 1]
  const after = values[index + 1]
  const lastThumb = values.length - 1
  const moved = Array.from(values)
  const swap =
    collision === 'swap' && after !== undefined && next > after
      ? index + 1
      : collision === 'swap' && before !== undefined && next < before
        ? index - 1
        : index
  if (collision === 'none' || (collision === 'swap' && swap === index)) {
    moved[index] = clamped(
      next,
      before === undefined ? 0 : before + gap,
      after === undefined ? lastStep : after - gap,
    )
    return { values: moved, index }
  }
  const original = moved[swap]
  if (original === undefined) return { values, index }
  if (swap !== index) moved[index] = original
  const target = clamped(next, swap * gap, lastStep - (lastThumb - swap) * gap)
  moved[swap] = target
  let previous = target
  for (let neighbor = swap + 1; neighbor <= lastThumb; neighbor++) {
    const value = values[neighbor]
    if (value === undefined) break
    previous = clamped(value, previous + gap, lastStep - (lastThumb - neighbor) * gap)
    moved[neighbor] = previous
  }
  let following = target
  for (let neighbor = swap - 1; neighbor >= 0; neighbor--) {
    const value = moved[neighbor]
    if (value === undefined) break
    following = clamped(value, neighbor * gap, following - gap)
    moved[neighbor] = following
  }
  return { values: moved, index: swap }
}

const Value = Schema.Union([Schema.Finite, Schema.Array(Schema.Finite)])
const PointerEvent = UiSchema.TaggedEnum({
  Moved: { value: Value },
  Committed: { value: Value },
})
type Drag = {
  readonly pointer: number
  readonly offset: number
  index: number
  values: ReadonlyArray<number>
  last: SliderValue | undefined
}

export const ObserveSliderSteps = Mount.makeStream(
  'FluidSlider/Steps',
  {
    args: {
      steps: Schema.Array(Schema.Finite),
      value: Value,
      disabled: Schema.Boolean,
      gap: Schema.Natural,
      collision: Schema.Literals(['none', 'push', 'swap']),
    },
  },
  (node: HTMLDivElement, initial, changes) =>
    Stream.callback<typeof PointerEvent.Type>((queue) =>
      Effect.gen(function* () {
        const view = node.ownerDocument.defaultView
        if (view === null) return
        let args = initial
        let active: Drag | undefined
        const thumbs = () => Array.from(node.querySelectorAll<HTMLElement>('[data-slider-thumb]'))
        const focus = (index: number) =>
          thumbs()[index]?.querySelector('input')?.focus({ preventScroll: true })
        const release = (commit: boolean) => {
          const ended = active
          if (ended === undefined) return
          active = undefined
          if (node.hasPointerCapture(ended.pointer)) node.releasePointerCapture(ended.pointer)
          if (commit && ended.last !== undefined)
            Queue.offerUnsafe(queue, PointerEvent.Committed({ value: ended.last }))
        }
        const move = (clientX: number) => {
          const drag = active
          const track = node.querySelector('[data-slider-step-track]')?.getBoundingClientRect()
          const first = args.steps[0]
          const last = args.steps.at(-1)
          if (
            drag === undefined ||
            track === undefined ||
            track.width <= 0 ||
            first === undefined ||
            last === undefined
          )
            return
          const fraction = clamped((clientX - drag.offset - track.left) / track.width, 0, 1)
          const target = nearestSliderStep(args.steps, first + fraction * (last - first))
          const result = moveByIndex(
            drag.values,
            drag.index,
            target,
            args.steps.length - 1,
            drag.values.length === 1
              ? 0
              : Math.min(args.gap, Math.floor((args.steps.length - 1) / (drag.values.length - 1))),
            args.collision,
          )
          if (result.index !== drag.index) focus(result.index)
          drag.index = result.index
          if (result.values.every((value, index) => value === drag.values[index])) return
          drag.values = result.values
          const mapped = result.values.map((index) => args.steps[index] ?? first)
          const value = typeof args.value === 'number' ? (mapped[0] ?? first) : mapped
          drag.last = value
          Queue.offerUnsafe(queue, PointerEvent.Moved({ value }))
        }
        const down = (event: globalThis.PointerEvent) => {
          if (event.button !== 0 || event.defaultPrevented || active !== undefined || args.disabled)
            return
          const elements = thumbs()
          if (elements.length === 0 || !(event.target instanceof view.Element)) return
          const hit = elements.indexOf(
            event.target.closest<HTMLElement>('[data-slider-thumb]') ?? node,
          )
          const center = (element: HTMLElement) => {
            const box = element.getBoundingClientRect()
            return box.left + box.width / 2
          }
          const centers = elements.map(center)
          const index = hit === -1 ? nearestSliderStep(centers, event.clientX) : hit
          const thumbCenter = centers[index]
          if (thumbCenter === undefined) return
          const values = typeof args.value === 'number' ? [args.value] : args.value
          active = {
            pointer: event.pointerId,
            offset: hit === -1 ? 0 : event.clientX - thumbCenter,
            index,
            values: values
              .map((value) => nearestSliderStep(args.steps, value))
              .sort((left, right) => left - right),
            last: undefined,
          }
          event.preventDefault()
          node.setPointerCapture(event.pointerId)
          focus(index)
          if (hit === -1) move(event.clientX)
        }
        const movement = (event: globalThis.PointerEvent) => {
          if (event.pointerId !== active?.pointer) return
          if (event.buttons === 0) return release(true)
          move(event.clientX)
        }
        const up = (event: globalThis.PointerEvent) => {
          if (event.pointerId !== active?.pointer) return
          move(event.clientX)
          release(true)
        }
        const cancel = (event: globalThis.PointerEvent) => {
          if (event.pointerId === active?.pointer) release(false)
        }
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            node.addEventListener('pointerdown', down)
            node.addEventListener('pointermove', movement)
            node.addEventListener('pointerup', up)
            node.addEventListener('pointercancel', cancel)
            node.addEventListener('lostpointercapture', cancel)
          }),
          () =>
            Effect.sync(() => {
              node.removeEventListener('pointerdown', down)
              node.removeEventListener('pointermove', movement)
              node.removeEventListener('pointerup', up)
              node.removeEventListener('pointercancel', cancel)
              node.removeEventListener('lostpointercapture', cancel)
              release(false)
            }),
        )
        yield* Effect.forkScoped(
          Stream.runForEach(changes, (next) =>
            Effect.sync(() => {
              if (
                next.disabled ||
                next.gap !== args.gap ||
                next.collision !== args.collision ||
                (typeof next.value === 'number' ? 1 : next.value.length) !==
                  (typeof args.value === 'number' ? 1 : args.value.length) ||
                next.steps.length !== args.steps.length ||
                next.steps.some((step, index) => step !== args.steps[index])
              )
                release(false)
              args = next
            }),
          ),
        )
      }),
    ),
)
