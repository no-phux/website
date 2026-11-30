import { Mount } from '@effect/ui'
import { Effect, Queue, Schema, Stream } from 'effect'

function resets<A>(
  element: HTMLInputElement | HTMLFieldSetElement,
  initial: A,
  changes: Stream.Stream<A>,
  synchronize: (value: A) => void,
) {
  const documentWindow = element.ownerDocument.defaultView
  if (documentWindow === null) return Stream.empty
  let current = initial
  return Stream.callback<A>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        let active = true
        const form = element.form
        const pending = new Set<number>()
        const change = () =>
          documentWindow.queueMicrotask(() => {
            if (active) synchronize(current)
          })
        const reset = (event: Event) => {
          const timer = documentWindow.setTimeout(() => {
            pending.delete(timer)
            if (active && !event.defaultPrevented) Queue.offerUnsafe(queue, initial)
          }, 0)
          pending.add(timer)
        }
        element.addEventListener('change', change)
        form?.addEventListener('reset', reset)
        return () => {
          active = false
          for (const timer of pending) documentWindow.clearTimeout(timer)
          pending.clear()
          element.removeEventListener('change', change)
          form?.removeEventListener('reset', reset)
        }
      }),
      (dispose) => Effect.sync(dispose),
    ).pipe(
      Effect.andThen(
        Effect.forkScoped(
          Stream.runForEach(changes, (args) =>
            Effect.sync(() => {
              current = args
              synchronize(args)
            }),
          ),
        ),
      ),
    ),
  )
}

/** Reads cancellation in the next task so all native reset listeners have run. */
export const CheckboxReset = Mount.makeStream(
  'FluidCheckbox/NativeReset',
  { args: { checked: Schema.Boolean, indeterminate: Schema.Boolean } },
  (input: HTMLInputElement, initial, changes) => {
    input.defaultChecked = initial.checked
    return resets(input, initial, changes, (args) => {
      input.indeterminate = args.indeterminate
    })
  },
)

export const RadioGroupReset = Mount.makeStream(
  'FluidRadioGroup/NativeReset',
  { args: { value: Schema.NullOr(Schema.String) } },
  (fieldset: HTMLFieldSetElement, initial, changes) => {
    for (const input of fieldset.querySelectorAll<HTMLInputElement>('input[type="radio"]')) {
      input.defaultChecked = input.value === initial.value
    }
    return resets(fieldset, initial, changes, () => {})
  },
)
