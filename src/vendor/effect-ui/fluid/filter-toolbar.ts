/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
import type { View } from '@effect/ui'
import type { Html } from '@effect/ui/html'
import type { FilterToolbarProps } from './filter-schema.js'
import type { FilterToolbarEvents } from './filter-toolbar-state.js'
import { FilterToolbarComponent } from './filter-toolbar-component.js'

export {
  FilterField,
  FilterToolbarProps,
  Filters,
  FilterValue,
  TextFilterOperator,
} from './filter-schema.js'
export { FilterToolbarEvents } from './filter-toolbar-state.js'

/** Inline, controlled filter chips and a native Add filter selector. */
export function FilterToolbar<Msg>(
  h: Html.H<Msg>,
  options: View.Child.Options<FilterToolbarProps, FilterToolbarEvents, NoInfer<Msg>>,
) {
  return FilterToolbarComponent(h, options)
}
