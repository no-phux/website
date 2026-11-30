/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { DateTime } from 'effect'

const validDay = (year: number, month: number, day: number) => {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1 || year > 9999) return null
  const date = DateTime.makeUnsafe({ year, month, day })
  return DateTime.getPartUtc(date, 'year') === year &&
    DateTime.getPartUtc(date, 'month') === month &&
    DateTime.getPartUtc(date, 'day') === day
    ? DateTime.removeTime(date)
    : null
}

/** The upstream text grammar, evaluated against the caller's UTC clock. */
export function parsePickerDay(text: string, locale: string | undefined, today: DateTime.Utc) {
  const normalized = text
    .trim()
    .toLocaleLowerCase(locale)
    .replaceAll(',', ' ')
    .replace(/\s+/gu, ' ')
  const year = DateTime.getPartUtc(today, 'year')
  if (normalized === 'today') return DateTime.removeTime(today)
  if (normalized === 'yesterday') return DateTime.removeTime(DateTime.add(today, { days: -1 }))
  if (normalized === 'tomorrow') return DateTime.removeTime(DateTime.add(today, { days: 1 }))
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/u.exec(normalized)
  if (iso) return validDay(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  const numeric = /^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2}|\d{4}))?$/u.exec(normalized)
  if (numeric) {
    const parts = new Intl.DateTimeFormat(locale, { timeZone: 'UTC' }).formatToParts(
      Date.UTC(2000, 10, 22),
    )
    const monthFirst =
      parts.findIndex(({ type }) => type === 'month') <
      parts.findIndex(({ type }) => type === 'day')
    const enteredYear =
      numeric[3] === undefined ? year : Number(numeric[3]) + (numeric[3].length === 2 ? 2000 : 0)
    return validDay(
      enteredYear,
      Number(numeric[monthFirst ? 1 : 2]),
      Number(numeric[monthFirst ? 2 : 1]),
    )
  }
  let month: number | undefined
  let day: number | undefined
  let enteredYear = year
  const shortMonth = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  const longMonth = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' })
  const months = Array.from({ length: 12 }, (_, index) => {
    const date = Date.UTC(2000, index, 1)
    return [shortMonth, longMonth].map((format) =>
      format.format(date).toLocaleLowerCase(locale).replace(/\.$/u, ''),
    )
  })
  for (const raw of normalized.split(' ')) {
    const word = raw.replace(/\.$/u, '').replace(/^(\d+)(?:st|nd|rd|th)$/u, '$1')
    if (/^\d{4}$/u.test(word)) enteredYear = Number(word)
    else if (/^\d{1,2}$/u.test(word)) day = Number(word)
    else if (month === undefined && word.length >= 3) {
      const index = months.findIndex((names) => names.some((name) => name.startsWith(word)))
      if (index >= 0) month = index + 1
    }
  }
  return month === undefined || day === undefined ? null : validDay(enteredYear, month, day)
}

export function parsePickerRange(text: string, locale: string | undefined, today: DateTime.Utc) {
  const sides = text.split(/\s*(?:→|->|–|—|\bto\b|\s-\s)\s*/iu).filter((side) => side.trim() !== '')
  const start = parsePickerDay(sides[0] ?? '', locale, today)
  const end = sides.length === 1 ? start : parsePickerDay(sides[1] ?? '', locale, today)
  return sides.length > 2 || start === null || end === null
    ? null
    : {
        start: DateTime.min(start, end),
        end: DateTime.max(start, end),
      }
}
