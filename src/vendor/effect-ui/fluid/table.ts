/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import type { View } from '@effect/ui'
import { fontWeights } from './lib/font-weight.js'
import { sizeMap } from './lib/size.js'
import { cn } from './lib/utils.js'
import type { Presentation } from './card-presentation.js'

export interface TablePartProps<Msg, R = never> extends Presentation {
  readonly children?: View.Children<Msg, R>
  readonly className?: string
}
export interface TableRowProps<Msg, R = never> extends TablePartProps<Msg, R> {
  readonly index?: number
  readonly active?: boolean
  readonly selected?: boolean
  readonly nextSelected?: boolean
  readonly keepRule?: boolean
}
export function Table<Msg, R = never>(h: Html.H<Msg>, props: TablePartProps<Msg, R>) {
  return h.table
    .class(
      cn(
        'w-full border-separate border-spacing-0',
        props.size === 'compact' ? '[--table-cell-py:5px]' : '[--table-cell-py:--spacing(2)]',
        sizeMap[props.size ?? 'default'].text,
        props.className,
      ),
    )
    .attr('data-slot', 'table')
    .children(props.children)
}
export function TableHeader<Msg, R = never>(h: Html.H<Msg>, props: TablePartProps<Msg, R>) {
  return h.thead.class(cn(props.className)).children(props.children)
}
export function TableBody<Msg, R = never>(h: Html.H<Msg>, props: TablePartProps<Msg, R>) {
  return h.tbody.class(cn(props.className)).children(props.children)
}
export function TableRow<Msg, R = never>(h: Html.H<Msg>, props: TableRowProps<Msg, R>) {
  const body = props.index !== undefined
  const hide = (props.selected || props.nextSelected) && !(props.keepRule && !body)
  return h.tr
    .class(
      cn(
        'group/row relative z-10 *:border-b *:transition-[border-color] *:duration-80 motion-reduce:*:transition-none',
        hide
          ? '*:border-transparent'
          : '*:border-accent/40 data-[under-highlight]:*:border-transparent data-[under-highlight]:*:duration-0',
        body && props.active && 'is-active',
        props.className,
      ),
    )
    .style({ fontVariationSettings: body ? fontWeights.normal : fontWeights.semibold })
    .attr('aria-selected', props.selected === undefined ? undefined : String(props.selected))
    .children(props.children)
}
export function TableHead<Msg, R = never>(
  h: Html.H<Msg>,
  props: TablePartProps<Msg, R> & { readonly scope?: 'col' | 'row' | 'colgroup' | 'rowgroup' },
) {
  return h.th
    .attr('scope', props.scope ?? 'col')
    .class(
      cn(
        'text-left text-foreground py-(--table-cell-py)',
        props.size === 'compact' ? 'px-2.5' : 'px-3',
        props.className,
      ),
    )
    .children(props.children)
}
export function TableCell<Msg, R = never>(h: Html.H<Msg>, props: TablePartProps<Msg, R>) {
  return h.td
    .class(
      cn(
        'text-muted-foreground transition-colors duration-80 motion-reduce:transition-none group-[.is-active]/row:text-foreground py-(--table-cell-py)',
        props.size === 'compact' ? 'px-2.5' : 'px-3',
        props.className,
      ),
    )
    .children(props.children)
}
export interface TableEmptyProps<Msg, R = never> extends TablePartProps<Msg, R> {
  readonly columns: number
  readonly rows?: number
  readonly title?: string | View.Content<Msg, R>
  readonly description?: string | View.Content<Msg, R>
  readonly action?: View.Content<Msg, R>
}
/** Native table atoms only. Hover highlighting and sorting belong to the consumer. */
export function TableEmpty<Msg, R = never>(h: Html.H<Msg>, props: TableEmptyProps<Msg, R>) {
  return h.tr
    .attr('data-slot', 'table-empty')
    .class(cn(props.className))
    .children(
      h.td
        .attr('colspan', String(props.columns))
        .class('p-0')
        .children(
          h.div
            .class(
              'sticky left-0 flex w-(--table-view-w,100%) min-h-[calc(var(--table-empty-rows)*(1lh+2*var(--table-cell-py)+1px))] flex-col items-center justify-center gap-1 px-3 py-4 text-center',
            )
            .style({ '--table-empty-rows': String(props.rows ?? 3) })
            .children(
              props.title &&
                h.span
                  .class('text-foreground')
                  .style({ fontVariationSettings: fontWeights.semibold })
                  .children(props.title),
              props.description &&
                h.span.class('text-muted-foreground').children(props.description),
              props.children,
              props.action && h.div.class('mt-2').children(props.action),
            ),
        ),
    )
}
