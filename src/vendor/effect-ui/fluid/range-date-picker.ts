/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
/* @license Calendar SVG data from Lucide 0.564.0. See NOTICE. */
import { type Component, Subscription, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Popover, PopoverDismissReason, RangeCalendar as NativeRangeCalendar } from '@effect/ui-kit'
import { DateTime, Schema, Stream } from 'effect'
import { calendarContent } from './calendar-parts.js'
import { sizeMap } from './lib/size.js'
import { cn } from './lib/utils.js'
import { popupShape, shapeMap } from './lib/shape.js'
import { datePickerLabelSizer } from './date-picker-label.js'
import { DatePickerTextField } from './date-picker-field.js'
import { parsePickerRange } from './date-picker-parse.js'
import { datePickerPresets } from './date-picker-presets.js'

export const DateRange = Schema.Struct({ start: Schema.DateTimeUtc, end: Schema.DateTimeUtc })
export type DateRange = typeof DateRange.Type
export const RangeDatePickerPreset = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  value: DateRange,
})
export const RangeDatePickerProps = Schema.Struct({
  value: Schema.NullOr(DateRange),
  open: Schema.Boolean,
  today: Schema.DateTimeUtc,
  label: Schema.String,
  id: Schema.optionalKey(Schema.String),
  placeholder: Schema.optionalKey(Schema.String),
  locale: Schema.optionalKey(Schema.String),
  months: Schema.optionalKey(Schema.Number),
  firstDayOfWeek: Schema.optionalKey(Schema.Literals([0, 1, 2, 3, 4, 5, 6])),
  showWeekNumber: Schema.optionalKey(Schema.Boolean),
  orientation: Schema.optionalKey(Schema.Literals(['auto', 'horizontal', 'vertical'])),
  variant: Schema.optionalKey(Schema.Literals(['outline', 'ghost'])),
  shape: Schema.optionalKey(Schema.Literals(['sharp', 'rounded', 'pill'])),
  booked: Schema.optionalKey(Schema.Array(Schema.DateTimeUtc)),
  name: Schema.optionalKey(Schema.String),
  commitOnSelection: Schema.optionalKey(Schema.Boolean),
  typeable: Schema.optionalKey(Schema.Boolean),

  min: Schema.optionalKey(Schema.DateTimeUtc),
  max: Schema.optionalKey(Schema.DateTimeUtc),
  disabled: Schema.optionalKey(Schema.Boolean),
  readOnly: Schema.optionalKey(Schema.Boolean),
  compact: Schema.optionalKey(Schema.Boolean),
  cellSize: Schema.optionalKey(Schema.Number),
  reducedMotion: Schema.optionalKey(Schema.Literals(['user', 'always', 'never'])),
  className: Schema.optionalKey(Schema.String),
  presets: Schema.optionalKey(Schema.Array(RangeDatePickerPreset)),
})
export type RangeDatePickerProps = typeof RangeDatePickerProps.Type
export const RangeDatePickerEvents = UiSchema.TaggedEnum({
  Committed: { value: DateRange },
  OpenChangeRequested: {
    open: Schema.Boolean,
    reason: Schema.Literals([...PopoverDismissReason.literals, 'apply', 'cancel']),
  },
})
const Message = UiSchema.TaggedEnum({
  Open: {},
  Close: { reason: Schema.Literals([...PopoverDismissReason.literals, 'cancel']) },
  Picked: { start: Schema.DateTimeUtc, end: Schema.DateTimeUtc },
  Preset: { value: DateRange },
  CalendarDayPressed: {},
  Month: { month: Schema.DateTimeUtc },
  Apply: {},
  Typed: { value: Schema.String },
  TypedCommit: { value: Schema.String },
  Sync: {},
})
const signature = (props: RangeDatePickerProps) =>
  props.value === null
    ? ''
    : `${DateTime.formatIsoDate(props.value.start)}/${DateTime.formatIsoDate(props.value.end)}`
const normalize = (value: DateRange | null) =>
  value === null
    ? null
    : {
        start: DateTime.removeTime(DateTime.min(value.start, value.end)),
        end: DateTime.removeTime(DateTime.max(value.start, value.end)),
      }
