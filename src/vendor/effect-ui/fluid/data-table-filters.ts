/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
import type { FilterField } from './filter-schema.js'
import { initialFilter, text, type DataTableProps } from './data-table-state.js'

export function dataTableFilterFields(props: DataTableProps): ReadonlyArray<FilterField> {
  return props.columns.map((column) => {
    const current = props.filters?.find((filter) => filter.id === column.id)
    const options =
      column.options ??
      (current?.value.kind === 'options'
        ? [
            ...new Set(
              props.rows.flatMap((row) => {
                const content = row.values[column.id]
                return Array.isArray(content) ? content : content == null ? [] : [text(content)]
              }),
            ),
          ].map((value) => ({ value, label: value }))
        : undefined)
    return {
      id: column.id,
      label: column.header,
      defaultValue: initialFilter(column),
      ...(column.filter === false ? { addable: false } : {}),
      ...(options === undefined ? {} : { options }),
    }
  })
}
