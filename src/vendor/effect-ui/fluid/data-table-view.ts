/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import {
  Table,
  TableHead,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableEmpty,
} from './table.js'
import { Checkbox } from './checkbox.js'
import { Dropdown } from './dropdown.js'
import { cn } from './lib/utils.js'
import { ScrollArea } from './scroll-area.js'
import { displayCell } from './data-table-cell.js'
import {
  orderedColumns,
  minimumColumnWidth,
  columnWidth,
  type DisplayRow,
} from './data-table-layout.js'
import {
  Message,
  type DataTableProps,
  type DataTableColumn,
  type Model,
} from './data-table-state.js'

type H = Html.H<Message>
interface RowMenuParts {
  readonly context: (
    row: Html.Element<Message, never, Html.Events, HTMLDivElement, 'div'>,
  ) => Html.Element<Message, never, Html.Events, HTMLDivElement, 'div'>
  readonly trigger: (
    button: Html.Element<Message, never, Html.Events, HTMLButtonElement, 'button'>,
  ) => Html.Element<Message, never, Html.Events, HTMLButtonElement, 'button'>
}
const pinStyle: (
  props: DataTableProps,
  columns: ReadonlyArray<DataTableColumn>,
  column: DataTableColumn,
) => Readonly<Record<string, string>> = (props, columns, column) => {
  if (!column.pin)
    return { width: `${column.width ?? 166}px`, minWidth: `${column.width ?? 166}px` }
  const index = columns.findIndex((item) => item.id === column.id)
  const preceding = column.pin === 'left' ? columns.slice(0, index) : columns.slice(index + 1)
  const offset = preceding
    .filter((item) => item.pin === column.pin)
    .reduce((sum, item) => sum + (item.width ?? 166), 0)
  return {
    position: 'sticky',
    zIndex: '20',
    background: 'var(--background)',
    width: `${column.width ?? 166}px`,
    minWidth: `${column.width ?? 166}px`,
    [column.pin]: `${offset + (column.pin === 'left' ? leadingWidth(props) : props.rowActions?.length ? 36 : 0)}px`,
  }
}
const leadingWidth = (props: DataTableProps) =>
  (props.selectable ? 28 : 0) + (props.reorderRows ? 28 : 0)
const checkboxLeft = (props: DataTableProps) => (props.reorderRows ? { left: '28px' } : {})
const handleIcon = (h: H) =>
  h.svg
    .attrs({
      viewBox: '0 0 16 16',
      width: '14',
      height: '14',
      fill: 'currentColor',
      'aria-hidden': 'true',
    })
    .children([4, 8, 12].map((cy) => h.circle.attrs({ cx: '8', cy: String(cy), r: '1' })))
