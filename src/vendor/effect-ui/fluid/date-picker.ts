/* @license Calendar SVG data from Lucide 0.564.0. See NOTICE. */
/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import { DatePicker as NativeDatePicker } from '@effect/ui-kit'
import type {
  DatePickerProps as NativeDatePickerProps,
  DatePickerChangeReason,
} from '@effect/ui-kit'
import type { Html } from '@effect/ui/html'
import { DateTime } from 'effect'
import { calendarContent, type CalendarAppearance } from './calendar-parts.js'
import {
  DatePickerTimeSlot,
  clockMinutes,
  clockValue,
  LastMinute,
  type TimeRange,
} from './date-picker-time.js'
import { ObserveFluidHover, fluidHoverClasses } from './fluid-hover-motion.js'
import { datePickerLabelSizer } from './date-picker-label.js'
import { TypedDatePicker } from './date-picker-typed.js'
import { popupShape, shapeMap } from './lib/shape.js'
import { sizeMap } from './lib/size.js'
import { cn } from './lib/utils.js'
export { DatePicker as DatePickerHeadless } from '@effect/ui-kit'
export { ClockTime, TimeRange } from './date-picker-time.js'
export interface DatePickerProps<Msg> extends NativeDatePickerProps, CalendarAppearance<Msg> {
  readonly key: string
  readonly label: string
  readonly placeholder?: string
  readonly variant?: 'outline' | 'ghost'
  readonly typeable?: boolean
  readonly clearable?: boolean
  readonly name?: string
  readonly time?: string | null
  readonly timeRange?: TimeRange | null
  readonly step?: number
  readonly hourCycle?: 12 | 24
  readonly onTimeChange?: (time: string | null) => NoInfer<Msg>
  readonly onTimeRangeChange?: (range: TimeRange | null) => NoInfer<Msg>
  readonly onClear?: () => NoInfer<Msg>
  readonly onPicked: (date: DateTime.Utc | null) => NoInfer<Msg>
  readonly onRequestedMonth: (month: DateTime.Utc) => NoInfer<Msg>
  readonly onRequestedOpen: (open: boolean, reason: DatePickerChangeReason) => NoInfer<Msg>
}
function formattedDate(
  props: Pick<DatePickerProps<never>, 'today' | 'value' | 'locale' | 'placeholder'>,
) {
  if (props.value === null) return props.placeholder ?? 'Pick a date'
  const parts = new Intl.DateTimeFormat(
    typeof props.locale === 'string' ? props.locale : [...(props.locale ?? ['en-US'])],
    {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      ...(DateTime.getPartUtc(props.today, 'year') === DateTime.getPartUtc(props.value, 'year')
        ? {}
        : { year: 'numeric' }),
      timeZone: 'UTC',
    },
  ).formatToParts(DateTime.toEpochMillis(props.value))
  return parts
    .map((part, index) =>
      part.type === 'literal' && parts[index - 1]?.type === 'weekday'
        ? part.value.replace(',', '')
        : part.value,
    )
    .join('')
}

function formValue(props: Pick<DatePickerProps<never>, 'value' | 'time' | 'timeRange'>) {
  if (props.value === null) return ''
  const date = DateTime.formatIsoDate(props.value)
  if (props.timeRange !== undefined)
    return props.timeRange === null
      ? ''
      : `${date}T${props.timeRange.start}/${date}T${props.timeRange.end}`
  if (props.time !== undefined) return props.time === null ? '' : `${date}T${props.time}`
  return date
}

const calendarIcon = <Msg>(h: Html.H<Msg>, compact: boolean) =>
  h.svg
    .attrs({
      width: compact ? '14' : '16',
      height: compact ? '14' : '16',
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    })
    .class('shrink-0 text-muted-foreground')
    .children(
      h.path.attr('d', 'M8 2v4M16 2v4M3 10h18'),
      h.rect.attrs({ x: '3', y: '4', width: '18', height: '18', rx: '2' }),
    )

