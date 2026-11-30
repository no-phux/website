import {
  matchingRows,
  type DataTableColumn,
  type DataTableProps,
  type DataTableRow,
  type Move,
} from './data-table-state.js'

export const minimumColumnWidth = 64
export const columnWidth = (column: DataTableColumn) => column.width ?? 166

export function orderedColumns(props: DataTableProps) {
  const visible = props.columns.filter(({ hidden }) => !hidden)
  return [
    ...visible.filter(({ pin }) => pin === 'left'),
    ...visible.filter(({ pin }) => !pin),
    ...visible.filter(({ pin }) => pin === 'right'),
  ]
}

export function moveBeforeOrAfter<T extends { readonly id: string }>(
  items: ReadonlyArray<T>,
  ids: ReadonlySet<string>,
  move: Move,
) {
  if (ids.has(move.target)) return items
  const carrying = items.filter(({ id }) => ids.has(id))
  const left = items.filter(({ id }) => !ids.has(id))
  const index = left.findIndex(({ id }) => id === move.target)
  if (index < 0 || carrying.length === 0) return items
  const insertion = index + (move.placement === 'after' ? 1 : 0)
  return [...left.slice(0, insertion), ...carrying, ...left.slice(insertion)]
}

export function moveColumns(props: DataTableProps, move: Move) {
  const columns = orderedColumns(props)
  const source = columns.find(({ id }) => id === move.id)
  const target = columns.find(({ id }) => id === move.target)
  if (!source || !target || source.pin !== target.pin) return props.columns
  return moveBeforeOrAfter(props.columns, new Set([source.id]), move)
}

export function moveRows(props: DataTableProps, move: Move) {
  const source = props.rows.find(({ id }) => id === move.id)
  const target = props.rows.find(({ id }) => id === move.target)
  if (!source || !target || source.parentId !== target.parentId) return props.rows
  const selected = new Set(props.selectedIds)
  const carrying = selected.has(source.id)
    ? props.rows.filter((row) => row.parentId === source.parentId && selected.has(row.id))
    : [source]
  return moveBeforeOrAfter(props.rows, new Set(carrying.map(({ id }) => id)), move)
}

export function nextMove(
  items: ReadonlyArray<{ readonly id: string }>,
  id: string,
  step: -1 | 1,
  carrying: ReadonlySet<string> = new Set([id]),
): Move | undefined {
  const index = items.findIndex((item) => item.id === id)
  if (index < 0) return
  for (let next = index + step; next >= 0 && next < items.length; next += step) {
    const target = items[next]
    if (target && !carrying.has(target.id))
      return { id, target: target.id, placement: step < 0 ? 'before' : 'after' }
  }
}

export interface DisplayRow {
  readonly row: DataTableRow
  readonly depth: number
  readonly expandable: boolean
}

export function tableRows(props: DataTableProps) {
  const matched = matchingRows(props)
  if (props.empty) return { rows: [], count: 0 }
  const byId = new Map(props.rows.map((row) => [row.id, row]))
  const visible = new Set(matched.map(({ id }) => id))
  for (const row of matched) {
    let parent = row.parentId
    while (parent && !visible.has(parent) && byId.has(parent)) {
      visible.add(parent)
      parent = byId.get(parent)?.parentId
    }
  }
  const grouped = new Map<string | undefined, DataTableRow[]>()
  const sortRank = new Map(matched.map(({ id }, index) => [id, index]))
  for (const row of props.rows) {
    if (!visible.has(row.id)) continue
    const parent =
      row.parentId !== row.id && byId.has(row.parentId ?? '') ? row.parentId : undefined
    const siblings = grouped.get(parent) ?? []
    siblings.push(row)
    grouped.set(parent, siblings)
  }
  if (props.sorting?.length) {
    for (const siblings of grouped.values()) {
      siblings.sort((a, b) => (sortRank.get(a.id) ?? Infinity) - (sortRank.get(b.id) ?? Infinity))
    }
  }
  const roots = grouped.get(undefined) ?? []
  const count = roots.length
  const pageSize = props.pageSize ?? Math.max(1, count)
  const index = Math.min(props.pageIndex ?? 0, Math.max(0, Math.ceil(count / pageSize) - 1))
  const expanded = new Set(props.expandedIds)
  const rows: DisplayRow[] = []
  const shown = new Set<string>()
  const add = (row: DataTableRow, depth: number) => {
    if (shown.has(row.id)) return
    shown.add(row.id)
    const children = grouped.get(row.id) ?? []
    rows.push({ row, depth, expandable: children.length > 0 })
    if (expanded.has(row.id)) for (const child of children) add(child, depth + 1)
  }
  for (const root of roots.slice(index * pageSize, (index + 1) * pageSize)) add(root, 0)
  return { rows, count }
}
