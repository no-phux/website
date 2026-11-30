/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
import { UiSchema } from '@effect/ui'
import { Schema } from 'effect'
import { FilterToolbarProps, Filters, FilterValue } from './filter-schema.js'

const Menu = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('add') }),
  Schema.Struct({ kind: Schema.Literal('operator'), id: Schema.String }),
  Schema.Struct({ kind: Schema.Literal('values'), id: Schema.String }),
])
export type Menu = typeof Menu.Type
export const sameMenu = Schema.toEquivalence(Schema.NullOr(Menu))

export const Message = UiSchema.TaggedEnum({
  Opened: { menu: Menu },
  Closed: { menu: Menu },
  Searched: { id: Schema.String, query: Schema.String },
  Added: { id: Schema.String },
  Changed: { id: Schema.String, value: Schema.NullOr(FilterValue) },
  Revealed: {},
  Toggled: {},
})
export type Message = typeof Message.Type

export const Model = Schema.Struct({
  menu: Schema.NullOr(Menu),
  query: Schema.String,
  hidden: Schema.Boolean,
})
export type Model = typeof Model.Type

export const FilterToolbarEvents = UiSchema.TaggedEnum({ FiltersRequested: { filters: Filters } })
export type FilterToolbarEvents = typeof FilterToolbarEvents.Type

export const ToolbarProps = Schema.Struct({
  ...FilterToolbarProps.fields,
  size: Schema.optionalKey(Schema.Literals(['default', 'compact'])),
  layout: Schema.optionalKey(Schema.Literals(['table-text', 'table-icons'])),
  toolbarClassName: Schema.optionalKey(Schema.String),
  showControls: Schema.optionalKey(Schema.Boolean),
  initiallyHidden: Schema.optionalKey(Schema.Boolean),
  revealRevision: Schema.optionalKey(Schema.Natural),
})
export type ToolbarProps = typeof ToolbarProps.Type

export function appendFilter(
  filters: Filters,
  field: { readonly id: string; readonly defaultValue: FilterValue; readonly addable?: boolean },
) {
  return field.addable === false || filters.some((filter) => filter.id === field.id)
    ? undefined
    : [...filters, { id: field.id, value: field.defaultValue }]
}
