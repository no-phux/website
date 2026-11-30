/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
import { Component, Mount, UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { DateTime, Effect, Option, Schema } from 'effect'
import { Select } from './select.js'
import { Combobox } from './combobox.js'
import { DatePicker } from './date-picker.js'
import { cn } from './lib/utils.js'
import { resolvePresentation, type Presentation } from './card-presentation.js'
import { Badge, type BadgeColor } from './badge.js'
import { DataTableEditor, DataTableValue, text, type DataTableColumn } from './data-table-state.js'

export const FocusDataTableCell = Mount.make(
  'FluidDataTable/FocusCell',
  { args: {} },
  (element: HTMLButtonElement) =>
    Effect.sync(() => {
      element.focus({ preventScroll: true })
      return Component.noop
    }),
)

const FocusInput = Mount.make(
  'FluidDataTable/FocusEditor',
  { args: {} },
  (element: HTMLInputElement) =>
    Effect.sync(() => {
      element.focus({ preventScroll: true })
      element.select()
      return Component.noop
    }),
)

export function linkAddress(value: string) {
  if (!value || /\s/u.test(value) || [...value].some((character) => character.charCodeAt(0) < 32))
    return
  const address = /^https?:\/\//iu.test(value) ? value : 'https://' + value
  try {
    const url = new URL(address)
    if (url.hostname && !url.username && !url.password) return url.href
  } catch {
    return
  }
}

const Events = UiSchema.TaggedEnum({
  Committed: { value: DataTableValue, close: Schema.Boolean, restore: Schema.Boolean },
  Closed: { restore: Schema.Boolean },
})
const Message = UiSchema.TaggedEnum({
  Draft: { value: Schema.String },
  Finish: { restore: Schema.Boolean },
  Cancel: { restore: Schema.Boolean },
  Pick: { value: DataTableValue, close: Schema.Boolean },
  Open: { open: Schema.Boolean },
  Month: { month: Schema.String },
})
const isoDate = (value: string) => DateTime.make(value.slice(0, 10) + 'T00:00:00Z')
const asNumber = (value: string) => {
  const input = value.trim().replace(',', '.')
  const number = Number(input)
  return input.length === 0 ? null : Number.isFinite(number) ? number : undefined
}

export const DataTableCellEditor = Html.component({
  name: 'FluidDataTable/CellEditor',
  props: Schema.Struct({
    id: Schema.String,
    label: Schema.String,
    value: DataTableValue,
    editor: DataTableEditor,
    size: Schema.Literals(['default', 'compact']),
    shape: Schema.Literals(['rounded', 'pill', 'sharp']),
    reducedMotion: Schema.Literals(['user', 'always', 'never']),
  }),
  model: Schema.Struct({
    draft: Schema.String,
    open: Schema.Boolean,
    today: Schema.String,
    month: Schema.String,
  }),
  message: Message,
  events: Events,
  restore: false,
}).make({
  init: ({ props }) => {
    const today = DateTime.formatIsoDateUtc(DateTime.nowUnsafe())
    const selected = isoDate(text(props.value))
    return {
      draft: props.editor.type === 'tags' ? '' : text(props.value),
      open: true,
      today,
      month: Option.match(selected, { onNone: () => today, onSome: DateTime.formatIsoDateUtc }),
    }
  },
  update: {
    Draft: ($, { value }) => $.evolve({ draft: value }),
    Finish: ($, { restore }) => {
      const { editor } = $.props
      const value = editor.type === 'number' ? asNumber($.model.draft) : $.model.draft
      return value === undefined
        ? $.emit(Events.Closed({ restore }))
        : $.emit(Events.Committed({ value, close: true, restore }))
    },
    Cancel: ($, { restore }) => $.emit(Events.Closed({ restore })),
    Pick: ($, { value, close }) =>
      $.evolve({ draft: '' }).emit(Events.Committed({ value, close, restore: close })),
    Open: ($, { open }) =>
      open ? $.evolve({ open: true }) : $.emit(Events.Closed({ restore: false })),
    Month: ($, { month }) => $.evolve({ month }),
  },
  view: (h, model) => {
    const { id, label, editor, value, size, shape, reducedMotion } = h.props
    const presentation = { size, shape, reducedMotion }
    if (editor.type === 'select') {
      const items = editor.options.map((option) => ({
        value: option.value,
        label: option.label ?? option.value,
      }))
      return Select(h, {
        key: 'select',
        ariaLabel: label,
        variant: 'borderless',
        triggerClassName: 'w-full',
        ...presentation,
        props: {
          open: model.open,
          value: text(value),
          items,
          id,
          modal: false,
          positionMethod: 'fixed',
        },
        onEmit: {
          RequestedOpen: () => Message.Open({ open: true }),
          RequestedClose: ({ reason }) => Message.Cancel({ restore: reason === 'escape-key' }),
          Picked: ({ value }) => Message.Pick({ value, close: true }),
          Settled: () => undefined,
        },
      })
    }
    if (editor.type === 'date') {
      const day = (value: string) => DateTime.makeUnsafe(value + 'T00:00:00Z')
      return DatePicker(h, {
        key: 'date',
        label,
        ...(editor.placeholder !== undefined ? { placeholder: editor.placeholder } : {}),
        value: Option.getOrNull(isoDate(text(value))),
        open: model.open,
        month: day(model.month),
        today: day(model.today),
        compact: size === 'compact',
        onPicked: (date) =>
          Message.Pick({ value: date ? DateTime.formatIsoDateUtc(date) : null, close: true }),
        onRequestedOpen: (open, reason) =>
          open ? Message.Open({ open }) : Message.Cancel({ restore: reason === 'escape-key' }),
        onRequestedMonth: (month) => Message.Month({ month: DateTime.formatIsoDateUtc(month) }),
      })
    }
    if (editor.type === 'tags') {
      const selected = typeof value === 'object' && value !== null ? value : []
      const options = [...new Set([...(editor.options ?? []), ...selected])]
      const candidate = model.draft.trim()
      const available =
        editor.creatable && candidate && !options.includes(candidate)
          ? [...options, candidate]
          : options
      return Combobox(h, {
        key: 'tags',
        ariaLabel: label,
        variant: 'borderless',
        ...presentation,
        props: {
          id,
          multiple: true,
          open: model.open,
          value: selected,
          inputValue: model.draft,
          items: available.map((value) => ({ value, label: value })),
          clearOnEscape: false,
          positionMethod: 'fixed',
          ...(editor.placeholder !== undefined ? { placeholder: editor.placeholder } : {}),
        },
        onEmit: {
          RequestedOpen: () => Message.Open({ open: true }),
          RequestedClose: ({ reason }) =>
            Message.Cancel({ restore: reason === 'escape-key' || reason === 'item-press' }),
          RequestedInputValue: ({ inputValue }) => Message.Draft({ value: inputValue }),
          Picked: ({ value }) =>
            Message.Pick({
              value: typeof value === 'string' ? [value] : (value ?? []),
              close: false,
            }),
          Highlighted: () => undefined,
          Settled: () => undefined,
        },
      })
    }
    const numeric = editor.type === 'number'
    return h.div.class('w-full min-w-0').children(
      h.input
        .id(id)
        .attrs({
          'aria-label': label,
          inputmode: numeric ? 'decimal' : undefined,
          list: numeric && editor.options?.length ? id + '-options' : undefined,
          placeholder: editor.placeholder,
          type: 'text',
        })
        .value(model.draft)
        .class(
          'w-full min-w-0 rounded-none border-0 bg-transparent p-0 text-foreground outline-none tabular-nums',
        )
        .on('input', Message.Draft)
        .on('blur', Message.Finish({ restore: false }))
        .on(
          'keydown',
          ({ key }) => {
            if (key === 'Enter') return Message.Finish({ restore: true })
            if (key === 'Escape')
              return numeric ? Message.Cancel({ restore: true }) : Message.Finish({ restore: true })
          },
          { preventDefault: true },
        )
        .onMount(FocusInput({})),
      numeric &&
        !!editor.options?.length &&
        h.datalist
          .id(id + '-options')
          .children(
            editor.options.map((number) =>
              h.option.attr('value', String(number)).children(String(number)),
            ),
          ),
    )
  },
})

const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const euros = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
})
const shortDay = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

