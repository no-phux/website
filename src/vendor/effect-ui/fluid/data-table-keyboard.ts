import { Schema } from 'effect'
import { Message } from './data-table-state.js'

export const DataTableKeyboard = Schema.Struct({
  history: Schema.Boolean,
  batch: Schema.Boolean,
  rowMoves: Schema.Boolean,
  columnMoves: Schema.Boolean,
  selectable: Schema.Boolean,
})

type Options = typeof DataTableKeyboard.Type
export const columnAt = (target: Element) => target.closest<HTMLElement>('th[data-grid-column]')
export function sortColumn(column: HTMLElement, id: string) {
  return Message.Sorted({
    id,
    direction: column.getAttribute('aria-sort') === 'ascending' ? 'desc' : 'asc',
    append: true,
  })
}

export function dataTableKeydown(
  root: HTMLElement,
  window: Window & typeof globalThis,
  options: Options,
  publish: (message: Message) => void,
) {
  let selectionAnchor: string | undefined
  let rangeHead: string | undefined
  const rowsOf = () => [...root.querySelectorAll<HTMLElement>('tr[data-grid-row]')]
  const clicked = (event: MouseEvent) => {
    const target = event.target
    if (!options.selectable || !(target instanceof window.Element)) return
    const cell = target.closest('[data-grid-select]')
    const row = cell?.closest<HTMLElement>('[data-grid-row]')
    const id = row?.dataset.gridRow
    if (!row || !id) return
    const anchor = rowsOf().some((node) => node.dataset.gridRow === selectionAnchor)
      ? selectionAnchor
      : undefined
    if (event.shiftKey && anchor && anchor !== id) {
      event.preventDefault()
      event.stopImmediatePropagation()
      publish(
        Message.SelectRange({ from: anchor, to: id, checked: !row.hasAttribute('data-selected') }),
      )
    } else if (!target.closest('input[type=checkbox],label')) {
      event.preventDefault()
      publish(Message.Selected({ id, checked: !row.hasAttribute('data-selected') }))
    }
    selectionAnchor = id
    rangeHead = undefined
  }
  const keydown = (event: KeyboardEvent) => {
    const target = event.target
    if (
      event.isComposing ||
      event.defaultPrevented ||
      !(target instanceof window.Element) ||
      target.closest('[role=menu],[role=listbox]') ||
      root.hasAttribute('data-grid-editing')
    )
      return
    const pointed = target === root.ownerDocument.body && root.matches(':hover')
    if (!pointed && !root.contains(target)) return
    const moveFocus = (row: HTMLElement) => {
      event.preventDefault()
      event.stopPropagation()
      row.focus()
    }
    const column = columnAt(target)
    const columnId = column?.dataset.gridColumn
    const key = event.key.toLowerCase()
    if (
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      key === 'arrowdown' &&
      (target.matches('input[type=search]') || (column && !target.closest('[role=separator]')))
    ) {
      const first = rowsOf()[0]
      if (first) moveFocus(first)
      return
    }
    if (target.closest('input:not([type=checkbox]),textarea,select,[contenteditable=true]')) return
    const handle = (message: Message) => {
      event.preventDefault()
      event.stopPropagation()
      publish(message)
    }
    if (event.metaKey || event.ctrlKey) {
      if (
        options.history &&
        !event.altKey &&
        (key === 'z' || (key === 'y' && event.ctrlKey && !event.metaKey))
      )
        handle(Message.History({ redo: key === 'y' || event.shiftKey }))
      else if (options.batch && key === 'k' && root.querySelector('[data-grid-row][data-selected]'))
        handle(Message.BatchRequested())
      else if (options.selectable && key === 'a' && !event.altKey)
        handle(Message.SelectAll({ checked: true }))
      return
    }
    const row = pointed
      ? root.querySelector<HTMLElement>('tr[data-grid-row]:hover')
      : target.closest<HTMLElement>('tr[data-grid-row]')
    const rowId = row?.dataset.gridRow
    if (event.altKey) {
      if (rowId && options.rowMoves && (key === 'arrowup' || key === 'arrowdown'))
        handle(Message.RowStep({ id: rowId, step: key === 'arrowup' ? -1 : 1 }))
      else if (columnId && options.columnMoves && (key === 'arrowleft' || key === 'arrowright'))
        handle(Message.ColumnStep({ id: columnId, step: key === 'arrowleft' ? -1 : 1 }))
      return
    }
    if (
      (key === 'enter' || key === ' ') &&
      event.shiftKey &&
      columnId &&
      column?.hasAttribute('data-grid-sortable')
    ) {
      handle(sortColumn(column, columnId))
      return
    }
    if (options.selectable && key === 'escape' && root.querySelector('tr[data-selected]')) {
      selectionAnchor = undefined
      rangeHead = undefined
      handle(Message.SelectAll({ checked: false }))
      return
    }
    if (!row || !rowId) return
    if ((key === 'arrowleft' || key === 'arrowright') && row === target && !event.shiftKey) {
      const isExpanded = row.hasAttribute('data-grid-expanded')
      if (row.hasAttribute('data-grid-expandable') && (key === 'arrowright') !== isExpanded) {
        handle(Message.Expanded({ id: rowId, expanded: !isExpanded }))
      } else {
        const next = rowsOf().find((node) =>
          key === 'arrowright'
            ? node.dataset.gridParent === rowId
            : node.dataset.gridRow === row.dataset.gridParent,
        )
        if (next) moveFocus(next)
      }
      return
    }
    const onBox = !!target.closest('[data-grid-select]')
    if (
      (key === 'x' || ((key === ' ' || key === 'enter') && (row === target || onBox || pointed))) &&
      !event.repeat
    ) {
      selectionAnchor = rowId
      rangeHead = undefined
      if (options.selectable)
        handle(Message.Selected({ id: rowId, checked: !row.hasAttribute('data-selected') }))
      else if (key !== 'x' && row.hasAttribute('data-grid-expandable'))
        handle(Message.Expanded({ id: rowId, expanded: !row.hasAttribute('data-grid-expanded') }))
      return
    }
    if (key !== 'arrowup' && key !== 'arrowdown' && key !== 'home' && key !== 'end') return
    const rows = rowsOf()
    const at = rows.indexOf(row)
    const columnIndex = target.closest('td')?.cellIndex
    const control = (candidate: HTMLElement) =>
      row === target || pointed
        ? candidate
        : columnIndex === undefined
          ? null
          : candidate
              .querySelectorAll('td')
              [columnIndex]?.querySelector<HTMLElement>(
                'button,a[href],input,[role=checkbox],[tabindex]:not([tabindex="-1"])',
              )
    const order =
      key === 'home'
        ? rows.slice(0, at)
        : key === 'end'
          ? rows.slice(at + 1).reverse()
          : key === 'arrowup'
            ? rows.slice(0, at).reverse()
            : rows.slice(at + 1)
    const next = order.find((candidate) => control(candidate))
    const nextControl = next && control(next)
    if (!next || !nextControl) return
    if (
      event.shiftKey &&
      options.selectable &&
      next.dataset.gridRow &&
      (key === 'arrowup' || key === 'arrowdown')
    ) {
      if (!rows.some((candidate) => candidate.dataset.gridRow === selectionAnchor)) {
        selectionAnchor = rowId
        rangeHead = undefined
      }
      handle(
        Message.SelectRange({
          from: selectionAnchor ?? rowId,
          to: next.dataset.gridRow,
          previous: rangeHead ?? rowId,
        }),
      )
      rangeHead = next.dataset.gridRow
    } else if (!event.shiftKey) rangeHead = undefined
    moveFocus(nextControl)
  }
  return { keydown, clicked }
}
