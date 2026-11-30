/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
import type { Html } from '@effect/ui/html'
import { cn } from './lib/utils.js'
import {
  DataTableCellEditor,
  FocusDataTableCell,
  dataTableCellValue,
  linkAddress,
} from './data-table-editor.js'
import {
  Message,
  text,
  type DataTableProps,
  type DataTableRow,
  type DataTableColumn,
  type Model,
} from './data-table-state.js'

type H = Html.H<Message>
type CellSurface = Html.Element<Message, never, Html.Events, HTMLDivElement, 'div'>
const chevron = (h: H, open: boolean) =>
  h.svg
    .attrs({
      viewBox: '0 0 16 16',
      width: '12',
      height: '12',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    })
    .class(open ? 'rotate-90' : '')
    .children(h.path.attr('d', 'm6 3 5 5-5 5'))
export function displayCell(
  h: H,
  props: DataTableProps,
  model: Model,
  row: DataTableRow,
  column: DataTableColumn,
  contextTrigger: (element: CellSurface) => CellSurface,
  depth: number,
  expandable: boolean,
  first: boolean,
  treeLayout: boolean,
) {
  const value = row.values[column.id] ?? null
  const editor = column.editor
  const editing =
    editor &&
    props.editable !== false &&
    !props.disabled &&
    model.edit?.rowId === row.id &&
    model.edit.columnId === column.id
  const cell = { rowId: row.id, columnId: column.id }
  const label = `${column.header} for row ${row.id}`
  const classes =
    column.lines === 'wrap'
      ? 'whitespace-normal break-words'
      : column.lines === 2
        ? 'line-clamp-2 break-words'
        : 'truncate'
  const open = props.expandedIds?.includes(row.id) ?? false
  const arrow =
    first &&
    expandable &&
    h.button
      .attrs({
        type: 'button',
        'aria-label': `${open ? 'Collapse' : 'Expand'} ${text(value)}`,
        'aria-expanded': String(open),
      })
      .disabled(props.disabled === true)
      .class(
        'mr-1 inline-grid size-6 shrink-0 place-items-center rounded outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
      )
      .on('click', Message.Expanded({ id: row.id, expanded: !open }))
      .children(chevron(h, open))
  const indent =
    first &&
    depth > 0 &&
    h.span
      .attr('aria-hidden', 'true')
      .class('h-full min-h-5 shrink-0 border-l border-border')
      .style({ width: `${depth * 18}px` })
  const rest = () => {
    const content = dataTableCellValue(h, column, value, {
      shape: props.shape ?? 'rounded',
      size: props.size ?? 'default',
    })
    if (!editor || props.editable === false || props.disabled)
      return h.span.class(cn('min-w-0', classes)).children(content)
    const restore = model.focus?.rowId === row.id && model.focus.columnId === column.id
    const button = h.button
      .attrs({
        type: 'button',
        'aria-label': `Edit ${label}`,
        'data-grid-edit-trigger': '',
      })
      .class(
        cn(
          'w-full min-w-0 rounded text-left text-inherit outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
          classes,
        ),
      )
      .on('click', Message.EditOpened(cell))
      .on('keydown', ({ key }) => (key === 'F2' ? Message.EditOpened(cell) : undefined), {
        preventDefault: true,
      })
    const trigger = restore ? button.onMount(FocusDataTableCell({})) : button
    const address = editor.type === 'text' && editor.link ? linkAddress(text(value)) : undefined
    if (address)
      return h.div.class('flex w-full min-w-0 items-center gap-1').children(
        h.a
          .attrs({ href: address, target: '_blank', rel: 'noreferrer' })
          .class('min-w-0 truncate underline underline-offset-2')
          .on('keydown', ({ key }) => (key === 'F2' ? Message.EditOpened(cell) : undefined), {
            preventDefault: true,
          })
          .children(text(value)),
        trigger.class('ml-auto size-5 shrink-0 text-center').children(
          h.svg
            .attrs({
              viewBox: '0 0 16 16',
              width: '12',
              height: '12',
              fill: 'none',
              stroke: 'currentColor',
              'aria-hidden': 'true',
            })
            .children(h.path.attr('d', 'M11 2l3 3-8 8-4 1 1-4 8-8z')),
        ),
      )
    return trigger.children(content)
  }
  const keepHeight =
    editor || (first && treeLayout) || depth > 0 || expandable || column.lines !== undefined
  const base = h.div
    .id(`${props.id}-context-${row.id}-${column.id}`)
    .attr('tabindex', first && !editor && props.rowActions?.length ? '0' : undefined)
    .class(
      cn(
        'z-10 flex min-w-0 items-center outline-none focus-visible:ring-1 focus-visible:ring-[color:var(--focus-ring,#6B97FF)]',
        !keepHeight && props.rowActions?.length ? 'absolute inset-0 px-3' : 'relative min-h-[1lh]',
        column.lines === 'wrap' && 'items-start',
      ),
    )
  const cellBody = props.rowActions?.length && !editing ? contextTrigger(base) : base
  return cellBody.children(
    indent,
    arrow,
    first &&
      treeLayout &&
      !expandable &&
      h.span.attr('aria-hidden', 'true').class('mr-1 size-6 shrink-0'),
    editing
      ? DataTableCellEditor(h, {
          key: 'edit-' + row.id + '-' + column.id,
          props: {
            id: `${props.id}-editor-${row.id}-${column.id}`,
            label,
            editor,
            value,
            size: props.size ?? 'default',
            shape: props.shape ?? 'rounded',
            reducedMotion: props.reducedMotion ?? 'user',
          },
          onEmit: {
            Committed: (event) => Message.EditCommitted({ ...cell, ...event }),
            Closed: ({ restore }) => Message.EditClosed({ ...cell, restore }),
          },
        })
      : rest(),
  )
}
