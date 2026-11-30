/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { Html } from '@effect/ui/html'
import { Button } from './button.js'
import { Input } from './input.js'
import { Message, type DataTableProps, type Model } from './data-table-state.js'

import { toolbarIcon as tableToolIcon } from './toolbar-icon.js'
export { toolbarIcon as tableToolIcon } from './toolbar-icon.js'

export const DataTableSearchButtonRef = Html.ref('Fluid.DataTable/SearchButton', 'button')
export const DataTableSearchInputRef = Html.ref('Fluid.DataTable/SearchInput', 'input')

export function dataTableSearch(h: Html.H<Message>, props: DataTableProps, model: Model) {
  const fixedIconSearch = props.toolbar === 'icons' && props.searchCollapsible === false
  const iconToolbar = !fixedIconSearch && props.toolbar === 'icons'
  const ariaLabel = 'Search ' + props.label
  const value = props.search ?? ''
  if (iconToolbar && !model.searchOpen && value === '') {
    return Button(h, {
      ariaLabel,
      variant: 'ghost',
      buttonSize: props.size === 'compact' ? 'icon-compact' : 'icon',
      shape: props.shape ?? 'rounded',
      disabled: props.disabled === true,
      children: [tableToolIcon(h, 'search')],
      onPress: Message.SearchToggled({ open: true }),
    })
      .attr('aria-expanded', 'false')
      .ref(DataTableSearchButtonRef)
  }
  const field = Input(h, {
    id: props.id + '-search',
    className: fixedIconSearch
      ? 'w-full border-0 bg-transparent pl-9 shadow-none'
      : props.showTitle
        ? 'w-40 min-w-0'
        : 'flex-1 basis-40 min-w-0',
    value,
    ariaLabel,
    type: 'search',
    placeholder: props.searchPlaceholder ?? 'Search…',
    disabled: props.disabled === true,
    onUpdate: ({ value }) => Message.Searched({ search: value }),
    size: props.size ?? 'default',
  })
  if (fixedIconSearch)
    return h.div
      .class('relative w-56 max-w-full min-w-0')
      .children(
        h.span
          .class(
            'pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-muted-foreground',
          )
          .children(tableToolIcon(h, 'search')),
        field,
      )
  if (!iconToolbar) return field
  return field
    .ref(DataTableSearchInputRef)
    .on(
      'keydown',
      ({ key }) =>
        key === 'Escape' && value === '' ? Message.SearchToggled({ open: false }) : undefined,
      { preventDefault: true },
    )
}