/** Parent accepts date/month/open requests; native scoped resources own dismissal and focus return. */
export function DatePicker<Msg>(h: Html.H<Msg>, props: DatePickerProps<Msg>) {
  const legacy = props.variant === undefined
  const outline = props.variant === 'outline'
  const typeable = props.typeable ?? legacy
  const compact = props.compact === true
  const size = sizeMap[compact ? 'compact' : 'default']
  const shape = shapeMap[props.shape ?? 'rounded']
  const timed = props.time !== undefined || props.timeRange !== undefined
  const popupClass = cn(
    'fluid-date-popup select-none bg-surface-3 p-1 shadow-surface-3 outline-none max-h-[min(560px,var(--available-height,560px))] overflow-y-auto',
    popupShape(shape.variant).container,
  )
  const segmentHeight = outline ? (compact ? 'h-[22px]' : 'h-[30px]') : size.control
  const segmentPadding = cn(
    compact ? 'px-1.5' : 'px-2',
    props.timeRange !== undefined && 'max-sm:px-1.5',
  )
  const segmentShape = outline
    ? { sharp: 'rounded-none', rounded: 'rounded-[5px]', pill: 'rounded-[17px]' }[shape.variant]
    : shape.item
  const outlineClass =
    outline && cn('border border-border p-0.5', compact ? 'min-w-32' : 'min-w-40', shape.input)
  const timeProps = {
    step: Number.isFinite(props.step) ? (props.step ?? 15) : 15,
    locale: typeof props.locale === 'string' ? props.locale : props.locale?.[0],
    hourCycle: props.hourCycle,
    compact,
    outline,
    rangeSegment: props.timeRange !== undefined,
    disabled: props.disabled === true || props.readOnly === true,
    shape: props.shape,
    motion: props.reducedMotion,
  }
  const start = clockMinutes(props.timeRange?.start)
  const end = clockMinutes(props.timeRange?.end)
  const shiftStart = (value: string) => {
    const next = clockMinutes(value)
    if (next === null || next >= LastMinute) return undefined
    const duration = start !== null && end !== null ? Math.max(1, end - start) : 60
    return props.onTimeRangeChange?.({
      start: value,
      end: clockValue(Math.min(LastMinute, next + duration)),
    })
  }
  const shiftEnd = (value: string) => {
    const next = clockMinutes(value)
    if (next === null) return undefined
    const previous = start ?? Math.max(0, next - 60)
    return next > previous
      ? props.onTimeRangeChange?.({ start: clockValue(previous), end: value })
      : undefined
  }
  const hoverPlane = () =>
    h.span
      .attrs({ 'data-slot': 'fluid-hover-highlight', 'aria-hidden': 'true' })
      .class(cn(fluidHoverClasses, shape.item))
  const timeFields =
    props.timeRange !== undefined
      ? [
          DatePickerTimeSlot(h, {
            key: 'start-time',
            props: {
              ...timeProps,
              label: 'Start time',
              placeholder: 'Start',
              value: props.timeRange?.start ?? null,
            },
            onEmit: ({ value }) => shiftStart(value),
          }),
          DatePickerTimeSlot(h, {
            key: 'end-time',
            props: {
              ...timeProps,
              label: 'End time',
              placeholder: 'End',
              arrow: true,
              after: start ?? undefined,
              value: props.timeRange?.end ?? null,
            },
            onEmit: ({ value }) => shiftEnd(value),
          }),
        ]
      : props.time !== undefined &&
        DatePickerTimeSlot(h, {
          key: 'time',
          props: { ...timeProps, label: 'Time', placeholder: 'Time', value: props.time },
          onEmit: ({ value }) => props.onTimeChange?.(value),
        })
  const timeSegments =
    timed &&
    h.span.class('inline-flex max-w-full min-w-0 flex-wrap items-center').children(timeFields)
  const separator =
    timed &&
    h.span
      .attr('aria-hidden', 'true')
      .class(
        cn(
          'relative z-[1] mx-0.5 h-4 w-px shrink-0 bg-border',
          props.timeRange !== undefined && 'max-sm:mx-0 max-sm:my-1 max-sm:h-px max-sm:basis-full',
        ),
      )
  const clearButton =
    outline &&
    props.clearable !== false &&
    props.value !== null &&
    h.button
      .attrs({
        type: 'button',
        'aria-label': 'Clear date',
        'data-slot': 'date-picker-clear',
        'data-fluid-hover-index': 'clear',
      })
      .disabled(props.disabled === true || props.readOnly === true)
      .class(
        cn(
          'relative z-[1] inline-grid shrink-0 place-items-center text-muted-foreground focus-visible:ring-1 outline-none',
          compact ? 'size-6' : 'size-7',
          shape.item,
        ),
      )
      .on('click', () => props.onClear?.() ?? props.onPicked(null))
      .children(
        h.svg
          .attrs({
            width: String(size.icon),
            height: String(size.icon),
            viewBox: '0 0 24 24',
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': '1.5',
            'stroke-linecap': 'round',
            'aria-hidden': 'true',
          })
          .children(h.path.attr('d', 'm18 6-12 12M6 6l12 12')),
      )
  if (props.typeable)
    return TypedDatePicker(h, {
      key: props.key,
      props: {
        ...props,
        firstDayOfWeek: props.firstDayOfWeek ?? (props.showWeekNumber ? 1 : undefined),
      },
      onEmit: {
        Picked: ({ date }) =>
          date !== null && (props.booked?.(date) || props.unavailable?.(date))
            ? undefined
            : props.onPicked(date),
        RequestedMonth: ({ month }) => props.onRequestedMonth(month),
        RequestedOpen: ({ reason }) => props.onRequestedOpen(true, reason),
        RequestedClose: ({ reason }) => props.onRequestedOpen(false, reason),
      },
      view: (parts) =>
        h.div
          .attrs({ 'data-slot': 'date-picker', 'data-fluid-hover-root': '' })
          .onMount(ObserveFluidHover({ reducedMotion: props.reducedMotion ?? 'user' }))
          .class(
            cn(
              'relative inline-flex max-w-full flex-wrap items-center',
              props.disabled && 'pointer-events-none opacity-50',
              outlineClass,
            ),
          )
          .children(
            hoverPlane(),
            h.span
              .attrs({ 'data-slot': 'date-picker-trigger', 'data-fluid-hover-index': 'date' })
              .class(
                cn(
                  'relative z-[1] inline-flex min-w-0 items-center gap-1.5 focus-within:ring-1 focus-within:ring-[color:var(--focus-ring,#6B97FF)]',
                  segmentHeight,
                  segmentPadding,
                  size.text,
                  segmentShape,
                  outline && !timed && 'flex-1',
                ),
              )
              .children(
                outline && calendarIcon(h, compact),
                h.span.class('inline-grid min-w-0 text-left tabular-nums').children(
                  h.span
                    .attr('aria-hidden', 'true')
                    .class('invisible col-start-1 row-start-1 whitespace-pre')
                    .children(parts.text || props.placeholder || 'Pick a date'),
                  datePickerLabelSizer(h, {
                    today: props.today,
                    dates: props.value === null ? [] : [props.value],
                    locale: typeof props.locale === 'string' ? props.locale : props.locale?.[0],
                    range: false,
                  }),
                  parts.input(
                    h.input.class(
                      'col-start-1 row-start-1 w-full min-w-0 bg-transparent p-0 text-left text-inherit outline-none placeholder:text-muted-foreground',
                    ),
                  ),
                ),
              ),
            separator,
            timeSegments,
            clearButton,
            props.name !== undefined &&
              h.input
                .attrs({ type: 'hidden', name: props.name })
                .disabled(props.disabled === true)
                .value(formValue(props)),
            parts.popover.portal(h.dialog)?.children(
              parts.popover.positioner(h.div.class('z-50 max-w-[calc(100vw-16px)]')).children(
                parts.popover
                  .popup(
                    h.div
                      .attrs({
                        'data-slot': 'date-picker-popup',
                        'data-reduced-motion': props.reducedMotion ?? 'user',
                      })
                      .class(popupClass),
                  )
                  .children(
                    parts.popover.title(h.h2.class('sr-only')).children(props.label),
                    calendarContent(h, parts, props, props.key),
                  ),
              ),
            ),
          ),
    })
  return NativeDatePicker(h, {
    key: props.key,
    props: {
      ...props,
      firstDayOfWeek: props.firstDayOfWeek ?? (props.showWeekNumber ? 1 : undefined),
    },
    onEmit: {
      Picked: ({ date }) => props.onPicked(date),
      RequestedMonth: ({ month }) => props.onRequestedMonth(month),
      RequestedOpen: ({ reason }) => props.onRequestedOpen(true, reason),
      RequestedClose: ({ reason }) => props.onRequestedOpen(false, reason),
    },
    view: (parts) =>
      h.div
        .attrs({ 'data-slot': 'date-picker', 'data-fluid-hover-root': '' })
        .onMount(ObserveFluidHover({ reducedMotion: props.reducedMotion ?? 'user' }))
        .class(
          cn(
            'relative inline-flex max-w-full flex-wrap items-center',
            props.disabled && 'pointer-events-none opacity-50',
            legacy && 'gap-2',
            outlineClass,
          ),
        )
        .children(
          hoverPlane(),
          typeable &&
            parts.input(
              h.input
                .attr('aria-label', props.label)
                .attr('placeholder', props.placeholder)
                .class(
                  cn(
                    'min-w-0 bg-transparent outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
                    legacy
                      ? 'rounded-md border border-border px-3 py-2 text-[13px]'
                      : cn('px-2', size.control, size.text, shape.item),
                  ),
                ),
            ),
          parts
            .trigger(
              h.button
                .attr('aria-label', `Choose ${props.label.toLowerCase()}`)
                .attrs({ 'data-slot': 'date-picker-trigger', 'data-fluid-hover-index': 'date' })
                .class(
                  legacy
                    ? 'fluid-calendar-nav'
                    : cn(
                        'relative z-[1] inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap outline-none transition-colors duration-80 data-popup-open:bg-active focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] disabled:opacity-50',
                        segmentHeight,
                        size.text,
                        segmentShape,
                        segmentPadding,
                        outline && !timed && 'flex-1',
                        props.value === null && 'text-muted-foreground',
                      ),
                ),
            )
            .children(
              (legacy || outline || typeable) && calendarIcon(h, compact),
              !legacy &&
                !typeable &&
                h.span.class('inline-grid items-center text-left tabular-nums').children(
                  h.span
                    .class('col-start-1 row-start-1 [text-box:trim-both_cap_alphabetic]')
                    .children(formattedDate(props)),
                  datePickerLabelSizer(h, {
                    today: props.today,
                    dates: props.value === null ? [] : [props.value],
                    locale: typeof props.locale === 'string' ? props.locale : props.locale?.[0],
                    range: false,
                  }),
                ),
            ),
          separator,
          timeSegments,
          clearButton,
          props.name !== undefined &&
            h.input
              .attrs({ type: 'hidden', name: props.name })
              .disabled(props.disabled === true)
              .value(formValue(props)),
          parts.positioner(h.div.class('z-50')).children(
            parts
              .popup(
                h.div
                  .attrs({
                    'aria-label': props.label,
                    'data-slot': 'date-picker-popup',
                    'data-reduced-motion': props.reducedMotion ?? 'user',
                  })
                  .class(popupClass),
              )
              .children(calendarContent(h, parts, props, props.key)),
          ),
        ),
  })
}
