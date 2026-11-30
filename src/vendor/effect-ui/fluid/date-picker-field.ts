/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { Component, Mount, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Effect, Queue, Schema, Stream } from 'effect'

const TextActions = {
  Typed: { value: Schema.String },
  Cancel: {},
  Open: {},
  Reset: {},
}
export const DateTextActions = { ...TextActions, Commit: { value: Schema.String } }
const Message = UiSchema.TaggedEnum(DateTextActions)
const FieldMessage = UiSchema.TaggedEnum({
  ...TextActions,
  Confirm: {},
  FocusLeft: { within: Schema.Boolean, disabled: Schema.Boolean },
})
const FieldEvents = UiSchema.TaggedEnum({
  Typed: { value: Schema.String },
  Committed: { value: Schema.String },
  Cancelled: {},
  OpenRequested: {},
})
const TextEdit = Schema.Struct({ value: Schema.String, key: Schema.String })
const currentEdit = (edit: typeof TextEdit.Type | null, key: string) =>
  edit?.key === key ? edit.value : null
export const BindTextSegment = Mount.makeStream(
  'FluidDatePicker/TextSegment',
  {
    args: {
      portalId: Schema.String,
      open: Schema.Boolean,
      display: Schema.String,
      focusOnly: Schema.optionalKey(Schema.Boolean),
    },
  },
  (input: HTMLInputElement, initial, changes) =>
    Stream.callback<typeof Message.Type>((queue) =>
      Effect.gen(function* () {
        let { portalId, display, open } = initial
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            const publish = (message: typeof Message.Type) => Queue.offerUnsafe(queue, message)
            let keyboardArrival = false
            const keyboard = (event: KeyboardEvent) => {
              keyboardArrival = event.key === 'Tab'
            }
            const pointer = () => {
              keyboardArrival = false
            }
            const focused = () => {
              input.select()
              if (keyboardArrival) publish(Message.Open())
              keyboardArrival = false
            }
            const clicked = () => publish(Message.Open())
            const key = (event: KeyboardEvent) => {
              if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return
              event.preventDefault()
              event.stopPropagation()
              publish(
                event.key === 'Enter' ? Message.Commit({ value: input.value }) : Message.Cancel(),
              )
            }
            const blur = (event: FocusEvent) => {
              const portal = input.ownerDocument.getElementById(portalId)
              if (event.relatedTarget instanceof Node && portal?.contains(event.relatedTarget))
                return
              publish(Message.Commit({ value: input.value }))
            }
            input.ownerDocument.addEventListener('keydown', keyboard, true)
            input.ownerDocument.addEventListener('pointerdown', pointer, true)
            input.addEventListener('focus', focused)
            if (!initial.focusOnly) {
              input.addEventListener('click', clicked)
              input.addEventListener('keydown', key)
              input.addEventListener('blur', blur)
            }
            return () => {
              input.ownerDocument.removeEventListener('keydown', keyboard, true)
              input.ownerDocument.removeEventListener('pointerdown', pointer, true)
              input.removeEventListener('focus', focused)
              if (!initial.focusOnly) {
                input.removeEventListener('click', clicked)
                input.removeEventListener('keydown', key)
                input.removeEventListener('blur', blur)
              }
            }
          }),
          (release) => Effect.sync(release),
        )
        yield* Stream.runForEach(changes, (next) =>
          Effect.sync(() => {
            const reset =
              (!next.focusOnly && display !== next.display) ||
              (open &&
                !next.open &&
                (next.focusOnly || input.ownerDocument.activeElement !== input))
            portalId = next.portalId
            display = next.display
            open = next.open
            if (reset) Queue.offerUnsafe(queue, Message.Reset())
          }),
        ).pipe(Effect.forkScoped)
      }),
    ),
)

/** An editable date segment and the focus boundary it shares with its calendar. */
export const DatePickerTextField = Html.component({
  name: 'FluidDatePickerTextField',
  props: Schema.Struct({
    id: Schema.String,
    portalId: Schema.String,
    label: Schema.String,
    display: Schema.String,
    editKey: Schema.String,
    placeholder: Schema.String,
    open: Schema.Boolean,
    disabled: Schema.Boolean,
    readOnly: Schema.Boolean,
  }),
  model: Schema.Struct({ draft: Schema.NullOr(TextEdit) }),
  message: FieldMessage,
  events: FieldEvents,
  restore: false,
}).make({
  init: () => ({ draft: null }),
  update: {
    Typed: ($, { value }) => {
      const next = $.evolve({ draft: { value, key: $.props.editKey } })
      return $.props.open
        ? next.emit(FieldEvents.Typed({ value }))
        : next.emit(FieldEvents.OpenRequested(), FieldEvents.Typed({ value }))
    },
    FocusLeft: ($, { within, disabled }) => {
      if (within || $.model.draft === null) return $.model
      const next = $.evolve({ draft: null })
      const value = currentEdit($.model.draft, $.props.editKey)
      return disabled || $.props.disabled || $.props.readOnly || value === null
        ? next
        : next.emit(FieldEvents.Committed({ value }))
    },
    Confirm: ($) => {
      const next = $.evolve({ draft: null })
      if ($.props.disabled || $.props.readOnly) return next
      const value = currentEdit($.model.draft, $.props.editKey)
      return value === null
        ? next.emit(FieldEvents.Cancelled())
        : next.emit(FieldEvents.Committed({ value }))
    },
    Cancel: ($) => $.evolve({ draft: null }).emit(FieldEvents.Cancelled()),
    Open: ($) => ($.props.disabled ? $.model : $.emit(FieldEvents.OpenRequested())),
    Reset: ($) => ($.props.open ? $.model : $.evolve({ draft: null })),
  },
  parts: (p, model) => ({
    scope: p.part('div', (b) => b.on('focusout', FieldMessage.FocusLeft)),
    input: p.part('input', (b) =>
      b
        .attrs({
          id: p.props.id,
          type: 'text',
          role: 'combobox',
          'aria-label': p.props.label,
          'aria-expanded': String(p.props.open),
          'aria-haspopup': 'dialog',
          'aria-controls': p.props.open ? p.props.portalId : undefined,
          autocomplete: 'off',
          spellcheck: 'false',
          size: '1',
          placeholder: p.props.placeholder,
        })
        .disabled(p.props.disabled)
        .attr('readonly', p.props.readOnly ? '' : undefined)
        .value(currentEdit(model.draft, p.props.editKey) ?? p.props.display)
        .on('input', FieldMessage.Typed)
        .on('click', FieldMessage.Open())
        .on(
          'keydown',
          ({ key, composing }) =>
            composing || p.props.disabled
              ? undefined
              : key === 'Enter'
                ? FieldMessage.Confirm()
                : key === 'Escape'
                  ? FieldMessage.Cancel()
                  : undefined,
          { preventDefault: true },
        )
        .onMount(
          BindTextSegment({
            portalId: p.props.portalId,
            open: p.props.open,
            display: p.props.display,
            focusOnly: true,
          }).pipe(
            Mount.map((message) =>
              message._tag === 'Open' || message._tag === 'Reset' ? message : Component.noop,
            ),
          ),
        ),
    ),
  }),
})
