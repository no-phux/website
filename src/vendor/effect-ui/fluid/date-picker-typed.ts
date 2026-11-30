/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import {
  Calendar,
  Popover,
  DatePickerProps,
  DatePickerEvents,
  DatePickerChangeReason,
} from '@effect/ui-kit'
import { DateTime, Schema } from 'effect'
import { BindTextSegment, DateTextActions } from './date-picker-field.js'
import { parsePickerDay } from './date-picker-parse.js'

const Message = UiSchema.TaggedEnum({
  ...DateTextActions,
  Picked: { date: Schema.DateTimeUtc },
  Month: { month: Schema.DateTimeUtc },
  Close: { reason: DatePickerChangeReason },
})

/** Text edits keep focus at the field. Native Popover still owns dismissal and positioning. */
export const TypedDatePicker = Html.component({
  name: 'FluidTypedDatePicker',
  props: Schema.Struct({
    ...DatePickerProps.fields,
    label: Schema.String,
    placeholder: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({ draft: Schema.NullOr(Schema.String) }),
  message: Message,
  events: DatePickerEvents,
  restore: false,
}).make({
  init: () => ({ draft: null }),
  update: {
    Open: ($) =>
      $.props.disabled || $.props.open
        ? $.model
        : $.emit(DatePickerEvents.RequestedOpen({ reason: 'trigger-press' })),
    Typed: ($, { value }) => {
      const parsed = parsePickerDay(
        value,
        typeof $.props.locale === 'string' ? $.props.locale : $.props.locale?.[0],
        DateTime.toUtc($.props.today),
      )
      const next = $.props.open
        ? $.evolve({ draft: value })
        : $.evolve({ draft: value }).emit(
            DatePickerEvents.RequestedOpen({ reason: 'trigger-press' }),
          )
      return parsed === null
        ? next
        : next.emit(DatePickerEvents.RequestedMonth({ month: DateTime.startOf(parsed, 'month') }))
    },
    Commit: ($, { value }) => {
      const parsed = parsePickerDay(
        value,
        typeof $.props.locale === 'string' ? $.props.locale : $.props.locale?.[0],
        DateTime.toUtc($.props.today),
      )
      const next = $.evolve({ draft: null }).emit(
        DatePickerEvents.RequestedClose({ reason: 'day-press' }),
      )
      if ($.model.draft === null || $.props.disabled || $.props.readOnly) return next
      if (value.trim() === '') return next.emit(DatePickerEvents.Picked({ date: null }))
      return parsed === null ||
        ($.props.min !== undefined &&
          DateTime.isLessThan(parsed, DateTime.removeTime($.props.min))) ||
        ($.props.max !== undefined &&
          DateTime.isGreaterThan(parsed, DateTime.removeTime($.props.max)))
        ? next
        : next.emit(DatePickerEvents.Picked({ date: parsed }))
    },
    Cancel: ($) =>
      $.evolve({ draft: null }).emit(DatePickerEvents.RequestedClose({ reason: 'escape-key' })),
    Reset: ($) => $.evolve({ draft: null }),
    Picked: ($, { date }) =>
      $.evolve({ draft: null }).emit(
        DatePickerEvents.Picked({ date }),
        DatePickerEvents.RequestedClose({ reason: 'day-press' }),
      ),
    Month: ($, { month }) => $.emit(DatePickerEvents.RequestedMonth({ month })),
    Close: ($, { reason }) =>
      $.evolve({ draft: null }).emit(DatePickerEvents.RequestedClose({ reason })),
  },
  parts: (p, model) => {
    const props = p.props
    const inputId = p.id('input')
    const portalId = p.id('portal')
    const locale = typeof props.locale === 'string' ? props.locale : props.locale?.[0]
    const preview =
      model.draft === null ? null : parsePickerDay(model.draft, locale, DateTime.toUtc(props.today))
    const display =
      props.value === null
        ? ''
        : new Intl.DateTimeFormat(locale ?? 'en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            timeZone: 'UTC',
            ...(DateTime.getPartUtc(props.today, 'year') !==
            DateTime.getPartUtc(props.value, 'year')
              ? { year: 'numeric' }
              : {}),
          })
            .formatToParts(DateTime.toEpochMillis(props.value))
            .map((part, index, parts) =>
              part.type === 'literal' && parts[index - 1]?.type === 'weekday'
                ? part.value.replace(',', '')
                : part.value,
            )
            .join('')
    const input = p.part('input', (b) =>
      b
        .attrs({
          id: inputId,
          type: 'text',
          role: 'combobox',
          'aria-label': props.label,
          'aria-expanded': String(props.open),
          'aria-haspopup': 'dialog',
          'aria-controls': props.open ? portalId : undefined,
          autocomplete: 'off',
          spellcheck: 'false',
          size: '1',
          readonly: props.readOnly ? '' : undefined,
          placeholder: props.placeholder ?? 'Pick a date',
        })
        .disabled(props.disabled === true)
        .value(model.draft ?? display)
        .on('input', Message.Typed)
        .onMount(BindTextSegment({ portalId, open: props.open, display })),
    )
    return p.child(Popover, {
      props: {
        open: props.open && props.disabled !== true,
        initialFocus: false,
        triggerId: inputId,
        anchor: inputId,
        id: portalId,
        modal: false,
        side: 'bottom',
        align: 'start',
        sideOffset: 6,
        positionMethod: 'fixed',
      },
      onEmit: {
        RequestedOpen: () => Message.Open(),
        RequestedClose: ({ reason }) =>
          Message.Close({
            reason:
              reason === 'trigger-hover'
                ? 'trigger-press'
                : reason === 'close-press' || reason === 'close-watcher'
                  ? 'escape-key'
                  : reason,
          }),
        Settled: () => undefined,
      },
      parts: (popover) =>
        p.child(Calendar, {
          props: { ...props, value: preview ?? props.value },
          onEmit: { Picked: Message.Picked, RequestedMonth: Message.Month },
          parts: (calendar) => ({ ...calendar, input, text: model.draft ?? display, popover }),
        }),
    })
  },
})
