/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
import { Command } from '@effect/ui'
import { Html, HtmlCommand } from '@effect/ui/html'
import { Menu } from '@effect/ui-kit'
import {
  DataTableProps,
  DataTableEvents,
  Model,
  Message,
  initialFilter,
  matchingRows,
  type DataTableProps as Props,
  type Model as State,
  type Move,
} from './data-table-state.js'
import { dataTableFilterFields } from './data-table-filters.js'
import { FilterToolbarComponent } from './filter-toolbar-component.js'
import { appendFilter } from './filter-toolbar-state.js'
import {
  DataTableSearchButtonRef,
  DataTableSearchInputRef,
  dataTableSearch,
  tableToolIcon,
} from './data-table-toolbar.js'
import { dataTableMarkup } from './data-table-view.js'
import {
  columnWidth,
  minimumColumnWidth,
  moveColumns,
  moveRows,
  nextMove,
  orderedColumns,
  tableRows,
} from './data-table-layout.js'
import { ObserveDataTableGestures } from './data-table-gestures.js'
import { Dropdown, PreserveMenuTriggerFocus } from './dropdown.js'
import { Dialog } from './popup-dialog.js'
import { cn } from './lib/utils.js'
import { panelClass, positionerClass, rowClass } from './native-menu.js'
import { Button } from './button.js'
import { dataTablePagination } from './data-table-pagination.js'
import { fontWeights } from './lib/font-weight.js'
import { sizeMap } from './lib/size.js'

const blocked = (props: Props) => props.disabled === true || props.loading === true
function sameCell(cell: State['edit'], rowId: string, columnId: string) {
  return cell?.rowId === rowId && cell.columnId === columnId
}
function rowsEvent(props: Props, move: Move) {
  const next = moveRows(props, move)
  return next === props.rows ? undefined : DataTableEvents.RowsRequested({ rows: next })
}
function widths(props: Props, id: string, width: number) {
  return props.columns.map((column) =>
    column.id === id
      ? { ...column, width: Math.max(minimumColumnWidth, Math.round(width)) }
      : column,
  )
}

