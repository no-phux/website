/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import { DateTime } from 'effect'

/** Stack each locale's month/weekday alternatives independently, as the React label does. */
export function datePickerLabelSizer<Msg>(
  h: Html.H<Msg>,
  options: {
    today: DateTime.DateTime
    dates: ReadonlyArray<DateTime.DateTime>
    locale: string | undefined
    range: boolean
    reserveYear?: boolean
  },
) {
  const today = DateTime.getPartUtc(options.today, 'year')
  const withYear =
    options.reserveYear || options.dates.some((date) => DateTime.getPartUtc(date, 'year') !== today)
  const formatter = new Intl.DateTimeFormat(options.locale ?? 'en-US', {
    ...(options.range ? {} : { weekday: 'short' }),
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  })
  const text = (date: number, type: Intl.DateTimeFormatPartTypes) =>
    formatter.formatToParts(date).find((part) => part.type === type)?.value ?? ''
  const labels = formatter.formatToParts(Date.UTC(today, 0, 28))
  const sample = labels.map((part, index) =>
    part.type === 'literal' && labels[index - 1]?.type === 'weekday'
      ? { ...part, value: part.value.replace(',', '') }
      : part,
  )
  const render = () =>
    sample.map((part) => {
      const values =
        part.type === 'month'
          ? Array.from({ length: 12 }, (_, month) => text(Date.UTC(today, month, 28), 'month'))
          : part.type === 'weekday'
            ? Array.from({ length: 7 }, (_, day) => text(Date.UTC(2026, 0, 4 + day), 'weekday'))
            : [part.value]
      return h.span
        .class('inline-grid')
        .children(
          [...new Set(values)].map((value) =>
            h.span
              .class('col-start-1 row-start-1 [text-box:trim-both_cap_alphabetic]')
              .children(value),
          ),
        )
    })
  return h.span
    .attr('aria-hidden', 'true')
    .class('invisible col-start-1 row-start-1 inline-flex whitespace-pre')
    .children(render(), options.range ? ' → ' : undefined, options.range ? render() : undefined)
}