const initialMonth = (props: RangeDatePickerProps) =>
  DateTime.setPartsUtc(normalize(props.value)?.start ?? props.today, { day: 1 })
const withinBounds = (value: DateRange, props: RangeDatePickerProps) =>
  (props.min === undefined ||
    DateTime.isGreaterThanOrEqualTo(
      DateTime.removeTime(DateTime.min(value.start, value.end)),
      DateTime.removeTime(props.min),
    )) &&
  (props.max === undefined ||
    DateTime.isLessThanOrEqualTo(
      DateTime.removeTime(DateTime.max(value.start, value.end)),
      DateTime.removeTime(props.max),
    )) &&
  !props.booked?.some((booked) => {
    const day = DateTime.removeTime(booked)
    return (
      DateTime.isGreaterThanOrEqualTo(
        day,
        DateTime.removeTime(DateTime.min(value.start, value.end)),
      ) &&
      DateTime.isLessThanOrEqualTo(day, DateTime.removeTime(DateTime.max(value.start, value.end)))
    )
  })
const label = (props: RangeDatePickerProps) => {
  const value = normalize(props.value)
  if (value === null) return props.placeholder ?? 'Choose a date range'
  const currentYear = DateTime.getPartUtc(props.today, 'year')
  const withYear = [value.start, value.end].some(
    (date) => DateTime.getPartUtc(date, 'year') !== currentYear,
  )
  const formatter = new Intl.DateTimeFormat(props.locale ?? 'en-US', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  })
  return `${formatter.format(DateTime.toEpochMillis(value.start))} → ${formatter.format(DateTime.toEpochMillis(value.end))}`
}
const calendarIcon = <Msg>(h: Html.H<Msg>, compact: boolean) => {
  const size = String(sizeMap[compact ? 'compact' : 'default'].icon)
  return h.svg
    .attrs({
      xmlns: 'http://www.w3.org/2000/svg',
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    })
    .class('lucide lucide-calendar shrink-0 text-muted-foreground')
    .children(
      h.path.attr('d', 'M8 2v4'),
      h.path.attr('d', 'M16 2v4'),
      h.rect.attrs({ width: '18', height: '18', x: '3', y: '4', rx: '2' }),
      h.path.attr('d', 'M3 10h18'),
    )
}
/** Native state owns only the popup draft. A commit is a request; the parent owns accepted dates and open state. */
export const RangeDatePicker = Html.component({
  name: 'FluidRangeDatePicker',
  props: RangeDatePickerProps,
  model: Schema.Struct({
    draft: Schema.NullOr(DateRange),
    month: Schema.DateTimeUtc,
    generation: Schema.Number,
    textGeneration: Schema.Number,
    signature: Schema.String,
  }),
  message: Message,
  events: RangeDatePickerEvents,
  slots: ['clear'],
  restore: false,
}).make({
  init: ({ props }) => ({
    draft: normalize(props.value),
    month: initialMonth(props),
    generation: 0,
    textGeneration: 0,
    signature: signature(props),
  }),
  update: {
    Open: ($) =>
      $.props.disabled
        ? $.model
        : $.evolve({
            draft: normalize($.props.value),
            month: initialMonth($.props),
            generation: $.model.generation + 1,
          }).emit(
            RangeDatePickerEvents.OpenChangeRequested({ open: true, reason: 'trigger-press' }),
          ),
    Close: ($, { reason }) =>
      $.evolve({
        draft: normalize($.props.value),
        generation: $.model.generation + 1,
        textGeneration: $.model.textGeneration + 1,
      }).emit(RangeDatePickerEvents.OpenChangeRequested({ open: false, reason })),
    CalendarDayPressed: ($) => $.evolve({ textGeneration: $.model.textGeneration + 1 }),
    Picked: ($, value) => {
      const draft = normalize(value)
      if ($.props.disabled || $.props.readOnly || draft === null || !withinBounds(draft, $.props))
        return $.model
      const picked = $.evolve({ draft })
      return $.props.commitOnSelection
        ? picked
            .emit(RangeDatePickerEvents.Committed({ value: draft }))
            .emit(RangeDatePickerEvents.OpenChangeRequested({ open: false, reason: 'apply' }))
        : picked
    },
    Preset: ($, { value }) =>
      $.props.disabled || $.props.readOnly || !withinBounds(value, $.props)
        ? $.model
        : $.props.commitOnSelection
          ? $.evolve({ textGeneration: $.model.textGeneration + 1 })
              .emit(RangeDatePickerEvents.Committed({ value }))
              .emit(RangeDatePickerEvents.OpenChangeRequested({ open: false, reason: 'apply' }))
          : $.evolve({
              draft: normalize(value),
              month: DateTime.setPartsUtc(value.start, { day: 1 }),
              generation: $.model.generation + 1,
              textGeneration: $.model.textGeneration + 1,
            }),
    Typed: ($, { value }) => {
      const range = parsePickerRange(value, $.props.locale, $.props.today)
      return range === null || !withinBounds(range, $.props)
        ? $.model
        : $.evolve({
            draft: range,
            month: DateTime.startOf(range.start, 'month'),
          })
    },
    TypedCommit: ($, { value }) => {
      const range = parsePickerRange(value, $.props.locale, $.props.today)
      return $.props.disabled || $.props.readOnly || range === null || !withinBounds(range, $.props)
        ? $.emit(RangeDatePickerEvents.OpenChangeRequested({ open: false, reason: 'cancel' }))
        : $.emit(RangeDatePickerEvents.Committed({ value: range })).emit(
            RangeDatePickerEvents.OpenChangeRequested({ open: false, reason: 'apply' }),
          )
    },
    Month: ($, { month }) => $.evolve({ month }),
    Apply: ($) =>
      $.props.disabled ||
      $.props.readOnly ||
      $.model.draft === null ||
      !withinBounds($.model.draft, $.props)
        ? $.model
        : $.emit(RangeDatePickerEvents.Committed({ value: $.model.draft })).emit(
            RangeDatePickerEvents.OpenChangeRequested({ open: false, reason: 'apply' }),
          ),
    Sync: ($) =>
      $.evolve({
        draft: normalize($.props.value),
        month: initialMonth($.props),
        generation: $.model.generation + 1,
        signature: signature($.props),
      }),
  },
  subscriptions: ({ props, model }) =>
    signature(props) !== model.signature
      ? [Subscription.make('accepted-range', [signature(props)], () => Stream.make(Message.Sync()))]
      : [],
  view: (h, model) =>
    Popover(h, {
      key: 'popup',
      props: {
        open: h.props.open && h.props.disabled !== true,
        side: 'bottom',
        align: 'start',
        sideOffset: 6,
        positionMethod: 'fixed',
        modal: false,
        ...(h.props.typeable
          ? {
              anchor: h.id('date-input'),
              triggerId: h.id('date-input'),
              id: h.id('date-portal'),
              initialFocus: false,
            }
          : {}),
      },
      onEmit: {
        RequestedOpen: () => Message.Open(),
        RequestedClose: ({ reason }) => Message.Close({ reason }),
        Settled: () => undefined,
      },
      view: (popover) => {
        const placeholder = h.props.placeholder ?? 'Pick dates'
        const display = h.props.value === null ? '' : label(h.props)
        const root = h.div
          .class(
            cn(
              'inline-flex items-center',
              h.props.disabled && 'pointer-events-none opacity-50',
              h.props.variant === 'outline' &&
                cn(
                  'gap-0.5 border border-border p-0.5',
                  h.props.compact ? 'min-w-32' : 'min-w-40',
                  shapeMap[h.props.shape ?? 'rounded'].input,
                ),
              h.props.className,
            ),
          )
          .attrs({ 'data-slot': 'range-date-picker' })
        const render = (field?: Component.Headless.Parts<typeof DatePickerTextField>) =>
          (field ? field.scope(root) : root).children(
            field
              ? h.span
                  .attrs({ 'data-slot': 'date-picker-trigger' })
                  .class(
                    cn(
                      'inline-flex items-center gap-1.5 rounded px-2 hover:bg-hover focus-within:ring-1 focus-within:ring-[color:var(--focus-ring,#6B97FF)]',
                      h.props.compact ? 'h-6 text-[12px]' : 'h-7 text-[13px]',
                      h.props.variant === 'outline' &&
                        (h.props.compact ? 'h-[22px] flex-1' : 'h-[30px] flex-1'),
                    ),
                  )
                  .children(
                    h.props.variant !== 'ghost' && calendarIcon(h, h.props.compact === true),
                    h.span
                      .attr('data-slot', 'date-picker-text-segment')
                      .class('relative inline-grid min-w-0 text-left tabular-nums')
                      .children(
                        datePickerLabelSizer(h, {
                          today: h.props.today,
                          dates:
                            h.props.value === null ? [] : [h.props.value.start, h.props.value.end],
                          locale: h.props.locale,
                          range: true,
                          reserveYear: true,
                        }),
                        h.span
                          .attr('aria-hidden', 'true')
                          .class('invisible col-start-1 row-start-1 whitespace-pre')
                          .children(placeholder),
                        field.input(
                          h.input.class(
                            'col-start-1 row-start-1 w-full min-w-0 rounded-none bg-transparent p-0 text-left text-inherit outline-none placeholder:text-muted-foreground',
                          ),
                        ),
                      ),
                  )
              : popover
                  .trigger({
                    disabled: h.props.disabled,
                    element: h.button
                      .attr('id', h.props.id)
                      .attr('aria-label', h.props.label)
                      .attrs({ 'data-slot': 'date-picker-trigger' })
                      .class(
                        cn(
                          'group/date-picker relative inline-flex items-center gap-2 border border-border bg-transparent p-0.5 rounded-lg min-w-[160px] text-[13px] outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] disabled:opacity-50 disabled:cursor-default',
                          h.props.variant === 'ghost' && 'border-transparent hover:bg-hover',
                          h.props.shape !== undefined && shapeMap[h.props.shape].input,
                          h.props.compact ? 'h-7' : 'h-8',
                          h.props.variant === 'outline' &&
                            cn(
                              'min-w-0 flex-1 gap-1.5 border-0 hover:bg-hover',
                              h.props.compact ? 'h-[22px] px-1.5' : 'h-[30px] px-2',
                              {
                                sharp: 'rounded-none',
                                rounded: 'rounded-[5px]',
                                pill: 'rounded-[17px]',
                              }[h.props.shape ?? 'rounded'],
                            ),
                        ),
                      ),
                  })
                  .children(
                    h.props.variant === 'outline'
                      ? calendarIcon(h, h.props.compact === true)
                      : h.props.variant !== 'ghost' &&
                          h.span.class('px-2').children(calendarIcon(h, h.props.compact === true)),
                    h.span
                      .class(
                        cn(
                          'inline-grid items-center whitespace-nowrap text-left tabular-nums',
                          h.props.variant === 'ghost'
                            ? 'px-2'
                            : h.props.variant === undefined && 'pr-2',
                        ),
                      )
                      .children(
                        h.span
                          .class(
                            cn(
                              'col-start-1 row-start-1 [text-box:trim-both_cap_alphabetic]',
                              h.props.value === null && 'text-muted-foreground',
                            ),
                          )
                          .children(label(h.props)),
                        datePickerLabelSizer(h, {
                          today: h.props.today,
                          dates:
                            h.props.value === null ? [] : [h.props.value.start, h.props.value.end],
                          locale: h.props.locale,
                          range: true,
                        }),
                      ),
                  ),
            h.props.variant === 'outline' && h.props.value !== null && h.slots.clear,
            h.props.name !== undefined &&
              h.input
                .attrs({ type: 'hidden', name: h.props.name })
                .disabled(h.props.disabled === true)
                .value(
                  h.props.value === null
                    ? ''
                    : `${DateTime.formatIsoDate(h.props.value.start)}/${DateTime.formatIsoDate(h.props.value.end)}`,
                ),
            popover.portal(h.dialog)?.children(
              popover.positioner(h.div.class('z-50 max-w-[calc(100vw-16px)]')).children(
                popover
                  .popup(
                    h.div
                      .attrs({
                        'data-slot': 'date-picker-popup',
                        'data-reduced-motion': h.props.reducedMotion ?? 'user',
                      })
                      .class(
                        cn(
                          'fluid-date-popup select-none bg-surface-3 p-1 text-foreground shadow-surface-3 outline-none max-h-[min(560px,var(--available-height,560px))] overflow-y-auto',
                          popupShape(h.props.shape ?? 'rounded').container,
                        ),
                      ),
                  )
                  .children(
                    popover.title(h.h2.class('sr-only')).children(h.props.label),
                    NativeRangeCalendar(h, {
                      key: `draft-${model.generation}`,
                      props: {
                        value: model.draft,
                        month: model.month,
                        today: h.props.today,
                        months: h.props.months ?? 2,
                        locale: h.props.locale ?? 'en-US',
                        firstDayOfWeek:
                          h.props.firstDayOfWeek ?? (h.props.showWeekNumber ? 1 : undefined),
                        min: h.props.min,
                        max: h.props.max,
                        disabled: h.props.disabled,
                        readOnly: h.props.readOnly,
                      },
                      onEmit: { Picked: Message.Picked, RequestedMonth: Message.Month },
                      view: (calendar) =>
                        h.div.children(
                          h.div
                            .class(
                              cn(
                                'flex max-sm:flex-col',
                                h.props.orientation === 'vertical' && 'flex-col',
                              ),
                            )
                            .children(
                              datePickerPresets(h, {
                                props: h.props,
                                value: h.props.value,
                                onPick: (value) => Message.Preset({ value }),
                                allowed: (value) => withinBounds(value, h.props),
                              }),
                              calendarContent(h, calendar, {
                                ...h.props,
                                ...(field ? { onDayPress: Message.CalendarDayPressed() } : {}),
                                booked: (date) =>
                                  h.props.booked?.some(
                                    (value) =>
                                      DateTime.formatIsoDate(value) ===
                                      DateTime.formatIsoDate(date),
                                  ) ?? false,
                              }),
                            ),
                          !h.props.commitOnSelection &&
                            h.div
                              .class(
                                'flex items-center justify-end gap-2 border-t border-border mt-2 pt-2',
                              )
                              .children(
                                h.button
                                  .attrs({ type: 'button', 'data-slot': 'date-picker-cancel' })
                                  .class(
                                    'rounded-md px-3 py-1.5 text-[13px] hover:bg-foreground/8 outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
                                  )
                                  .on('click', Message.Close({ reason: 'cancel' }))
                                  .children('Cancel'),
                                h.button
                                  .attrs({ type: 'button', 'data-slot': 'date-picker-apply' })
                                  .disabled(
                                    calendar.anchor !== null ||
                                      model.draft === null ||
                                      h.props.disabled === true ||
                                      h.props.readOnly === true ||
                                      !withinBounds(model.draft, h.props),
                                  )
                                  .class(
                                    'rounded-md px-3 py-1.5 text-[13px] bg-foreground text-background outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] disabled:opacity-40 disabled:cursor-default',
                                  )
                                  .on('click', Message.Apply())
                                  .children('Apply'),
                              ),
                        ),
                    }),
                  ),
              ),
            ),
          )
        return h.props.typeable
          ? DatePickerTextField(h, {
              key: 'date-text',
              props: {
                id: h.id('date-input'),
                portalId: h.id('date-portal'),
                label: h.props.label,
                display,
                editKey: `${model.textGeneration}:${display}`,
                placeholder,
                open: h.props.open,
                disabled: h.props.disabled === true,
                readOnly: h.props.readOnly === true,
              },
              onEmit: {
                Typed: Message.Typed,
                Committed: Message.TypedCommit,
                Cancelled: () => Message.Close({ reason: 'escape-key' }),
                OpenRequested: () => (h.props.open ? undefined : Message.Open()),
              },
              view: render,
            })
          : render()
      },
    }),
})
