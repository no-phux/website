/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
import { Schema } from 'effect'

export const TextFilterOperator = Schema.Literals([
  'is',
  'is not',
  'contains',
  'does not contain',
  'starts with',
  'ends with',
  'is empty',
  'is not empty',
])
export const FilterValue = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('text'), query: Schema.String, op: TextFilterOperator }),
  Schema.Struct({
    kind: Schema.Literal('number'),
    min: Schema.optionalKey(Schema.Finite),
    max: Schema.optionalKey(Schema.Finite),
  }),
  Schema.Struct({
    kind: Schema.Literal('date'),
    op: Schema.Literals(['between', 'before', 'after']),
    from: Schema.String,
    to: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal('options'),
    values: Schema.Array(Schema.String),
    op: Schema.Literals(['is', 'is not']),
  }),
])
export type FilterValue = typeof FilterValue.Type

export const Filters = Schema.Array(Schema.Struct({ id: Schema.String, value: FilterValue }))
export type Filters = typeof Filters.Type

export const FilterField = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  defaultValue: FilterValue,
  addable: Schema.optionalKey(Schema.Boolean),
  options: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        value: Schema.String,
        label: Schema.String,
        disabled: Schema.optionalKey(Schema.Boolean),
      }),
    ),
  ),
  searchable: Schema.optionalKey(Schema.Boolean),
  fixedOperator: Schema.optionalKey(Schema.Boolean),
  selection: Schema.optionalKey(Schema.Literals(['single', 'multiple'])),
})
export type FilterField = typeof FilterField.Type

export const FilterToolbarProps = Schema.Struct({
  id: Schema.String,
  fields: Schema.Array(FilterField),
  filters: Filters,
  disabled: Schema.optionalKey(Schema.Boolean),
  shape: Schema.optionalKey(Schema.Literals(['rounded', 'pill', 'sharp'])),
  reducedMotion: Schema.optionalKey(Schema.Literals(['user', 'always', 'never'])),
  className: Schema.optionalKey(Schema.String),
})
export type FilterToolbarProps = typeof FilterToolbarProps.Type
