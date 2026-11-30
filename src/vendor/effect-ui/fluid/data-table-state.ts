/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
import { UiSchema } from '@effect/ui'
import { Schema } from 'effect'
import { Filters, FilterValue as DataTableFilterValue } from './filter-schema.js'
export {
  Filters,
  FilterValue as DataTableFilterValue,
  TextFilterOperator as TextOperator,
} from './filter-schema.js'

export const DataTableValue = Schema.Union([
  Schema.String,
  Schema.Finite,
  Schema.Boolean,
  Schema.Null,
  Schema.Array(Schema.String),
])
export const DataTableRow = Schema.Struct({
  id: Schema.String,
  values: Schema.Record(Schema.String, DataTableValue),
  parentId: Schema.optionalKey(Schema.String),
})
const Option = Schema.Struct({
  value: Schema.String,
  label: Schema.optionalKey(Schema.String),
  color: Schema.optionalKey(Schema.Literals(['gray', 'blue', 'amber', 'green', 'red'])),
})
export const DataTableEditor = Schema.Union([
  Schema.Struct({
    type: Schema.Literal('text'),
    placeholder: Schema.optionalKey(Schema.String),
    link: Schema.optionalKey(Schema.Boolean),
  }),
  Schema.Struct({
    type: Schema.Literal('number'),
    placeholder: Schema.optionalKey(Schema.String),
    options: Schema.optionalKey(Schema.Array(Schema.Finite)),
  }),
  Schema.Struct({ type: Schema.Literal('date'), placeholder: Schema.optionalKey(Schema.String) }),
  Schema.Struct({
    type: Schema.Literal('tags'),
    placeholder: Schema.optionalKey(Schema.String),
    options: Schema.optionalKey(Schema.Array(Schema.String)),
    creatable: Schema.optionalKey(Schema.Boolean),
  }),
  Schema.Struct({ type: Schema.Literal('select'), options: Schema.Array(Option) }),
])
export type DataTableEditor = typeof DataTableEditor.Type
export const DataTableColumn = Schema.Struct({
  id: Schema.String,
  header: Schema.String,
  width: Schema.optionalKey(Schema.Finite),
  sortable: Schema.optionalKey(Schema.Boolean),
  filter: Schema.optionalKey(
    Schema.Union([Schema.Literals(['text', 'number', 'date', 'options']), Schema.Boolean]),
  ),
  options: Schema.optionalKey(
    Schema.Array(Schema.Struct({ value: Schema.String, label: Schema.String })),
  ),
  pin: Schema.optionalKey(Schema.Literals(['left', 'right'])),
  editor: Schema.optionalKey(DataTableEditor),
  hidden: Schema.optionalKey(Schema.Boolean),
  hideable: Schema.optionalKey(Schema.Boolean),
  lines: Schema.optionalKey(Schema.Literals([1, 2, 'wrap'])),
  display: Schema.optionalKey(Schema.Literals(['dollars', 'euros', 'day', 'kilobytes', 'keys'])),
  badges: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.Literals(['gray', 'blue', 'amber', 'green', 'red'])),
  ),
})
export const Sorting = Schema.Array(Schema.Struct({ id: Schema.String, desc: Schema.Boolean }))
export const TableColumns = Schema.Array(DataTableColumn)
export const TableRows = Schema.Array(DataTableRow)
const Cell = Schema.Struct({ rowId: Schema.String, columnId: Schema.String })
const Move = Schema.Struct({
  id: Schema.String,
  target: Schema.String,
  placement: Schema.Literals(['before', 'after']),
})
export type Move = typeof Move.Type
export const DataTableProps = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  rows: TableRows,
  columns: TableColumns,
  filters: Schema.optionalKey(Filters),
  sorting: Schema.optionalKey(Sorting),
  selectedIds: Schema.optionalKey(Schema.Array(Schema.String)),
  search: Schema.optionalKey(Schema.String),
  selectable: Schema.optionalKey(Schema.Boolean),
  editable: Schema.optionalKey(Schema.Boolean),
  resizable: Schema.optionalKey(Schema.Boolean),
  reorderColumns: Schema.optionalKey(Schema.Boolean),
  reorderRows: Schema.optionalKey(Schema.Boolean),
  columnVisibility: Schema.optionalKey(Schema.Boolean),
  expandedIds: Schema.optionalKey(Schema.Array(Schema.String)),
  searchColumn: Schema.optionalKey(Schema.String),
  searchPlaceholder: Schema.optionalKey(Schema.String),
  searchCollapsible: Schema.optionalKey(Schema.Boolean),
  showTitle: Schema.optionalKey(Schema.Boolean),
  toolbar: Schema.optionalKey(Schema.Literals(['text', 'icons'])),
  rowHover: Schema.optionalKey(Schema.Boolean),
  showFilters: Schema.optionalKey(Schema.Boolean),
  filtersInitiallyHidden: Schema.optionalKey(Schema.Boolean),
  showFooter: Schema.optionalKey(Schema.Boolean),
  layoutSlots: Schema.optionalKey(Schema.Boolean),
  showSearch: Schema.optionalKey(Schema.Boolean),
  history: Schema.optionalKey(Schema.Boolean),
  batchShortcut: Schema.optionalKey(Schema.Boolean),
  disabled: Schema.optionalKey(Schema.Boolean),
  loading: Schema.optionalKey(Schema.Boolean),
  empty: Schema.optionalKey(Schema.Boolean),
  emptyState: Schema.optionalKey(
    Schema.Struct({ title: Schema.String, description: Schema.optionalKey(Schema.String) }),
  ),
  pageSize: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
  pageSizes: Schema.optionalKey(Schema.Array(Schema.Int.check(Schema.isGreaterThan(0)))),
  pageIndex: Schema.optionalKey(Schema.Natural),
  rowActions: Schema.optionalKey(
    Schema.Array(Schema.Struct({ value: Schema.String, label: Schema.String })),
  ),
  size: Schema.optionalKey(Schema.Literals(['default', 'compact'])),
  shape: Schema.optionalKey(Schema.Literals(['rounded', 'pill', 'sharp'])),
  reducedMotion: Schema.optionalKey(Schema.Literals(['user', 'always', 'never'])),
  className: Schema.optionalKey(Schema.String),
})
export interface DataTableProps extends Schema.Schema.Type<typeof DataTableProps> {}
export type DataTableRow = typeof DataTableRow.Type
export type DataTableColumn = typeof DataTableColumn.Type
export const DataTableEvents = UiSchema.TaggedEnum({
  FiltersRequested: { filters: Filters },
  SortingRequested: { sorting: Sorting },
  SelectionRequested: { selectedIds: Schema.Array(Schema.String) },
  SearchRequested: { search: Schema.String },
  PageRequested: { pageIndex: Schema.Natural },
  PageSizeRequested: {
    pageSize: Schema.Int.check(Schema.isGreaterThan(0)),
    pageIndex: Schema.Natural,
  },
  RowActionRequested: { rowId: Schema.String, action: Schema.String },
  CellEditRequested: { ...Cell.fields, value: DataTableValue },
  ColumnsRequested: { columns: TableColumns },
  RowsRequested: { rows: TableRows },
  ExpandedRequested: { expandedIds: Schema.Array(Schema.String) },
  UndoRequested: {},
  RedoRequested: {},
  BatchActionRequested: {},
})
export const Message = UiSchema.TaggedEnum({
  FiltersChanged: { filters: Filters },
  FilterAdded: { id: Schema.String },
  ColumnOpen: { id: Schema.NullOr(Schema.String) },
  Sorted: {
    id: Schema.String,
    direction: Schema.NullOr(Schema.Literals(['asc', 'desc'])),
    append: Schema.optionalKey(Schema.Boolean),
  },
  Selected: { id: Schema.String, checked: Schema.Boolean },
  SelectedPage: { checked: Schema.Boolean },
  SelectAll: { checked: Schema.Boolean },
  SelectRange: {
    from: Schema.String,
    to: Schema.String,
    previous: Schema.optionalKey(Schema.String),
    checked: Schema.optionalKey(Schema.Boolean),
  },
  Searched: { search: Schema.String },
  SearchToggled: { open: Schema.Boolean },
  Paged: { pageIndex: Schema.Natural },
  PageSizeOpen: { open: Schema.Boolean },
  PageSizePicked: { pageSize: Schema.Int.check(Schema.isGreaterThan(0)) },
  ContextOpened: { triggerId: Schema.NullOr(Schema.String) },
  ContextClosed: {},
  ActionPicked: { action: Schema.String },
  Hovered: { id: Schema.NullOr(Schema.String) },
  RowFocused: { id: Schema.String },
  EditOpened: Cell.fields,
  EditClosed: { ...Cell.fields, restore: Schema.Boolean },
  EditCommitted: {
    ...Cell.fields,
    value: DataTableValue,
    close: Schema.Boolean,
    restore: Schema.Boolean,
  },
  Expanded: { id: Schema.String, expanded: Schema.Boolean },
  Resize: { id: Schema.String, width: Schema.Finite },
  ResizeStep: { id: Schema.String, delta: Schema.Finite },
  ColumnMove: Move.fields,
  ColumnStep: { id: Schema.String, step: Schema.Literals([-1, 1]) },
  RowMove: Move.fields,
  RowStep: { id: Schema.String, step: Schema.Literals([-1, 1]) },
  ConfirmMove: { accept: Schema.Boolean },
  ColumnsMenu: { open: Schema.Boolean },
  ToggleColumn: { id: Schema.String },
  Freeze: { id: Schema.String, pin: Schema.NullOr(Schema.Literals(['left', 'right'])) },
  History: { redo: Schema.Boolean },
  BatchRequested: {},
})
export type Message = typeof Message.Type
export const Model = Schema.Struct({
  filterRevision: Schema.Natural,
  columnOpen: Schema.NullOr(Schema.String),
  contextRow: Schema.NullOr(Schema.String),
  activeRow: Schema.NullOr(Schema.String),
  focusedRow: Schema.NullOr(Schema.String),
  edit: Schema.NullOr(Cell),
  focus: Schema.NullOr(Cell),
  pendingMove: Schema.NullOr(Move),
  columnsOpen: Schema.Boolean,
  searchOpen: Schema.Boolean,
  pageSizeOpen: Schema.Boolean,
})
export type Model = typeof Model.Type
export function text(value: typeof DataTableValue.Type | undefined) {
  return value == null ? '' : Array.isArray(value) ? value.join(' ') : String(value)
}
export const initialFilter: (column: DataTableColumn) => DataTableFilterValue = (column) => {
  const kind =
    column.filter ??
    (column.editor?.type === 'select' || column.editor?.type === 'tags'
      ? 'options'
      : column.editor?.type)
  switch (kind) {
    case 'number':
      return { kind: 'number' }
    case 'date':
      return { kind: 'date', op: 'between', from: '', to: '' }
    case 'options':
      return { kind: 'options', values: [], op: 'is' }
    default:
      return { kind: 'text', op: 'contains', query: '' }
  }
}
function matches(value: typeof DataTableValue.Type | undefined, filter: DataTableFilterValue) {
  const content = text(value).toLowerCase()
  switch (filter.kind) {
    case 'text': {
      const query = filter.query.toLowerCase()
      switch (filter.op) {
        case 'is':
          return content === query
        case 'is not':
          return content !== query
        case 'contains':
          return content.includes(query)
        case 'does not contain':
          return !content.includes(query)
        case 'starts with':
          return content.startsWith(query)
        case 'ends with':
          return content.endsWith(query)
        case 'is empty':
          return content.length === 0
        case 'is not empty':
          return content.length > 0
      }
    }
    case 'number': {
      if (value === null || value === undefined || value === '')
        return filter.min === undefined && filter.max === undefined
      const number = Number(value)
      return (
        Number.isFinite(number) &&
        (filter.min === undefined || number >= filter.min) &&
        (filter.max === undefined || number <= filter.max)
      )
    }
    case 'date': {
      const day = text(value).slice(0, 10)
      if (!day) return !filter.from && !filter.to
      if (filter.op === 'before') return !filter.to || day < filter.to
      if (filter.op === 'after') return !filter.from || day > filter.from
      return (!filter.from || day >= filter.from) && (!filter.to || day <= filter.to)
    }
    case 'options': {
      const values = Array.isArray(value) ? value : [text(value)]
      const found = filter.values.some((item) => values.includes(item))
      return filter.values.length === 0 || (filter.op === 'is' ? found : !found)
    }
  }
}
export function matchingRows(props: DataTableProps) {
  if (props.empty) return []
  const query = (props.search ?? '').trim().toLowerCase()
  return props.rows
    .filter(
      (row) =>
        (!query ||
          props.columns.some(
            (column) =>
              (!props.searchColumn || props.searchColumn === column.id) &&
              text(row.values[column.id]).toLowerCase().includes(query),
          )) &&
        (props.filters ?? []).every((filter) => matches(row.values[filter.id], filter.value)),
    )
    .toSorted((a, b) => {
      for (const sort of props.sorting ?? []) {
        const av = a.values[sort.id],
          bv = b.values[sort.id]
        const order =
          typeof av === 'number' && typeof bv === 'number'
            ? av - bv
            : text(av).localeCompare(text(bv), undefined, { numeric: true })
        if (order) return sort.desc ? -order : order
      }
      return 0
    })
}
export function pageRows(props: DataTableProps) {
  const rows = matchingRows(props)
  if (!props.pageSize) return rows
  const index = Math.min(
    props.pageIndex ?? 0,
    Math.max(0, Math.ceil(rows.length / props.pageSize) - 1),
  )
  return rows.slice(index * props.pageSize, (index + 1) * props.pageSize)
}
