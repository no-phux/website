/* @license Derived from Fluid Functionalism cc276ca0. MIT, copyright 2026 Micka Touillaud. See NOTICE. */
import { UiSchema } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Schema } from 'effect'
import { ObserveBreadcrumb } from './breadcrumb-observer.js'
import {
  BreadcrumbButton,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbMeasurement,
} from './breadcrumb-parts.js'
export * from './breadcrumb-parts.js'

export const BreadcrumbCollapse = Schema.Literals(['never', 'overflow', 'always'])
export const BreadcrumbProps = Schema.Struct({
  id: Schema.String,
  items: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      label: Schema.String,
      href: Schema.optionalKey(Schema.String),
      disabled: Schema.optionalKey(Schema.Boolean),
    }),
  ),
  expanded: Schema.Boolean,
  collapse: Schema.optionalKey(BreadcrumbCollapse),
  size: Schema.optionalKey(Schema.Literals(['default', 'compact'])),
  shape: Schema.optionalKey(Schema.Literals(['pill', 'rounded', 'sharp'])),
  ariaLabel: Schema.optionalKey(Schema.String),
  className: Schema.optionalKey(Schema.String),
})
export interface BreadcrumbProps extends Schema.Schema.Type<typeof BreadcrumbProps> {}
export const BreadcrumbEvents = UiSchema.TaggedEnum({
  ExpandedChanged: { expanded: Schema.Boolean },
  LayoutChanged: { hiddenCount: Schema.Number },
  NavigateRequested: { id: Schema.String },
})
const Message = UiSchema.TaggedEnum({
  Measured: { hiddenCount: Schema.Number, truncated: Schema.Array(Schema.String) },
  Toggled: {},
  Activated: { id: Schema.String },
})
const Model = Schema.Struct({ hiddenCount: Schema.Number, truncated: Schema.Array(Schema.String) })

/** Explicitly controlled expansion; measurement is private to each committed instance. */
export const Breadcrumb = Html.component({
  name: 'FluidBreadcrumb',
  props: BreadcrumbProps,
  model: Model,
  message: Message,
  events: BreadcrumbEvents,
  restore: false,
}).make({
  init: () => ({ hiddenCount: 0, truncated: [] }),
  update: {
    Measured: ($, { hiddenCount, truncated }) => {
      const next = $.evolve({ hiddenCount, truncated })
      return hiddenCount === $.model.hiddenCount
        ? next
        : next.emit(BreadcrumbEvents.LayoutChanged({ hiddenCount }))
    },
    Toggled: ($) => $.emit(BreadcrumbEvents.ExpandedChanged({ expanded: !$.props.expanded })),
    Activated: ($, { id }) => $.emit(BreadcrumbEvents.NavigateRequested({ id })),
  },
  view: (h, model) => {
    const props = h.props
    const collapse = props.collapse ?? 'overflow'
    const hiddenCount =
      props.expanded || collapse === 'never'
        ? 0
        : collapse === 'always'
          ? Math.max(0, props.items.length - 3)
          : Math.min(model.hiddenCount, Math.max(0, props.items.length - 3))
    const common = { size: props.size, shape: props.shape }
    const renderCrumb = (item: BreadcrumbProps['items'][number], index: number) => {
      const values = {
        ...common,
        ...item,
        truncated: model.truncated.includes(item.id),
        onPress: Message.Activated({ id: item.id }),
      }
      return index === props.items.length - 1
        ? BreadcrumbPage(h, values)
        : item.href === undefined
          ? BreadcrumbButton(h, values)
          : BreadcrumbLink(h, values)
    }
    return h.nav
      .id(props.id)
      .attrs({
        'aria-label': props.ariaLabel ?? 'Breadcrumb',
        'data-slot': 'breadcrumb',
        'data-expanded': String(props.expanded),
        'data-hidden-count': String(hiddenCount),
        'data-collapse': collapse,
      })
      .class(
        `relative min-w-0 w-full ${props.expanded ? 'overflow-x-auto' : ''} ${props.className ?? ''}`,
      )
      .onMount(ObserveBreadcrumb({ count: props.items.length, expanded: props.expanded, collapse }))
      .children(
        // Contain only the invisible mirror: its full widths remain measurable without widening the document.
        h.div
          .attrs({ 'aria-hidden': 'true', inert: '' })
          .class('absolute inset-0 overflow-hidden pointer-events-none invisible')
          .children(
            BreadcrumbList(h, {
              ...common,
              children: [
                ...props.items.map((item, index) =>
                  BreadcrumbItem(h, {
                    children: [
                      BreadcrumbMeasurement(h, {
                        ...common,
                        ...item,
                        current: index === props.items.length - 1,
                      }).attr('data-breadcrumb-measure-item', ''),
                    ],
                  }),
                ),
                BreadcrumbItem(h, {
                  children: [
                    BreadcrumbMeasurement(h, {
                      ...common,
                      id: '',
                      label: '',
                      children: [BreadcrumbEllipsis(h)],
                    }).attr('data-breadcrumb-measure-ellipsis', ''),
                  ],
                }),
              ],
            })
              .attrs({ 'data-breadcrumb-measure': '', 'aria-hidden': 'true', inert: '' })
              .class('w-max max-w-none'),
          ),
        BreadcrumbList(h, {
          ...common,
          children: props.items.flatMap((item, index) => {
            if (index > 0 && index <= hiddenCount) return []
            const rendered = BreadcrumbItem(h, { children: [renderCrumb(item, index)] })
            if (index !== 0 || hiddenCount === 0) return [rendered]
            return [
              rendered,
              BreadcrumbItem(h, {
                children: [
                  BreadcrumbButton(h, {
                    ...common,
                    id: `${props.id}-expand`,
                    label: `Show ${hiddenCount} hidden steps`,
                    onPress: Message.Toggled(),
                    children: [BreadcrumbEllipsis(h)],
                  }).attr('aria-expanded', String(props.expanded)),
                ],
              }),
            ]
          }),
        }),
      )
  },
})
