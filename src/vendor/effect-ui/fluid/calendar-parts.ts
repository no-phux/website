/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import type { Component, View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import type { Calendar } from '@effect/ui-kit'
import { DateTime } from 'effect'
import { fontWeights } from './lib/font-weight.js'
import { shapeMap } from './lib/shape.js'
import { typeClass } from './lib/type-scale.js'
import { ObserveFluidHover, fluidHoverClasses } from './fluid-hover-motion.js'
import { cn } from './lib/utils.js'

type Weekday = NonNullable<Parameters<typeof Calendar>[1]['props']['firstDayOfWeek']>

export interface CalendarAppearance<Msg = never> {
  readonly compact?: boolean
  readonly cellSize?: number
  readonly className?: string
  readonly reducedMotion?: 'user' | 'always' | 'never'
  readonly unavailable?: (date: DateTime.Utc) => boolean
  readonly booked?: (date: DateTime.Utc) => boolean
  readonly dayDetail?: (date: DateTime.Utc) => View.Input<Msg>
  readonly onDayPress?: Msg
  readonly showWeekNumber?: boolean
  readonly showOutsideDays?: boolean
  readonly firstDayOfWeek?: Weekday | undefined
  readonly locale?: string | ReadonlyArray<string> | undefined
  readonly orientation?: 'auto' | 'horizontal' | 'vertical' | undefined
  readonly shape?: 'sharp' | 'rounded' | 'pill' | undefined
}
export type CalendarParts = Component.Headless.Parts<typeof Calendar>

const firstWeekOfYear = (year: DateTime.Utc, weekStartsOn: Weekday, minimumDays: number) =>
  DateTime.startOf(DateTime.add(year, { days: minimumDays - 1 }), 'week', { weekStartsOn })

const weekMilliseconds = 7 * 24 * 60 * 60 * 1_000

function weekNumber(day: DateTime.Utc, weekStartsOn: Weekday, minimumDays: number) {
  const start = DateTime.startOf(day, 'week', { weekStartsOn })
  const year = DateTime.startOf(day, 'year')
  const current = DateTime.toEpochMillis(firstWeekOfYear(year, weekStartsOn, minimumDays))
  const next = DateTime.toEpochMillis(
    firstWeekOfYear(DateTime.add(year, { years: 1 }), weekStartsOn, minimumDays),
  )
  const timestamp = DateTime.toEpochMillis(start)
  const baseline =
    timestamp >= next
      ? next
      : timestamp >= current
        ? current
        : DateTime.toEpochMillis(
            firstWeekOfYear(DateTime.add(year, { years: -1 }), weekStartsOn, minimumDays),
          )
  return Math.floor((timestamp - baseline) / weekMilliseconds) + 1
}

const weekMinimumDays = (props: Pick<CalendarAppearance, 'firstDayOfWeek' | 'locale'>) => {
  if (props.firstDayOfWeek === undefined || props.firstDayOfWeek === 1) return 4
  const locale = typeof props.locale === 'string' ? props.locale : props.locale?.[0]
  const normalized: Intl.Locale & { getWeekInfo?: () => { minimalDays: number } } = new Intl.Locale(
    locale ?? 'en-US',
  )
  return normalized.getWeekInfo?.().minimalDays ?? 1
}

const weekColumn = 'w-[calc(var(--cell-size)*0.75)] min-w-[calc(var(--cell-size)*0.75)]'

/** Shared markup keeps single, range and popup calendars visually consistent. */
export function calendarContent<Msg>(
  h: Html.H<Msg>,
  calendar: CalendarParts,
  props: CalendarAppearance<Msg> & { readonly today: DateTime.DateTime },
  namespace?: string,
) {
  const today = DateTime.formatIsoDate(DateTime.toUtc(props.today))
  const weekStartsOn = props.firstDayOfWeek ?? 1
  const minimumDays = props.showWeekNumber ? weekMinimumDays(props) : 4
  const stacked = props.orientation === 'vertical' && calendar.months.length > 1
  const twoUp = !stacked && calendar.months.length > 1
  const autoStack = (props.orientation === undefined || props.orientation === 'auto') && twoUp
  const hideOutsideDays = !(props.showOutsideDays ?? calendar.months.length === 1)
  const captionType = typeClass('caption', props.compact ? 'compact' : 'default')
  const weekdayCell = cn('fluid-calendar-weekday', captionType)
  const weekdayLabel = (weekday: string) => Array.from(weekday).slice(0, 2).join('')
  const navigate = (direction: 'previous' | 'next') => {
    const previous = direction === 'previous'
    const ownership = previous ? calendar.previous : calendar.next
    const button = ownership(
      h.button
        .attrs({
          'aria-label': previous ? 'Previous month' : 'Next month',
          'data-calendar-nav': direction,
        })
        .class(
          cn(
            'relative z-[1] inline-grid size-[var(--cell-size)] shrink-0 place-items-center text-muted-foreground outline-none transition-colors duration-80 hover:bg-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-40 focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] motion-reduce:transition-none',
            shapeMap[props.shape ?? 'rounded'].button,
          ),
        ),
    )
    return button.children(
      h.svg
        .attrs({
          width: '16',
          height: '16',
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.5',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          'aria-hidden': 'true',
        })
        .class(
          stacked
            ? previous
              ? '-rotate-90'
              : 'rotate-90'
            : previous
              ? cn('rotate-180 rtl:rotate-0', autoStack && 'max-sm:-rotate-90')
              : cn('rtl:rotate-180', autoStack && 'max-sm:rotate-90'),
        )
        .children(h.path.attr('d', 'm9 18 6-6-6-6')),
    )
  }
  return calendar
    .root(h.div)
    .attrs({
      'data-slot': 'calendar',
      'data-fluid-hover-root': '',
      'data-calendar-cell-size': String(props.cellSize ?? (props.compact ? 32 : 36)),
      'data-reduced-motion': props.reducedMotion ?? 'user',
      'data-hide-outside-days': hideOutsideDays ? '' : undefined,
    })
    .class(
      cn(
        'fluid-native-calendar relative inline-flex max-w-full flex-col bg-inherit p-2 select-none text-foreground',
        props.className,
      ),
    )
    .onMount(ObserveFluidHover({ reducedMotion: props.reducedMotion ?? 'user' }))
    .style({ '--cell-size': `${props.cellSize ?? (props.compact ? 32 : 36)}px` })
    .children(
      h.span
        .attrs({ 'data-slot': 'fluid-hover-highlight', 'aria-hidden': 'true' })
        .class(
          cn(
            fluidHoverClasses,
            props.shape === undefined ? 'rounded-full' : shapeMap[props.shape].button,
          ),
        ),
      (stacked || autoStack) &&
        h.div
          .attr('aria-hidden', 'true')
          .class(cn('sticky top-0 z-[2] flex bg-inherit', autoStack && 'hidden max-sm:flex'))
          .children(
            props.showWeekNumber && h.span.class(weekColumn),
            calendar.weekdays.map((weekday) =>
              h.span
                .class(cn(weekdayCell, 'grid shrink-0 place-items-center'))
                .children(weekdayLabel(weekday.short)),
            ),
          ),
      h.div
        .attr('data-calendar-orientation', props.orientation ?? 'auto')
        .class(
          cn(
            'flex max-w-full gap-6',
            stacked
              ? 'flex-col gap-4 pt-4'
              : props.orientation === 'horizontal'
                ? 'flex-nowrap overflow-x-auto'
                : autoStack && 'flex-wrap max-sm:flex-col max-sm:gap-4 max-sm:pt-4',
          ),
        )
        .children(
          calendar.months.map((month, monthIndex) =>
            h.section
              .key(DateTime.formatIsoDate(month.month))
              .attr('data-slot', 'calendar-month')
              .class('shrink-0')
              .children(
                h.div
                  .attr('data-slot', 'calendar-caption')
                  .class(
                    cn(
                      'relative mb-1 flex h-[var(--cell-size)] items-center gap-1',
                      twoUp
                        ? cn('justify-center', autoStack && 'max-sm:justify-between max-sm:pl-2')
                        : 'justify-between pl-2',
                      props.showWeekNumber &&
                        (twoUp
                          ? 'pl-[calc(var(--cell-size)*0.75)]'
                          : 'pl-[calc(var(--cell-size)*0.75+0.5rem)]'),
                    ),
                  )
                  .children(
                    twoUp &&
                      monthIndex === 0 &&
                      h.div
                        .class(
                          cn(
                            'absolute top-1/2 -translate-y-1/2',
                            autoStack && 'max-sm:hidden',
                            props.showWeekNumber ? 'left-[calc(var(--cell-size)*0.75)]' : 'left-0',
                          ),
                        )
                        .children(navigate('previous')),
                    month
                      .heading(
                        h.h2.class(
                          cn(
                            'm-0 whitespace-nowrap font-semibold [text-box:trim-both_cap_alphabetic]',
                            props.compact
                              ? 'text-[length:var(--fs-body-compact,12px)]'
                              : 'text-[length:var(--fs-body,13px)]',
                          ),
                        ),
                      )
                      .children(month.title),
                    twoUp &&
                      monthIndex === calendar.months.length - 1 &&
                      h.div
                        .class(
                          cn(
                            'absolute right-0 top-1/2 -translate-y-1/2',
                            autoStack && 'max-sm:hidden',
                          ),
                        )
                        .children(navigate('next')),
                    autoStack &&
                      monthIndex === 0 &&
                      h.div
                        .class('relative hidden items-center max-sm:flex')
                        .children(navigate('previous'), navigate('next')),
                    !twoUp &&
                      monthIndex === 0 &&
                      h.div
                        .attr('data-slot', 'calendar-nav')
                        .class('relative flex items-center')
                        .children(navigate('previous'), navigate('next')),
                  ),
                month.grid(h.table.class('border-collapse')).children(
                  h.thead.class(stacked ? 'sr-only' : autoStack ? 'max-sm:sr-only' : '').children(
                    h.tr.children(
                      props.showWeekNumber &&
                        h.th.attr('aria-label', 'Week number').class(weekColumn),
                      calendar.weekdays.map((weekday, index) =>
                        calendar
                          .weekday({ element: h.th.class(weekdayCell), index })
                          .children(weekdayLabel(weekday.short)),
                      ),
                    ),
                  ),
                  h.tbody.children(
                    month.weeks.map((week, index) =>
                      h.tr.key(String(index)).children(
                        props.showWeekNumber &&
                          week[0] !== undefined &&
                          h.th
                            .attrs({ scope: 'row', 'data-slot': 'calendar-week-number' })
                            .class(
                              cn(
                                weekColumn,
                                captionType,
                                'text-center font-normal tabular-nums text-muted-foreground opacity-60',
                              ),
                            )
                            .children(String(weekNumber(week[0], weekStartsOn, minimumDays))),
                        week.map((date) => {
                          const booked = props.booked?.(date) === true
                          const dateKey = DateTime.formatIsoDate(date)
                          const detail =
                            DateTime.getPartUtc(date, 'month') ===
                            DateTime.getPartUtc(month.month, 'month')
                              ? props.dayDetail?.(date)
                              : undefined
                          const detailId =
                            detail === null ||
                            detail === undefined ||
                            detail === false ||
                            detail === ''
                              ? undefined
                              : `${namespace ?? 'calendar'}-${dateKey}-detail`
                          const button = h.button.class(
                            cn(
                              'fluid-calendar-day relative z-[1] group/day select-none tabular-nums',
                              typeClass('body', props.compact ? 'compact' : 'default'),
                              detailId === undefined
                                ? 'inline-grid place-items-center'
                                : 'inline-flex flex-col items-center justify-center gap-2',
                              props.shape === 'sharp' && 'rounded-[1px]!',
                              props.shape === 'rounded' &&
                                '[&:not([data-in-range])]:rounded-lg! data-[range-start]:rounded-lg! data-[range-end]:rounded-lg!',
                            ),
                          )
                          return month
                            .cell({ element: h.td.class('fluid-calendar-cell'), date })
                            .children(
                              month
                                .day({
                                  element:
                                    props.onDayPress === undefined
                                      ? button
                                      : button.on('click', props.onDayPress),
                                  date,
                                  unavailable: booked || props.unavailable?.(date) === true,
                                })
                                .attrs({
                                  'data-calendar-button': '',
                                  'data-date': dateKey,
                                  'data-fluid-hover-index': dateKey,
                                  'data-booked': booked ? '' : undefined,
                                  'aria-describedby': detailId,
                                })
                                .style({
                                  fontVariationSettings:
                                    dateKey === today ? fontWeights.semibold : fontWeights.normal,
                                })
                                .children(
                                  h.span
                                    .class('[text-box:trim-both_cap_alphabetic]')
                                    .children(String(DateTime.getPartUtc(date, 'day'))),
                                  detailId === undefined &&
                                    dateKey === today &&
                                    h.span
                                      .attrs({
                                        'aria-hidden': 'true',
                                        'data-slot': 'calendar-today-dot',
                                      })
                                      .class(
                                        'absolute bottom-[14%] left-1/2 size-1 -translate-x-1/2 rounded-full bg-current',
                                      ),

                                  detailId !== undefined &&
                                    h.span
                                      .id(detailId)
                                      .attr('data-slot', 'calendar-day-detail')
                                      .class(
                                        cn(
                                          captionType,
                                          'whitespace-nowrap [text-box:trim-both_cap_alphabetic] text-muted-foreground group-data-[selected]/day:text-current group-data-[selected]/day:[&_*]:text-current!',
                                        ),
                                      )
                                      .children(detail),
                                ),
                            )
                        }),
                      ),
                    ),
                  ),
                ),
              ),
          ),
        ),
    )
}
