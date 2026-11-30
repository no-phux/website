/* @license Derived from Fluid Functionalism 200b4534. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { Mount, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Queue, Schema, Stream } from 'effect'
import { animateSingleValue, motionValue } from 'motion-dom-effect-ui-fluid'
import { fontWeights } from './lib/font-weight.js'
import { typeClass } from './lib/type-scale.js'
import { cn } from './lib/utils.js'

const circleA =
  'M 12 8 C 14.21 8 16 9.79 16 12 C 16 14.21 14.21 16 12 16 C 9.79 16 8 14.21 8 12 C 8 9.79 9.79 8 12 8 Z'
const infinity =
  'M 12 12 C 14 8.5 19 8.5 19 12 C 19 15.5 14 15.5 12 12 C 10 8.5 5 8.5 5 12 C 5 15.5 10 15.5 12 12 Z'
const circleB =
  'M 12 16 C 14.21 16 16 14.21 16 12 C 16 9.79 14.21 8 12 8 C 9.79 8 8 9.79 8 12 C 8 14.21 9.79 16 12 16 Z'
const Word = Schema.Literals(['Thinking', 'Moonwalking', 'Planning', 'Refining'])
const nextWord = {
  Thinking: 'Moonwalking',
  Moonwalking: 'Planning',
  Planning: 'Refining',
  Refining: 'Thinking',
} satisfies Record<typeof Word.Type, typeof Word.Type>
const Message = UiSchema.TaggedEnum({
  Advanced: {},
  MotionChanged: { reduced: Schema.Boolean },
  ExitCompleted: { word: Word },
})
export const ThinkingIndicatorProps = Schema.Struct({
  id: Schema.String,
  showIcon: Schema.optionalKey(Schema.Boolean),
  size: Schema.optionalKey(Schema.Literals(['default', 'compact'])),
  className: Schema.optionalKey(Schema.String),
  reducedMotion: Schema.optionalKey(Schema.Boolean),
})
export type ThinkingIndicatorProps = typeof ThinkingIndicatorProps.Type

const ObserveClock = Mount.makeStream(
  'Fluid.ThinkingClock',
  { args: { reducedMotion: ThinkingIndicatorProps.fields.reducedMotion } },
  (node: HTMLElement, initial, changes) =>
    Stream.callback<typeof Message.Type>((queue) =>
      Effect.gen(function* () {
        const resource = yield* Effect.acquireRelease(
          Effect.sync(() => {
            const doc = node.ownerDocument
            const win = doc.defaultView
            if (!win) throw new Error('ThinkingIndicator requires a browsing context')
            const preference = win.matchMedia('(prefers-reduced-motion: reduce)')
            let override = initial.reducedMotion
            let interval: number | undefined
            let visible = false
            const sync = () => {
              win.clearInterval(interval)
              const reduced = override ?? preference.matches
              Queue.offerUnsafe(queue, Message.MotionChanged({ reduced }))
              if (!reduced && visible && !doc.hidden)
                interval = win.setInterval(() => Queue.offerUnsafe(queue, Message.Advanced()), 4000)
            }
            const observer = new win.IntersectionObserver((entries) => {
              visible = entries.some((item) => item.isIntersecting)
              sync()
            })
            observer.observe(node)
            preference.addEventListener('change', sync)
            doc.addEventListener('visibilitychange', sync)
            sync()
            return {
              update(reducedMotion: boolean | undefined) {
                override = reducedMotion
                sync()
              },
              dispose() {
                observer.disconnect()
                preference.removeEventListener('change', sync)
                doc.removeEventListener('visibilitychange', sync)
                win.clearInterval(interval)
              },
            }
          }),
          (resource) => Effect.sync(() => resource.dispose()),
        )
        yield* Effect.forkScoped(
          Stream.runForEach(changes, (next) =>
            Effect.sync(() => resource.update(next.reducedMotion)),
          ),
        )
      }),
    ),
)
const MorphGlyph = Mount.makeStream('Fluid.ThinkingMorph', { args: {} }, (path: SVGPathElement) =>
  Stream.callback<never>(() =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const value = motionValue<string>(circleA)
        const unsubscribe = value.on('change', (shape) => path.setAttribute('d', shape))
        const motion = animateSingleValue(value, [circleA, infinity, circleB, infinity, circleA], {
          duration: 6,
          ease: 'easeInOut',
          repeat: Infinity,
          times: [0, 0.25, 0.5, 0.75, 1],
        })
        return () => {
          motion.stop()
          unsubscribe()
          value.destroy()
        }
      }),
      (release) => Effect.sync(release),
    ).pipe(Effect.andThen(Effect.never)),
  ),
)
const SlideWord = Mount.makeStream(
  'Fluid.ThinkingWord',
  { args: { word: Word, exiting: Schema.Boolean, enter: Schema.Boolean } },
  (node: HTMLElement, initial, changes) =>
    Stream.callback<typeof Message.Type>((queue) =>
      Effect.gen(function* () {
        const resource = yield* Effect.acquireRelease(
          Effect.sync(() => {
            let animation: Animation | undefined
            const change = ({ word, exiting, enter }: typeof initial) => {
              animation?.cancel()
              if (!exiting && !enter) return
              animation = node.animate(
                exiting
                  ? [
                      { transform: 'translateY(0)', opacity: 1 },
                      { transform: 'translateY(-80%)', opacity: 0 },
                    ]
                  : [
                      { transform: 'translateY(80%)', opacity: 0 },
                      { transform: 'translateY(0)', opacity: 1 },
                    ],
                {
                  duration: exiting ? 160 : 240,
                  easing: 'cubic-bezier(0.4,0,0.2,1)',
                  fill: 'both',
                },
              )
              if (exiting)
                animation.onfinish = () => Queue.offerUnsafe(queue, Message.ExitCompleted({ word }))
            }
            change(initial)
            return { change, dispose: () => animation?.cancel() }
          }),
          (resource) => Effect.sync(resource.dispose),
        )
        yield* Effect.forkScoped(
          Stream.runForEach(changes, (state) => Effect.sync(() => resource.change(state))),
        )
      }),
    ),
)

/** Status announcements stay stable while the visible label and SVG animate in scoped mounts. */
export const ThinkingIndicator = Html.component({
  name: 'Fluid.ThinkingIndicator',
  props: ThinkingIndicatorProps,
  model: Schema.Struct({
    word: Word,
    previous: Schema.NullOr(Word),
    entered: Schema.Boolean,
    reduced: Schema.Boolean,
  }),
  message: Message,
  restore: false,
}).make({
  init: ($) => ({
    word: 'Thinking',
    previous: null,
    entered: false,
    reduced: $.props.reducedMotion ?? false,
  }),
  update: {
    Advanced: ($) =>
      $.model.reduced
        ? $.model
        : $.evolve({ previous: $.model.word, word: nextWord[$.model.word], entered: true }),
    MotionChanged: ($, { reduced }) =>
      reduced === $.model.reduced ? $.model : $.evolve({ reduced, previous: null, entered: false }),
    ExitCompleted: ($, { word }) =>
      $.model.previous === word ? $.evolve({ previous: null }) : $.model,
  },
  view: (h, { word, previous, entered, reduced }) => {
    const props = h.props
    const compact = props.size === 'compact'
    const slot = (word: typeof Word.Type, exiting: boolean) =>
      h.span
        .key(word)
        .class('col-start-1 row-start-1 shimmer-text')
        .onMount(SlideWord({ word, exiting, enter: !exiting && entered }))
        .children(word)
    return h.div
      .id(props.id)
      .attr('role', 'status')
      .class(cn('flex items-center gap-2 px-3 py-2', props.className))
      .onMount(
        ObserveClock(
          props.reducedMotion === undefined ? {} : { reducedMotion: props.reducedMotion },
        ),
      )
      .children(
        h.span.class('sr-only').children('Thinking…'),
        props.showIcon !== false &&
          h.svg
            .attrs({
              'aria-hidden': 'true',
              width: compact ? '18' : '20',
              height: compact ? '18' : '20',
              viewBox: '0 0 24 24',
              fill: 'none',
              stroke: 'currentColor',
              'stroke-width': '1.5',
              'stroke-linecap': 'round',
              'stroke-linejoin': 'round',
            })
            .class('text-muted-foreground shrink-0')
            .children(
              reduced
                ? h.path.key('still').attr('d', infinity)
                : h.path.key('morph').attr('d', circleA).onMount(MorphGlyph({})),
            ),
        h.span
          .attr('aria-hidden', 'true')
          .class(
            cn('inline-grid overflow-hidden', typeClass('body', compact ? 'compact' : 'default')),
          )
          .style({ fontVariationSettings: fontWeights.normal })
          .children(
            h.span.class('col-start-1 row-start-1 invisible').children('Moonwalking'),
            reduced
              ? h.span.class('col-start-1 row-start-1 text-muted-foreground').children('Thinking')
              : [previous && slot(previous, true), slot(word, false)],
          ),
      )
  },
})