export function dataTableCellValue<Msg>(
  h: Html.H<Msg>,
  column: DataTableColumn,
  value: typeof DataTableValue.Type,
  presentation: Presentation,
) {
  const { editor, display } = column
  const badge = (label: string, color: BadgeColor) =>
    h.span
      .class('flex h-[1lh] min-w-0 items-center')
      .children(Badge(h, { ...presentation, variant: 'ghost', color, children: [label] }))
  if (display === 'keys' && typeof value === 'object' && value !== null)
    return h.span
      .class('flex min-w-0 flex-wrap items-center gap-1')
      .children(
        value.map((key) =>
          key === '/'
            ? h.span.class('text-site-caption').children(key)
            : h.kbd
                .class('rounded-sm bg-hover px-1.5 font-sans text-site-caption text-foreground')
                .children(key),
        ),
      )
  if (column.badges && typeof value === 'string') {
    const color = column.badges[value]
    if (color) return badge(value, color)
  }
  if (display === 'dollars' && typeof value === 'number') return dollars.format(value)
  if (display === 'euros' && typeof value === 'number') return euros.format(value)
  if (display === 'kilobytes' && typeof value === 'number')
    return value >= 1024 ? (value / 1024).toFixed(1) + ' MB' : value + ' KB'
  if (display === 'day' && typeof value === 'string') {
    const date = isoDate(value)
    if (Option.isSome(date)) return DateTime.formatIntl(date.value, shortDay)
  }
  if (editor?.type === 'select') {
    const picked = editor.options.find((option) => option.value === value)
    if (picked) return badge(picked.label ?? picked.value, picked.color ?? 'gray')
  }
  if (editor?.type === 'tags' && typeof value === 'object' && value !== null) {
    const { shape, size } = resolvePresentation(presentation)
    return h.span
      .class(
        cn(
          'flex min-w-0 items-center gap-1',
          column.lines === 'wrap'
            ? '-my-0.5 flex-wrap'
            : 'h-[1lh] overflow-x-clip [mask-image:linear-gradient(to_right,black_calc(100%-16px),transparent)]',
        ),
      )
      .children(
        value.map((label) =>
          h.span
            .class(
              cn(
                'inline-flex shrink-0 items-center bg-hover px-2 text-foreground',
                shape.variant === 'pill' ? 'rounded-full' : shape.item,
                size.variant === 'compact' ? 'h-5' : 'h-6',
                size.type.caption,
              ),
            )
            .children(label),
        ),
      )
  }
  return text(value)
}
