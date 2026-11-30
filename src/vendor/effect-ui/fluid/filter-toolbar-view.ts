/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { Select } from './select.js'
import { Dropdown } from './dropdown.js'
import { Button } from './button.js'
import { toolbarIcon } from './toolbar-icon.js'
import { TextFilterOperator, type FilterField, type FilterValue } from './filter-schema.js'
import { Message, sameMenu, type ToolbarProps, type Model } from './filter-toolbar-state.js'

const segment =
  'min-w-12 max-w-32 bg-transparent px-1 outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]'

export function filterControls(h: Html.H<Message>, props: ToolbarProps, model: Model) {
  const { filters, fields } = props
  const icons = props.layout === 'table-icons'
  const inline = props.layout === undefined
  const available = fields.filter(
    (field) => field.addable !== false && !filters.some((filter) => filter.id === field.id),
  )
  const menu = { kind: 'add' } as const
  const add = (useIcon = false, icon: 'add' | 'filters' = 'add') =>
    Select(h, {
      key: 'add-filter',
      ariaLabel: 'Add a filter',
      variant: 'borderless',
      size: useIcon ? (props.size ?? 'default') : 'compact',
      ...(useIcon
        ? {
            leading: toolbarIcon(h, icon),
            triggerClassName:
              'size-9 min-w-0 justify-center p-0 text-muted-foreground [&>span]:sr-only',
          }
        : {}),
      shape: props.shape ?? 'rounded',
      reducedMotion: props.reducedMotion ?? 'user',
      props: {
        id: `${props.id}-add-filter`,
        open: sameMenu(model.menu, menu),
        value: null,
        placeholder: 'Add filter',
        disabled: props.disabled === true || available.length === 0,
        items: available.map((field) => ({ value: field.id, label: field.label })),
      },
      onEmit: {
        Settled: () => undefined,
        RequestedOpen: () => Message.Opened({ menu }),
        RequestedClose: () => Message.Closed({ menu }),
        Picked: ({ value }) =>
          typeof value === 'string' ? Message.Added({ id: value }) : undefined,
      },
    })
  const trigger = () =>
    h.div.class('flex items-center gap-2').children(
      filters.length === 0
        ? add(icons, 'filters')
        : Button(h, {
            variant: 'ghost',
            buttonSize: icons ? (props.size === 'compact' ? 'icon-compact' : 'icon') : 'compact',
            shape: props.shape ?? 'rounded',
            ariaLabel: `Filters (${filters.length})`,
            className: icons && !model.hidden ? 'bg-active' : '',
            disabled: props.disabled === true,
            onPress: Message.Toggled(),
            children: [icons ? toolbarIcon(h, 'filters') : `Filters (${filters.length})`],
          }).attr('aria-expanded', String(!model.hidden)),
    )
  const chips = () =>
    filters.length > 0 &&
    !model.hidden &&
    h.div
      .attrs({ role: 'group', 'aria-label': 'Active filters' })
      .class(icons ? 'flex flex-wrap items-center gap-1' : 'flex flex-wrap items-center gap-1.5')
      .children(
        filters.map((filter) => {
          const field = fields.find((field) => field.id === filter.id)
          if (!field) return null
          return h.div
            .key(field.id)
            .attr('data-slot', 'filter-chip')
            .class(
              `inline-flex items-center gap-1 bg-hover px-1 text-caption ${icons ? 'h-9' : 'h-7'} ${props.shape === 'sharp' ? '' : 'rounded-md'}`,
            )
            .children(
              h.span.class('pl-1 font-medium').children(field.label),
              filterFields(h, props, model, field, filter.value, icons),
              Button(h, {
                variant: 'ghost',
                buttonSize: 'icon-compact',
                ariaLabel: `Remove ${field.label} filter`,
                disabled: props.disabled === true,
                onPress: Message.Changed({ id: field.id, value: null }),
                children: ['×'],
              }),
            )
        }),
        !inline && add(icons),
      )
  return { add, trigger, chips }
}
function filterFields(
  h: Html.H<Message>,
  props: ToolbarProps,
  model: Model,
  field: FilterField,
  value: FilterValue,
  compactChips: boolean,
) {
  const change = (value: FilterValue) => Message.Changed({ id: field.id, value })
  const input = (
    label: string,
    type: string,
    content: string,
    accept: (input: string) => FilterValue,
    placeholder?: string,
  ) =>
    h.input
      .attrs({ type, 'aria-label': label, placeholder })
      .value(content)
      .disabled(props.disabled === true)
      .class(
        compactChips && type === 'number'
          ? 'w-11 min-w-0 bg-transparent px-1 [appearance:textfield] outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'
          : segment,
      )
      .on('input', ({ value }) => change(accept(value)))
  const operator = (
    items: ReadonlyArray<string>,
    selected: string,
    accept: (next: string) => FilterValue,
  ) =>
    !field.fixedOperator &&
    Select(h, {
      key: `${field.id}-operator`,
      ariaLabel: `${field.label} operator`,
      size: 'compact',
      variant: 'borderless',
      triggerClassName: '!min-w-0',
      shape: props.shape ?? 'rounded',
      reducedMotion: props.reducedMotion ?? 'user',
      props: {
        open: sameMenu(model.menu, { kind: 'operator', id: field.id }),
        value: selected,
        disabled: props.disabled === true,
        items: items.map((value) => ({ value, label: value })),
      },
      onEmit: {
        Settled: () => undefined,
        RequestedOpen: () => Message.Opened({ menu: { kind: 'operator', id: field.id } }),
        RequestedClose: () => Message.Closed({ menu: { kind: 'operator', id: field.id } }),
        Picked: ({ value }) => (typeof value === 'string' ? change(accept(value)) : undefined),
      },
    })
  switch (value.kind) {
    case 'text':
      return [
        operator(TextFilterOperator.literals, value.op, (op) =>
          Schema.is(TextFilterOperator)(op) ? { ...value, op } : value,
        ),
        value.op !== 'is empty' &&
          value.op !== 'is not empty' &&
          input(`${field.label} ${value.op}`, 'text', value.query, (query) => ({
            ...value,
            query,
          })),
      ]
    case 'number': {
      const range = (key: 'min' | 'max') =>
        input(
          `${field.label} ${key}`,
          'number',
          String(value[key] ?? ''),
          (content) => {
            const next = { ...value }
            if (content === '' || !Number.isFinite(Number(content))) delete next[key]
            else next[key] = Number(content)
            return next
          },
          compactChips ? key : undefined,
        )
      return [h.span.children('from'), range('min'), h.span.children('to'), range('max')]
    }
    case 'date':
      return [
        operator(['between', 'before', 'after'], value.op, (op) =>
          op === 'between' || op === 'before' || op === 'after' ? { ...value, op } : value,
        ),
        value.op !== 'before' &&
          input(`${field.label} from`, 'date', value.from, (from) => ({ ...value, from })),
        value.op !== 'after' &&
          input(`${field.label} to`, 'date', value.to, (to) => ({ ...value, to })),
      ]
    case 'options': {
      const options = field.options ?? []
      const menu = { kind: 'values', id: field.id } as const
      const open = sameMenu(model.menu, menu)
      const single = field.selection === 'single'
      return [
        operator(['is', 'is not'], value.op, (op) =>
          op === 'is' || op === 'is not' ? { ...value, op } : value,
        ),
        Dropdown(h, {
          key: `${field.id}-values`,
          ariaLabel: `${field.label} values`,
          size: 'compact',
          shape: props.shape ?? 'rounded',
          reducedMotion: props.reducedMotion ?? 'user',
          closeOnClick: single,
          ...(single
            ? { kinds: Object.fromEntries(options.map(({ value }) => [value, 'radio'] as const)) }
            : {}),
          ...(field.searchable ? { search: { label: `Search ${field.label} values` } } : {}),
          trigger:
            value.values.length === 0
              ? 'Choose values'
              : value.values.length === 1
                ? (options.find((option) => option.value === value.values[0])?.label ??
                  value.values[0])
                : `${value.values.length} items`,
          props: {
            open,
            ...(field.searchable ? { query: open ? model.query : '', autoHighlight: true } : {}),
            disabled: props.disabled === true,
            items: options.map((option) => ({
              ...option,
              checked: value.values.includes(option.value),
            })),
          },
          onEmit: {
            Highlighted: () => undefined,
            RequestedQuery: ({ query }) => Message.Searched({ id: field.id, query }),
            Settled: () => undefined,
            RequestedOpen: () => Message.Opened({ menu }),
            RequestedClose: () => Message.Closed({ menu }),
            Picked: ({ value: picked, checked }) =>
              change({
                ...value,
                values: checked
                  ? single
                    ? [picked]
                    : [...new Set([...value.values, picked])]
                  : value.values.filter((item) => item !== picked),
              }),
          },
        }),
      ]
    }
  }
}