/** Data belongs to the caller. This child owns transient interaction state. */
export const DataTableComponent = Html.component({
  name: 'FluidDataTable',
  slots: ['toolbarEnd', 'beforeTable'],
  props: DataTableProps,
  model: Model,
  message: Message,
  events: DataTableEvents,
  restore: false,
}).make({
  init: () => ({
    filterRevision: 0,
    columnOpen: null,
    contextRow: null,
    activeRow: null,
    focusedRow: null,
    edit: null,
    focus: null,
    pendingMove: null,
    columnsOpen: false,
    searchOpen: false,
    pageSizeOpen: false,
  }),
  update: {
    FiltersChanged: ($, { filters }) =>
      $.props.disabled ? $.model : $.emit(DataTableEvents.FiltersRequested({ filters })),
    FilterAdded: ($, { id }) => {
      const column = $.props.columns.find((column) => column.id === id)
      if ($.props.disabled || !column || column.filter === false) return $.model
      const filters = appendFilter($.props.filters ?? [], {
        id,
        defaultValue: initialFilter(column),
      })
      return filters
        ? $.evolve({ filterRevision: $.model.filterRevision + 1 }).emit(
            DataTableEvents.FiltersRequested({ filters }),
          )
        : $.model
    },
    ColumnOpen: ($, { id }) => $.evolve({ columnOpen: $.props.disabled ? null : id }),
    Sorted: ($, { id, direction, append }) =>
      $.props.disabled
        ? $.model
        : $.evolve({ columnOpen: null }).emit(
            DataTableEvents.SortingRequested({
              sorting:
                direction === null
                  ? append
                    ? ($.props.sorting ?? []).filter((item) => item.id !== id)
                    : []
                  : [
                      ...(append ? ($.props.sorting ?? []).filter((item) => item.id !== id) : []),
                      { id, desc: direction === 'desc' },
                    ],
            }),
          ),
    Selected: ($, { id, checked }) =>
      $.props.disabled || !$.props.selectable
        ? $.model
        : $.emit(
            DataTableEvents.SelectionRequested({
              selectedIds: checked
                ? [...new Set([...($.props.selectedIds ?? []), id])]
                : ($.props.selectedIds ?? []).filter((item) => item !== id),
            }),
          ),
    SelectedPage: ($, { checked }) => {
      if ($.props.disabled || !$.props.selectable) return $.model
      const ids = tableRows($.props).rows.map(({ row }) => row.id)
      return $.emit(
        DataTableEvents.SelectionRequested({
          selectedIds: checked
            ? [...new Set([...($.props.selectedIds ?? []), ...ids])]
            : ($.props.selectedIds ?? []).filter((id) => !ids.includes(id)),
        }),
      )
    },
    SelectAll: ($, { checked }) =>
      blocked($.props) || !$.props.selectable
        ? $.model
        : $.emit(
            DataTableEvents.SelectionRequested({
              selectedIds: checked ? matchingRows($.props).map(({ id }) => id) : [],
            }),
          ),
    SelectRange: ($, { from, to, previous, checked = true }) => {
      if (blocked($.props) || !$.props.selectable) return $.model
      const rows = tableRows($.props).rows
      const a = rows.findIndex(({ row }) => row.id === from)
      const b = rows.findIndex(({ row }) => row.id === to)
      if (a < 0 || b < 0) return $.model
      const selected = new Set($.props.selectedIds)
      const before = rows.findIndex(({ row }) => row.id === previous)
      if (before >= 0)
        for (const { row } of rows.slice(Math.min(a, before), Math.max(a, before) + 1))
          selected.delete(row.id)
      for (const { row } of rows.slice(Math.min(a, b), Math.max(a, b) + 1)) {
        if (checked) selected.add(row.id)
        else selected.delete(row.id)
      }
      return $.emit(DataTableEvents.SelectionRequested({ selectedIds: [...selected] }))
    },
    SearchToggled: ($, { open }) =>
      $.evolve({ searchOpen: open }).run(
        HtmlCommand.Focus.make({
          ref: open ? DataTableSearchInputRef : DataTableSearchButtonRef,
          options: { preventScroll: true },
        }).pipe(Command.asNoop),
      ),
    Searched: ($, { search }) =>
      $.props.disabled ? $.model : $.emit(DataTableEvents.SearchRequested({ search })),
    Paged: ($, { pageIndex }) =>
      $.props.disabled ? $.model : $.emit(DataTableEvents.PageRequested({ pageIndex })),
    PageSizeOpen: ($, { open }) => $.evolve({ pageSizeOpen: !blocked($.props) && open }),
    PageSizePicked: ($, { pageSize }) => {
      const oldSize = $.props.pageSize
      if (blocked($.props) || !oldSize || !$.props.pageSizes?.includes(pageSize)) return $.model
      const { count } = tableRows($.props)
      const oldPageIndex = Math.min(
        $.props.pageIndex ?? 0,
        Math.max(0, Math.ceil(count / oldSize) - 1),
      )
      const pageIndex = Math.floor((oldPageIndex * oldSize) / pageSize)
      return $.evolve({ pageSizeOpen: false }).emit(
        DataTableEvents.PageSizeRequested({ pageSize, pageIndex }),
      )
    },
    ContextOpened: ($, { triggerId }) =>
      $.evolve({
        contextRow: $.props.disabled
          ? null
          : ($.props.rows.find(
              (row) =>
                $.props.columns.some(
                  (column) => triggerId === `${$.props.id}-context-${row.id}-${column.id}`,
                ) || triggerId === `${$.props.id}-action-${row.id}`,
            )?.id ?? null),
      }),
    ContextClosed: ($) => $.evolve({ contextRow: null }),
    ActionPicked: ($, { action }) =>
      $.props.disabled || $.model.contextRow === null
        ? $.model
        : $.evolve({ contextRow: null }).emit(
            DataTableEvents.RowActionRequested({ rowId: $.model.contextRow, action }),
          ),
    Hovered: ($, { id }) => $.evolve({ activeRow: id }),
    RowFocused: ($, { id }) => $.evolve({ focusedRow: id }),
    EditOpened: ($, cell) =>
      blocked($.props) || $.props.editable === false
        ? $.model
        : $.evolve({ edit: cell, focus: null, contextRow: null }),
    EditClosed: ($, { rowId, columnId, restore }) =>
      sameCell($.model.edit, rowId, columnId)
        ? $.evolve({ edit: null, focus: restore ? { rowId, columnId } : null })
        : $.model,
    EditCommitted: ($, { rowId, columnId, value, close, restore }) => {
      if (blocked($.props) || !sameCell($.model.edit, rowId, columnId)) return $.model
      const current = $.props.rows.find((row) => row.id === rowId)?.values[columnId]
      const next = close
        ? $.evolve({ edit: null, focus: restore ? { rowId, columnId } : null })
        : $.evolve({})
      return JSON.stringify(current) === JSON.stringify(value)
        ? next
        : next.emit(DataTableEvents.CellEditRequested({ rowId, columnId, value }))
    },
    Expanded: ($, { id, expanded }) =>
      blocked($.props)
        ? $.model
        : $.emit(
            DataTableEvents.ExpandedRequested({
              expandedIds: expanded
                ? [...new Set([...($.props.expandedIds ?? []), id])]
                : ($.props.expandedIds ?? []).filter((value) => value !== id),
            }),
          ),
    Resize: ($, { id, width }) =>
      blocked($.props) || !$.props.resizable
        ? $.model
        : $.emit(DataTableEvents.ColumnsRequested({ columns: widths($.props, id, width) })),
    ResizeStep: ($, { id, delta }) => {
      const column = $.props.columns.find((item) => item.id === id)
      if (blocked($.props) || !$.props.resizable || !column) return $.model
      return $.emit(
        DataTableEvents.ColumnsRequested({
          columns: widths($.props, id, columnWidth(column) + delta),
        }),
      )
    },
    ColumnMove: ($, move) => {
      if (blocked($.props) || !$.props.reorderColumns) return $.model
      const columns = moveColumns($.props, move)
      return columns === $.props.columns
        ? $.model
        : $.emit(DataTableEvents.ColumnsRequested({ columns }))
    },
    ColumnStep: ($, { id, step }) => {
      if (blocked($.props) || !$.props.reorderColumns) return $.model
      const order = orderedColumns($.props)
      const source = order.find((column) => column.id === id)
      const move = nextMove(
        order.filter(({ pin }) => pin === source?.pin),
        id,
        step,
      )
      if (!move) return $.model
      return $.evolve({ columnOpen: null }).emit(
        DataTableEvents.ColumnsRequested({ columns: moveColumns($.props, move) }),
      )
    },
    RowMove: ($, move) => {
      if (blocked($.props) || !$.props.reorderRows) return $.model
      const event = rowsEvent($.props, move)
      if (!event) return $.model
      return $.props.sorting?.length ? $.evolve({ pendingMove: move }) : $.emit(event)
    },
    RowStep: ($, { id, step }) => {
      if (blocked($.props) || !$.props.reorderRows) return $.model
      const shown = tableRows($.props).rows.map(({ row }) => row)
      const moved = shown.find((row) => row.id === id)
      if (!moved) return $.model
      const selected = new Set($.props.selectedIds)
      const carrying = selected.has(id) ? selected : new Set([id])
      const move = nextMove(
        shown.filter((row) => row.parentId === moved.parentId),
        id,
        step,
        carrying,
      )
      if (!move) return $.model
      const event = rowsEvent($.props, move)
      if (!event) return $.model
      return $.props.sorting?.length ? $.evolve({ pendingMove: move }) : $.emit(event)
    },
    ConfirmMove: ($, { accept }) => {
      const next = $.evolve({ pendingMove: null })
      if (!accept || !$.model.pendingMove || blocked($.props)) return next
      const event = rowsEvent($.props, $.model.pendingMove)
      return event ? next.emit(DataTableEvents.SortingRequested({ sorting: [] }), event) : next
    },
    ColumnsMenu: ($, { open }) => $.evolve({ columnsOpen: open && !blocked($.props) }),
    ToggleColumn: ($, { id }) => {
      const target = $.props.columns.find((column) => column.id === id)
      if (blocked($.props) || !$.props.columnVisibility || !target || target.hideable === false)
        return $.model
      if (!target.hidden && orderedColumns($.props).length < 2) return $.model
      return $.emit(
        DataTableEvents.ColumnsRequested({
          columns: $.props.columns.map((column) =>
            column.id === id ? { ...column, hidden: !column.hidden } : column,
          ),
        }),
      )
    },
    Freeze: ($, { id, pin }) => {
      if (blocked($.props)) return $.model
      const displayed = orderedColumns($.props)
      const index = displayed.findIndex((column) => column.id === id)
      if (index < 0) return $.model
      const selected = new Set(
        (pin === 'left' ? displayed.slice(0, index + 1) : displayed.slice(index)).map(
          (column) => column.id,
        ),
      )
      return $.evolve({ columnOpen: null }).emit(
        DataTableEvents.ColumnsRequested({
          columns: $.props.columns.map((column) => {
            if (!pin && column.pin) {
              const { pin: _pin, ...rest } = column
              return rest
            }
            return pin && selected.has(column.id) ? { ...column, pin } : column
          }),
        }),
      )
    },
    BatchRequested: ($) =>
      blocked($.props) || !$.props.batchShortcut || !$.props.selectedIds?.length
        ? $.model
        : $.emit(DataTableEvents.BatchActionRequested()),
    History: ($, { redo }) =>
      blocked($.props)
        ? $.model
        : $.emit(redo ? DataTableEvents.RedoRequested() : DataTableEvents.UndoRequested()),
  },
  view: (h, model) => {
    const props = h.props
    const iconToolbar = props.toolbar === 'icons'
    const searchFirst = iconToolbar && !props.showTitle
    const searchWraps = iconToolbar && props.searchCollapsible === false
    const { rows, count } = tableRows(props)
    const pageSize = props.pageSize ?? Math.max(1, count)
    const pageCount = Math.max(1, Math.ceil(count / pageSize))
    const size = sizeMap[props.size ?? 'default']
    const pageIndex = Math.min(props.pageIndex ?? 0, pageCount - 1)
    const interactions = {
      history: props.history === true || props.editable === true || props.reorderRows === true,
      batch: props.batchShortcut === true,
      rowMoves: props.reorderRows === true,
      columnMoves: props.reorderColumns === true,
      selectable: props.selectable === true,
    }
    const section = h.section
      .id(props.id)
      .attrs({
        'aria-label': props.label,
        'data-slot': 'data-table',
        'aria-busy': String(props.loading === true),
        'data-reduced-motion': props.reducedMotion ?? 'user',
        'data-grid-editing': model.edit ? '' : undefined,
        'data-grid-no-hover': props.rowHover === false ? '' : undefined,
      })
      .class(cn('fluid-data-table flex flex-col gap-2', props.className))
    const toolbarClassName = iconToolbar
      ? cn(
          'flex flex-wrap items-center gap-1',
          props.showTitle
            ? searchWraps
              ? 'mb-1 justify-start'
              : 'mb-1 justify-end'
            : 'justify-between',
        )
      : 'flex flex-wrap items-start justify-between gap-2'
    const beforeTrigger = [
      props.showTitle &&
        h.h3
          .class(
            cn(
              'mr-auto font-heading-display text-foreground',
              iconToolbar ? size.type.display : 'text-site-title',
              iconToolbar && props.selectable && 'pl-7',
            ),
          )
          .style(iconToolbar ? { fontVariationSettings: fontWeights.semibold } : {})
          .children(props.label),
      searchFirst && props.showSearch !== false && dataTableSearch(h, props, model),
    ]
    const afterTrigger = [
      props.columnVisibility &&
        Dropdown(h, {
          key: 'columns',
          ariaLabel: 'Columns',
          trigger: 'Columns',
          ...(iconToolbar
            ? {
                renderTrigger: (parts) =>
                  parts.trigger({
                    element: Button(h, {
                      ariaLabel: 'Columns',
                      variant: 'ghost',
                      buttonSize: props.size === 'compact' ? 'icon-compact' : 'icon',
                      shape: props.shape ?? 'rounded',
                      children: [tableToolIcon(h, 'columns')],
                    }),
                  }),
              }
            : {}),
          closeOnClick: false,
          size: props.size ?? 'default',
          shape: props.shape ?? 'rounded',
          props: {
            open: model.columnsOpen,
            disabled: blocked(props),
            items: props.columns.map((column) => ({
              value: column.id,
              label: column.header,
              checked: !column.hidden,
              disabled:
                column.hideable === false || (!column.hidden && orderedColumns(props).length <= 1),
            })),
          },
          onEmit: {
            RequestedOpen: () => Message.ColumnsMenu({ open: true }),
            RequestedClose: () => Message.ColumnsMenu({ open: false }),
            Picked: ({ value }) => Message.ToggleColumn({ id: value }),
            RequestedQuery: () => undefined,
            Highlighted: () => undefined,
            Settled: () => undefined,
          },
        }),
      !searchFirst && props.showSearch !== false && dataTableSearch(h, props, model),
      props.layoutSlots && h.slots.toolbarEnd,
    ]
    const beforeChips = props.layoutSlots && h.slots.beforeTable
    const toolbar = FilterToolbarComponent(h, {
      key: 'filters',
      props: {
        id: props.id,
        fields: props.showFilters === false ? [] : dataTableFilterFields(props),
        filters: props.filters ?? [],
        layout: iconToolbar ? 'table-icons' : 'table-text',
        toolbarClassName,
        showControls: props.showFilters !== false,
        revealRevision: model.filterRevision,
        ...(props.disabled === undefined ? {} : { disabled: props.disabled }),
        ...(props.size === undefined ? {} : { size: props.size }),
        ...(props.shape === undefined ? {} : { shape: props.shape }),
        ...(props.reducedMotion === undefined ? {} : { reducedMotion: props.reducedMotion }),
        ...(props.filtersInitiallyHidden === undefined
          ? {}
          : { initiallyHidden: props.filtersInitiallyHidden }),
      },
      slots: { beforeTrigger, afterTrigger, beforeChips },
      onEmit: { FiltersRequested: ({ filters }) => Message.FiltersChanged({ filters }) },
    })
    return (
      blocked(props) ? section : section.onMount(ObserveDataTableGestures(interactions))
    ).children(
      toolbar,
      Menu(h, {
        key: 'row-context',
        props: {
          open: model.contextRow !== null,
          modal: false,
          disabled: props.disabled === true,
          sideOffset: 4,
          items: props.rowActions ?? [],
        },
        onEmit: {
          RequestedOpen: ({ triggerId }) => Message.ContextOpened({ triggerId }),
          RequestedClose: () => Message.ContextClosed(),
          Picked: ({ value }) => Message.ActionPicked({ action: value }),
          Highlighted: () => undefined,
          RequestedQuery: () => undefined,
          Settled: () => undefined,
        },
        view: (parts) =>
          h.div
            .class('relative')
            .onMount(PreserveMenuTriggerFocus({}))
            .children(
              dataTableMarkup(h, props, model, rows, {
                context: (row) => parts.contextTrigger(row),
                trigger: (button) => parts.trigger({ element: button }),
              }),
              parts
                .positioner(h.div)
                .class(positionerClass)
                .children(
                  parts
                    .popup(h.div)
                    .attr('aria-label', 'Row actions')
                    .class(panelClass(props))
                    .children(
                      (props.rowActions ?? []).map((action) =>
                        parts
                          .item({ element: h.div, value: action.value })
                          .class(rowClass(props))
                          .children(action.label),
                      ),
                    ),
                ),
            ),
      }),
      model.pendingMove &&
        Dialog(h, {
          key: 'clear-sort',
          props: { open: true },
          title: 'Remove sorting?',
          description: 'Rows can only be moved while the table isn’t sorted.',
          content: () => null,
          footer: () =>
            h.div.class('flex w-full justify-end gap-2').children(
              Button(h, {
                variant: 'ghost',
                onPress: Message.ConfirmMove({ accept: false }),
                children: ['Cancel'],
              }),
              Button(h, {
                onPress: Message.ConfirmMove({ accept: true }),
                children: ['Remove sorting'],
              }),
            ),
          onEmit: {
            RequestedClose: () => Message.ConfirmMove({ accept: false }),
            RequestedOpen: () => undefined,
            Settled: () => undefined,
          },
        }),
      props.showFooter !== false &&
        dataTablePagination(h, props, {
          count,
          rowsOnPage: rows.length,
          pageCount,
          pageIndex,
          pageSize,
          open: model.pageSizeOpen,
        }),
    )
  },
})
