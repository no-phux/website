/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Combobox } from '@effect/ui-kit'
import { Schema } from 'effect'
import { cn } from './lib/utils.js'
import { sizeMap } from './lib/size.js'
import { shapeMap } from './lib/shape.js'
import { panelClass, positionerClass, rowClass } from './native-menu.js'

export const ClockTime = Schema.String.check(Schema.isPattern(/^(?:[01]\d|2[0-3]):[0-5]\d$/u))
export const TimeRange = Schema.Struct({ start: ClockTime, end: ClockTime })
export type TimeRange = typeof TimeRange.Type
export const LastMinute = 24 * 60 - 1
const Duration = (minutes: number) => {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours === 0 ? `${rest}min` : rest === 0 ? `${hours}h` : `${hours}h ${rest}min`
}
export const clockMinutes = (value: string | null | undefined) =>
  value && Schema.is(ClockTime)(value)
    ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
    : null
export const clockValue = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

function parseClock(text: string): number | null {
  const normalized = text
    .trim()
    .toLowerCase()
    .replaceAll('.', ':')
    .replace(/\b([ap]):m:?$/u, '$1m')
  const compact = /^(\d{3,4})\s*([ap]m?)?$/u.exec(normalized)
  const digits = compact?.[1]?.padStart(4, '0')
  if (digits) return parseClock(digits.slice(0, 2) + ':' + digits.slice(2) + (compact?.[2] ?? ''))
  const parts = /^(\d{1,2})(?::(\d{1,2}))?\s*([ap]m?)?$/u.exec(normalized)
  if (parts === null) return null
  const hour = Number(parts[1])
  const minute = parts[2] === undefined ? 0 : Number(parts[2])
  const half = parts[3]
  if (minute > 59) return null
  if (half === undefined) return hour < 24 ? hour * 60 + minute : null
  if (hour === 0 || hour > 12) return null
  return (hour % 12) * 60 + (half.startsWith('p') ? 720 : 0) + minute
}
const Props = Schema.Struct({
  label: Schema.String,
  placeholder: Schema.String,
  value: Schema.NullOr(ClockTime),
  after: Schema.optional(Schema.Number),
  step: Schema.Number,
  locale: Schema.optional(Schema.String),
  hourCycle: Schema.optional(Schema.Literals([12, 24])),
  shape: Schema.optional(Schema.Literals(['sharp', 'rounded', 'pill'])),
  compact: Schema.Boolean,
  outline: Schema.Boolean,
  rangeSegment: Schema.Boolean,
  arrow: Schema.optionalKey(Schema.Boolean),
  disabled: Schema.Boolean,
  motion: Schema.optional(Schema.Literals(['user', 'always', 'never'])),
})
const Message = UiSchema.TaggedEnum({
  Typed: { value: Schema.String },
  Picked: { value: Schema.String },
  Open: {},
  Close: { reason: Schema.String },
  Enter: {},
})
const Event = UiSchema.TaggedEnum({ Committed: { value: ClockTime } })

