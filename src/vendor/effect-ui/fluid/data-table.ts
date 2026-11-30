/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
import type { View } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { DataTableEvents, type DataTableProps as Props } from './data-table-state.js'
import { DataTableComponent } from './data-table-component.js'
export { DataTableComponent } from './data-table-component.js'
export {
  DataTableProps,
  DataTableEvents,
  DataTableRow,
  DataTableColumn,
  DataTableValue,
  DataTableFilterValue,
  Filters,
  Sorting,
  DataTableEditor,
  TableColumns,
  TableRows,
} from './data-table-state.js'

type Event = typeof DataTableEvents.Type
type Handlers<Msg> = {
  readonly [Tag in Event['_tag']]?: (
    event: Extract<Event, { readonly _tag: Tag }>,
  ) => NoInfer<Msg> | undefined
}
type Options<Msg, R> = Omit<View.Child.Options<Props, Event, NoInfer<Msg>>, 'onEmit'> & {
  readonly onEmit?: Handlers<Msg> | ((event: Event) => NoInfer<Msg> | undefined)
  readonly slots?: {
    readonly toolbarEnd?: View.Input<Msg, R>
    readonly beforeTable?: View.Input<Msg, R>
  }
}
const ignore = () => undefined
function renderDataTable<Msg, R = never>(h: Html.H<Msg>, options: Options<Msg, R>) {
  const handlers = options.onEmit
  return DataTableComponent(h, {
    ...options,
    props: { ...options.props, ...(options.slots ? { layoutSlots: true } : {}) },
    onEmit:
      typeof handlers === 'function'
        ? handlers
        : {
            FiltersRequested: handlers?.FiltersRequested ?? ignore,
            SortingRequested: handlers?.SortingRequested ?? ignore,
            SelectionRequested: handlers?.SelectionRequested ?? ignore,
            SearchRequested: handlers?.SearchRequested ?? ignore,
            PageRequested: handlers?.PageRequested ?? ignore,
            PageSizeRequested: handlers?.PageSizeRequested ?? ignore,
            RowActionRequested: handlers?.RowActionRequested ?? ignore,
            CellEditRequested: handlers?.CellEditRequested ?? ignore,
            ColumnsRequested: handlers?.ColumnsRequested ?? ignore,
            RowsRequested: handlers?.RowsRequested ?? ignore,
            ExpandedRequested: handlers?.ExpandedRequested ?? ignore,
            UndoRequested: handlers?.UndoRequested ?? ignore,
            RedoRequested: handlers?.RedoRequested ?? ignore,
            BatchActionRequested: handlers?.BatchActionRequested ?? ignore,
          },
  })
}

/** Existing tables can keep listening to just the capabilities they own. */
export const DataTable = Object.assign(renderDataTable, DataTableComponent)