function layers(h: H, pinned: boolean) {
  return h.div
    .attr('aria-hidden', 'true')
    .class('fluid-data-table-cell-layers pointer-events-none absolute inset-0 overflow-hidden')
    .children(
      h.div.class('fluid-data-table-selection absolute inset-0 bg-active'),
      h.div
        .attrs({ 'data-grid-pin-hover': pinned ? '' : undefined })
        .class('fluid-data-table-hover absolute inset-0 bg-hover'),
    )
}
function checkbox(
  h: H,
  props: DataTableProps,
  id: string,
  label: string,
  checked: boolean,
  mixed: boolean,
  event: (checked: boolean) => Message,
) {
  return Checkbox(h, {
    key: id,
    props: {
      id: `${props.id}-${id}`,
      label,
      checked,
      indeterminate: mixed,
      disabled: props.disabled === true || props.loading === true,
      className: '[&>span:last-child]:sr-only',
      size: props.size ?? 'default',
      shape: props.shape ?? 'rounded',
      reducedMotion: props.reducedMotion ?? 'user',
    },
    onEmit: { ChangeRequested: ({ checked }) => event(checked) },
  })
}
export function dataTableMarkup(
  h: H,
  props: DataTableProps,
  model: Model,
  rows: ReadonlyArray<DisplayRow>,
  menu: RowMenuParts,
) {
  const columns = orderedColumns(props)
  const treeLayout = props.rows.some(({ parentId }) => parentId !== undefined)
  const selected = props.selectedIds ?? []
  const rowStop = rows.some(({ row }) => row.id === model.focusedRow)
    ? model.focusedRow
    : rows[0]?.row.id
  const all = rows.length > 0 && rows.every(({ row }) => selected.includes(row.id))
  const some = rows.some(({ row }) => selected.includes(row.id))
  const totalColumns =
    columns.length +
    (props.selectable ? 1 : 0) +
    (props.reorderRows ? 1 : 0) +
    (props.rowActions?.length ? 1 : 0)
  const minWidth =
    columns.reduce((total, column) => total + columnWidth(column), leadingWidth(props)) +
    (props.rowActions?.length ? 36 : 0)
  return ScrollArea(h, {
    key: 'table-scroll',
    orientation: 'horizontal',
    shape: props.shape ?? 'rounded',
    className: 'min-w-0',
    viewportClassName: 'fluid-data-table-scroll relative',
    contentClassName: 'min-w-full',
    children: [
      Table(h, {
        size: props.size ?? 'default',
        className: 'table-fixed',
        children: [
          TableHeader(h, {
            children: [
              TableRow(h, {
                children: [
                  props.reorderRows &&
                    TableHead(h, {
                      className: 'sticky left-0 z-30 w-7 min-w-7 bg-background !px-0',
                      children: [h.span.class('sr-only').children('Reorder rows')],
                    }),
                  props.selectable &&
                    TableHead(h, {
                      className: 'sticky left-0 z-30 w-7 min-w-7 bg-background !pr-1 !pl-2',
                      children: [
                        h.div
                          .class('flex h-[1lh] items-center')
                          .children(
                            checkbox(
                              h,
                              props,
                              'select-page',
                              'Select all rows on this page',
                              all,
                              !all && some,
                              (checked) => Message.SelectedPage({ checked }),
                            ),
                          ),
                      ],
                    })
                      .style(checkboxLeft(props))
                      .attr('data-grid-select', ''),
                  ...columns.map((column) => {
                    const sort = props.sorting?.find((sort) => sort.id === column.id)
                    const layout = props.reorderColumns || props.columnVisibility || props.resizable
                    const title = column.header + (sort ? (sort.desc ? ' ↓' : ' ↑') : '')
                    const reorder = props.reorderColumns && !props.disabled && !props.loading
                    const options = [
                      ...(column.sortable === false
                        ? []
                        : [
                            { value: 'asc', label: 'Sort ascending' },
                            { value: 'desc', label: 'Sort descending' },
                            { value: 'none', label: 'Clear sort' },
                          ]),
                      ...(layout && column.filter !== false
                        ? [{ value: 'filter', label: 'Add filter' }]
                        : []),
                      ...(reorder
                        ? [
                            { value: 'left', label: 'Move left' },
                            { value: 'right', label: 'Move right' },
                          ]
                        : []),
                      ...(layout
                        ? [
                            { value: 'freeze-left', label: 'Freeze through here' },
                            { value: 'freeze-right', label: 'Freeze right from here' },
                          ]
                        : []),
                      ...(layout && column.pin
                        ? [{ value: 'unfreeze', label: 'Unfreeze columns' }]
                        : []),
                    ]
                    return TableHead(h, {
                      className:
                        'relative group/column data-[grid-drop=before]:shadow-[inset_2px_0_var(--fluid-accent)] data-[grid-drop=after]:shadow-[inset_-2px_0_var(--fluid-accent)]',
                      children: [
                        options.length === 0
                          ? h.span.children(column.header)
                          : Dropdown(h, {
                              key: `sort-${column.id}`,
                              ariaLabel: column.header,
                              trigger: title,
                              ...(reorder
                                ? {
                                    renderTrigger: (parts) =>
                                      parts
                                        .trigger({
                                          element: h.button
                                            .attrs({
                                              type: 'button',
                                              'aria-label': column.header,
                                              'data-grid-column-drag': column.id,
                                            })
                                            .class(
                                              'block w-full truncate text-left outline-none focus-visible:underline touch-pan-y',
                                            ),
                                        })
                                        .children(title),
                                  }
                                : {}),
                              size: props.size ?? 'default',
                              shape: props.shape ?? 'rounded',
                              reducedMotion: props.reducedMotion ?? 'user',
                              props: {
                                open: model.columnOpen === column.id,
                                disabled: props.disabled === true,
                                items: options,
                              },
                              onEmit: {
                                RequestedOpen: () => Message.ColumnOpen({ id: column.id }),
                                RequestedClose: () => Message.ColumnOpen({ id: null }),
                                Picked: ({ value }) => {
                                  switch (value) {
                                    case 'left':
                                    case 'right':
                                      return Message.ColumnStep({
                                        id: column.id,
                                        step: value === 'left' ? -1 : 1,
                                      })
                                    case 'filter':
                                      return Message.FilterAdded({ id: column.id })
                                    case 'freeze-left':
                                    case 'freeze-right':
                                    case 'unfreeze':
                                      return Message.Freeze({
                                        id: column.id,
                                        pin:
                                          value === 'unfreeze'
                                            ? null
                                            : value === 'freeze-left'
                                              ? 'left'
                                              : 'right',
                                      })
                                    default:
                                      return Message.Sorted({
                                        id: column.id,
                                        direction:
                                          value === 'asc' || value === 'desc' ? value : null,
                                      })
                                  }
                                },
                                Highlighted: () => undefined,
                                RequestedQuery: () => undefined,
                                Settled: () => undefined,
                              },
                            }),
                        props.resizable &&
                          !props.disabled &&
                          !props.loading &&
                          h.div
                            .attrs({
                              role: 'separator',
                              tabindex: '0',
                              'aria-orientation': 'vertical',
                              'aria-label': `Resize ${column.header}`,
                              'aria-valuenow': String(columnWidth(column)),
                              'aria-valuemin': String(minimumColumnWidth),
                              'data-grid-resize': column.id,
                            })
                            .class(
                              'group/resize absolute inset-y-0 -right-1 z-20 w-2 cursor-col-resize touch-none select-none outline-none in-[th:last-child]:right-0',
                            )
                            .on(
                              'keydown',
                              ({ key, alt, meta, ctrl, shift }) => {
                                if (
                                  alt ||
                                  meta ||
                                  ctrl ||
                                  shift ||
                                  (key !== 'ArrowLeft' && key !== 'ArrowRight')
                                )
                                  return
                                return Message.ResizeStep({
                                  id: column.id,
                                  delta: key === 'ArrowLeft' ? -16 : 16,
                                })
                              },
                              { preventDefault: true },
                            )
                            .children(
                              h.span.class(
                                'absolute inset-y-0 left-[3px] w-px bg-transparent transition-colors duration-80 in-[th:last-child]:left-auto in-[th:last-child]:right-0 group-hover/resize:bg-[var(--fluid-accent,#6B97FF)] group-focus-visible/resize:bg-[var(--focus-ring,#6B97FF)]',
                              ),
                            ),
                      ],
                    })
                      .key(column.id)
                      .style(pinStyle(props, columns, column))
                      .attrs({
                        'data-grid-column': column.id,
                        'data-grid-sortable': column.sortable === false ? undefined : '',
                        'aria-sort': sort ? (sort.desc ? 'descending' : 'ascending') : 'none',
                      })
                  }),
                  !!props.rowActions?.length &&
                    TableHead(h, {
                      className: 'sticky right-0 z-30 w-9 min-w-9 bg-background',
                      children: [h.span.class('sr-only').children('Actions')],
                    }),
                ],
              }),
            ],
          }),
          TableBody(h, {
            children: props.loading
              ? Array.from({ length: Math.min(props.pageSize ?? 5, 10) }, (_, index) =>
                  TableRow(h, {
                    index,
                    children: [
                      h.td
                        .attr('colspan', String(totalColumns))
                        .class('px-3 py-(--table-cell-py)')
                        .children(
                          h.div
                            .class('flex h-[1lh] items-center')
                            .children(
                              h.div
                                .attr('aria-hidden', 'true')
                                .class('h-4 w-full rounded bg-hover motion-safe:animate-pulse'),
                            ),
                        ),
                    ],
                  }).key(`loading-${index}`),
                )
              : rows.length === 0
                ? [
                    TableEmpty(h, {
                      columns: totalColumns,
                      title:
                        props.emptyState?.title ??
                        (props.rows.length === 0 || props.empty ? 'No data' : 'No results'),
                      description: props.emptyState
                        ? (props.emptyState.description ?? '')
                        : props.rows.length === 0 || props.empty
                          ? 'No rows to display.'
                          : 'Try adjusting your search or filters.',
                    }),
                  ]
                : rows.map(({ row, depth, expandable }, index) => {
                    const isSelected = selected.includes(row.id)
                    const rowNode = TableRow(h, {
                      index,
                      className:
                        'data-[grid-drop=before]:*:shadow-[inset_0_2px_var(--fluid-accent)] data-[grid-drop=after]:*:shadow-[inset_0_-2px_var(--fluid-accent)]',
                      ...(props.selectable ? { selected: isSelected } : {}),
                      active: props.rowHover !== false && model.activeRow === row.id,
                      children: [
                        props.reorderRows &&
                          TableCell(h, {
                            className: 'sticky left-0 z-20 w-7 min-w-7 bg-background !px-0',
                            children: [
                              layers(h, true),
                              h.button
                                .attrs({
                                  type: 'button',
                                  'aria-label': `Move row ${row.id}`,
                                  'data-grid-row-drag': row.id,
                                })
                                .disabled(props.disabled === true || props.loading === true)
                                .class(
                                  'absolute inset-0 z-10 m-auto grid size-7 touch-none cursor-grab place-items-center text-muted-foreground outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
                                )
                                .children(handleIcon(h)),
                            ],
                          }),
                        props.selectable &&
                          TableCell(h, {
                            className: 'sticky left-0 z-20 w-7 bg-background !pr-1 !pl-2',
                            children: [
                              layers(h, true),
                              h.div
                                .class('relative z-10 flex h-[1lh] items-center')
                                .children(
                                  checkbox(
                                    h,
                                    props,
                                    `select-${row.id}`,
                                    `Select row ${row.id}`,
                                    isSelected,
                                    false,
                                    (checked) => Message.Selected({ id: row.id, checked }),
                                  ),
                                ),
                            ],
                          })
                            .style(checkboxLeft(props))
                            .attr('data-grid-select', ''),
                        ...columns.map((column, columnIndex) =>
                          TableCell(h, {
                            className: cn(
                              'relative text-foreground',
                              columns.some(({ lines }) => lines === 'wrap') && 'align-top',
                            ),
                            children: [
                              layers(h, !!column.pin),
                              displayCell(
                                h,
                                props,
                                model,
                                row,
                                column,
                                menu.context,
                                depth,
                                expandable,
                                columnIndex === 0,
                                treeLayout,
                              ),
                            ],
                          })
                            .key(column.id)
                            .style(pinStyle(props, columns, column))
                            .attr('data-grid-column', column.id),
                        ),
                        !!props.rowActions?.length &&
                          TableCell(h, {
                            className: 'sticky right-0 z-20 w-9 bg-background !px-1',
                            children: [
                              layers(h, true),
                              menu.trigger(
                                h.button
                                  .id(`${props.id}-action-${row.id}`)
                                  .attrs({
                                    type: 'button',
                                    'aria-label': `Actions for row ${row.id}`,
                                    'data-menu-trigger': '',
                                  })
                                  .class(
                                    'absolute inset-y-0 right-1 z-10 my-auto flex size-7 items-center justify-center rounded text-muted-foreground outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
                                  )
                                  .children('⋯'),
                              ),
                            ],
                          }),
                      ],
                    })
                      .key(row.id)
                      .id(`${props.id}-row-${row.id}`)
                      .attrs({
                        'data-grid-row': row.id,
                        'data-selected': isSelected ? '' : undefined,
                        'data-grid-depth': depth > 0 ? String(depth) : undefined,
                        'data-grid-expandable': expandable ? '' : undefined,
                        'data-grid-expanded': props.expandedIds?.includes(row.id) ? '' : undefined,
                        'data-grid-parent': row.parentId,
                        tabindex:
                          props.reorderRows || props.selectable || expandable
                            ? row.id === rowStop
                              ? '0'
                              : '-1'
                            : undefined,
                      })
                      .on('focusin', Message.RowFocused({ id: row.id }))
                      .on('mouseenter', Message.Hovered({ id: row.id }))
                      .on('mouseleave', Message.Hovered({ id: null }))
                    return rowNode
                  }),
          }),
        ],
      }).style({ minWidth: `${minWidth}px` }),
    ],
  })
}
