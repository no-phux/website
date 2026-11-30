/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
import { Subscription } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Stream } from 'effect'
import {
  FilterToolbarEvents,
  Message,
  Model,
  ToolbarProps,
  sameMenu,
  appendFilter,
} from './filter-toolbar-state.js'
import { filterControls } from './filter-toolbar-view.js'
import { cn } from './lib/utils.js'

export const FilterToolbarComponent = Html.component({
  name: 'FluidFilterToolbar',
  props: ToolbarProps,
  model: Model,
  message: Message,
  events: FilterToolbarEvents,
  slots: ['beforeTrigger', 'afterTrigger', 'beforeChips'],
  restore: false,
}).make({
  init: ({ props }) => ({
    menu: null,
    query: '',
    hidden: props.initiallyHidden ?? false,
  }),
  update: {
    Opened: ($, { menu }) => ($.props.disabled ? $.model : $.evolve({ menu, query: '' })),
    Closed: ($, { menu }) =>
      sameMenu($.model.menu, menu) ? $.evolve({ menu: null, query: '' }) : $.model,
    Searched: ($, { id, query }) =>
      sameMenu($.model.menu, { kind: 'values', id }) ? $.evolve({ query }) : $.model,
    Added: ($, { id }) => {
      const field = $.props.fields.find((field) => field.id === id)
      if ($.props.disabled || !field) return $.model
      const filters = appendFilter($.props.filters, field)
      if (!filters) return $.model
      return $.evolve({ menu: null, query: '', hidden: false }).emit(
        FilterToolbarEvents.FiltersRequested({ filters }),
      )
    },
    Changed: ($, { id, value }) => {
      if ($.props.disabled || !$.props.filters.some((filter) => filter.id === id)) return $.model
      const field = $.props.fields.find((field) => field.id === id)
      const filters =
        value === null
          ? $.props.filters.filter((filter) => filter.id !== id)
          : $.props.filters.map((filter) => (filter.id === id ? { id, value } : filter))
      const close =
        $.model.menu !== null &&
        $.model.menu.kind !== 'add' &&
        $.model.menu.id === id &&
        (value === null || $.model.menu.kind === 'operator' || field?.selection === 'single')
      const request = FilterToolbarEvents.FiltersRequested({ filters })
      return close ? $.evolve({ menu: null, query: '' }).emit(request) : $.emit(request)
    },
    Toggled: ($) =>
      $.props.disabled ? $.model : $.evolve({ hidden: !$.model.hidden, menu: null, query: '' }),
    Revealed: ($) => $.evolve({ hidden: false, menu: null, query: '' }),
  },
  subscriptions: ({ props }) =>
    props.revealRevision
      ? [
          Subscription.make('table-header-filter', [props.revealRevision], () =>
            Stream.make(Message.Revealed()),
          ),
        ]
      : [],
  view: (h, model) => {
    const controls = filterControls(h, h.props, model)
    if (h.props.layout === undefined) {
      return h.div
        .attr('data-slot', 'filter-toolbar')
        .class(cn('flex flex-wrap items-center gap-1.5', h.props.className))
        .children(controls.chips(), controls.add())
    }
    const icons = h.props.layout === 'table-icons'
    const showControls = h.props.showControls !== false
    return h.div
      .class('contents')
      .children(
        h.div
          .class(h.props.toolbarClassName ?? '')
          .children(
            h.slots.beforeTrigger,
            showControls &&
              (icons
                ? controls.trigger()
                : h.div
                    .class('flex flex-col gap-2')
                    .children(controls.trigger(), controls.chips())),
            h.slots.afterTrigger,
          ),
        h.slots.beforeChips,
        icons && showControls && controls.chips(),
      )
  },
})