export const DatePickerTimeSlot = Html.component({
  name: 'FluidDatePickerTimeSlot',
  props: Props,
  model: Schema.Struct({
    open: Schema.Boolean,
    draft: Schema.NullOr(Schema.String),
  }),
  message: Message,
  events: Event,
  restore: false,
}).make({
  init: () => ({ open: false, draft: null }),
  update: ($, message) => {
    if ($.props.disabled) return $.evolve({ open: false, draft: null })
    if (message._tag === 'Open') return $.evolve({ open: true })
    if (message._tag === 'Typed') return $.evolve({ draft: message.value })
    const next = $.evolve({ open: false, draft: null })
    if (
      message._tag === 'Close' &&
      message.reason !== 'focus-out' &&
      message.reason !== 'outside-press'
    )
      return next
    const proposed =
      message._tag === 'Picked' ? clockMinutes(message.value) : parseClock($.model.draft ?? '')
    return proposed === null || proposed <= ($.props.after ?? -1)
      ? next
      : next.emit(Event.Committed({ value: clockValue(proposed) }))
  },
  view: (h, model) => {
    const props = h.props
    const presentation = {
      shape: props.shape ?? 'rounded',
      size: props.compact ? ('compact' as const) : ('default' as const),
      reducedMotion: props.motion ?? 'user',
    }
    const size = sizeMap[presentation.size]
    const segmentShape = props.outline
      ? { sharp: 'rounded-none', rounded: 'rounded-[5px]', pill: 'rounded-[17px]' }[
          presentation.shape
        ]
      : shapeMap[presentation.shape].item
    const segmentHeight = props.outline ? (props.compact ? 'h-[22px]' : 'h-[30px]') : size.control
    const time = new Intl.DateTimeFormat(props.locale ?? 'en-US', {
      hour: props.hourCycle === 24 ? '2-digit' : 'numeric',
      minute: '2-digit',
      hourCycle: props.hourCycle === 24 ? 'h23' : props.hourCycle === 12 ? 'h12' : undefined,
      timeZone: 'UTC',
    })
    const format = (minutes: number) => time.format(minutes * 60 * 1_000)
    const step = Math.max(1, Math.round(props.step))
    const start = props.after === undefined ? 0 : Math.min(props.after + step, LastMinute)
    const choices = new Set<number>()
    if (start > (props.after ?? -1))
      for (let minute = start; minute <= LastMinute; minute += step) choices.add(minute)
    const accepted = clockMinutes(props.value)
    if (accepted !== null && accepted > (props.after ?? -1)) choices.add(accepted)
    const times = Array.from(choices).sort((left, right) => left - right)
    const items = times.map((minutes) => ({ value: clockValue(minutes), label: format(minutes) }))
    const display = model.draft ?? (accepted === null ? '' : format(accepted))
    const longest = items.reduce(
      (label, item) => (item.label.length > label.length ? item.label : label),
      props.placeholder,
    )
    const sampleLabels = new Set([display || props.placeholder, longest, format(720)])
    return Combobox(h, {
      key: 'time-slot',
      props: {
        open: model.open && !props.disabled,
        inputValue: display,
        value: props.value,
        items,
        filteredItems: items,
        disabled: props.disabled,
        modal: false,
        openOnInputClick: true,
        clearOnEscape: false,
        highlightItemOnHover: false,
        sideOffset: 6,
      },
      onEmit: {
        Highlighted: () => undefined,
        RequestedOpen: () => Message.Open(),
        RequestedInputValue: ({ inputValue }) => Message.Typed({ value: inputValue }),
        RequestedClose: ({ reason }) => Message.Close({ reason }),
        Picked: ({ value }) => (typeof value === 'string' ? Message.Picked({ value }) : undefined),
        Settled: () => undefined,
      },
      view: (parts) =>
        h.div
          .attrs({ 'data-slot': 'date-picker-time', 'data-fluid-hover-index': props.label })
          .class('relative z-[1] min-w-0')
          .children(
            parts
              .inputGroup(h.div)
              .class(
                cn(
                  'inline-flex min-w-0 items-center has-focus-visible:ring-1 has-focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
                  props.compact ? 'gap-1 px-1.5' : 'gap-1.5 px-2',
                  props.rangeSegment && 'max-sm:px-1.5',
                  segmentHeight,
                  segmentShape,
                ),
              )
              .children(
                h.svg
                  .attrs({
                    'aria-hidden': 'true',
                    width: String(size.icon),
                    height: String(size.icon),
                    viewBox: '0 0 24 24',
                    fill: 'none',
                    stroke: 'currentColor',
                    'stroke-width': '1.5',
                    'stroke-linecap': 'round',
                    'stroke-linejoin': 'round',
                  })
                  .class('shrink-0 text-muted-foreground')
                  .children(
                    props.arrow
                      ? h.path.attr('d', 'M5 12h14m-7-7 7 7-7 7')
                      : [
                          h.circle.attrs({ cx: '12', cy: '12', r: '10' }),
                          h.path.attr('d', 'M12 6v6l4 2'),
                        ],
                  ),
                h.span.class(cn('inline-grid min-w-0 tabular-nums', size.field)).children(
                  [...sampleLabels].map((label) =>
                    h.span
                      .key(label)
                      .attr('aria-hidden', 'true')
                      .class('invisible col-start-1 row-start-1 whitespace-pre')
                      .children(label),
                  ),
                  parts
                    .input(h.input)
                    .attrs({ 'aria-label': props.label, placeholder: props.placeholder, size: '1' })
                    .class(
                      'col-start-1 row-start-1 w-full min-w-0 rounded-none bg-transparent p-0 text-foreground outline-none placeholder:text-muted-foreground',
                    )
                    .on(
                      'keydown',
                      ({ key, composing }) =>
                        key === 'Enter' && !composing && parts.highlighted === null
                          ? Message.Enter()
                          : undefined,
                      { preventDefault: true },
                    ),
                ),
                props.after !== undefined &&
                  accepted !== null &&
                  accepted > props.after &&
                  h.span
                    .attr('data-slot', 'date-picker-duration')
                    .class(
                      cn(
                        'shrink-0 whitespace-nowrap text-muted-foreground',
                        size.text,
                        (model.open || model.draft !== null) && 'invisible',
                      ),
                    )
                    .children(Duration(accepted - props.after)),
              ),
            parts
              .positioner(h.div)
              .class(positionerClass)
              .children(
                parts
                  .popup(h.div)
                  .class(panelClass(presentation))
                  .children(
                    parts
                      .list(h.div)
                      .attr('aria-label', props.label)
                      .class('max-h-56 overflow-y-auto')
                      .children(
                        parts.items.map((item) =>
                          parts
                            .item({ element: h.div, value: item.value })
                            .class(rowClass(presentation))
                            .children(
                              h.span.class('text-foreground tabular-nums').children(item.label),
                              props.after !== undefined &&
                                h.span
                                  .class('text-muted-foreground opacity-60 tabular-nums')
                                  .children(
                                    Duration(
                                      (clockMinutes(item.value) ?? props.after) - props.after,
                                    ),
                                  ),
                            ),
                        ),
                      ),
                  ),
              ),
          ),
    })
  },
})
