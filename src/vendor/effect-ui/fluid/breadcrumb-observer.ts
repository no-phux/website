import { Mount, UiSchema } from '@effect/ui'
import { Effect, Queue, Schema, Stream } from 'effect'

export const BreadcrumbObservation = UiSchema.TaggedEnum({
  Measured: { hiddenCount: Schema.Number, truncated: Schema.Array(Schema.String) },
})

/** Measurement belongs to this committed nav; interruption disconnects both observers. */
export const ObserveBreadcrumb = Mount.makeStream(
  'FluidBreadcrumb/Observe',
  {
    args: {
      count: Schema.Number,
      expanded: Schema.Boolean,
      collapse: Schema.Literals(['never', 'overflow', 'always']),
    },
  },
  (node: HTMLElement, initial, changes) =>
    Stream.callback<typeof BreadcrumbObservation.Type>((queue) =>
      Effect.gen(function* () {
        const view = node.ownerDocument?.defaultView
        if (!view || typeof node.querySelectorAll !== 'function') return
        let args = initial
        let previous = ''
        const read = () => {
          const measured = [...node.querySelectorAll<HTMLElement>('[data-breadcrumb-measure-item]')]
          const widths = measured.map((item) => item.getBoundingClientRect().width)
          const ellipsis =
            node
              .querySelector<HTMLElement>('[data-breadcrumb-measure-ellipsis]')
              ?.getBoundingClientRect().width ?? 44
          let hiddenCount = 0
          if (!args.expanded && args.collapse === 'always')
            hiddenCount = Math.max(0, args.count - 3)
          else if (!args.expanded && args.collapse === 'overflow') {
            let width = widths.reduce((sum, item) => sum + item, 0)
            if (width > node.clientWidth + 0.5) {
              width += ellipsis
              while (hiddenCount < Math.max(0, args.count - 3) && width > node.clientWidth + 0.5) {
                width -= widths[1 + hiddenCount] ?? 0
                hiddenCount++
              }
            }
          }
          const truncated = [
            ...node.querySelectorAll<HTMLElement>('[data-breadcrumb-target]'),
          ].flatMap((target) => {
            const label = target.querySelector<HTMLElement>('[data-slot=breadcrumb-label]')
            return label && label.scrollWidth > label.clientWidth + 0.5 ? [target.id] : []
          })
          const encoded = JSON.stringify({ hiddenCount, truncated })
          if (encoded !== previous) {
            previous = encoded
            Queue.offerUnsafe(queue, BreadcrumbObservation.Measured({ hiddenCount, truncated }))
          }
        }
        const resize =
          typeof view.ResizeObserver === 'function' ? new view.ResizeObserver(read) : undefined
        const mutation =
          typeof view.MutationObserver === 'function' ? new view.MutationObserver(read) : undefined
        resize?.observe(node)
        const measure = node.querySelector('[data-breadcrumb-measure]')
        if (measure) resize?.observe(measure)
        mutation?.observe(node, { childList: true, characterData: true, subtree: true })
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            resize?.disconnect()
            mutation?.disconnect()
          }),
        )
        read()
        yield* Stream.runForEach(changes, (next) =>
          Effect.sync(() => {
            args = next
            read()
          }),
        ).pipe(Effect.forkScoped)
      }),
    ),
)
