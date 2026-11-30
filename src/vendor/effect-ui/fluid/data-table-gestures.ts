import { Mount } from '@effect/ui'
import { Effect, Queue, Stream } from 'effect'
import { Message, type Move } from './data-table-state.js'
import { dragPreview } from './data-table-drag-preview.js'
import { columnAt, dataTableKeydown, DataTableKeyboard, sortColumn } from './data-table-keyboard.js'

type Resize = {
  readonly kind: 'resize'
  readonly pointer: number
  readonly element: HTMLElement
  readonly id: string
  readonly start: number
  readonly width: number
}
type Reorder = {
  readonly kind: 'column' | 'row'
  readonly pointer: number
  readonly element: HTMLElement
  readonly id: string
  readonly start: number
  readonly origin: { readonly x: number; readonly y: number }
}
type Gesture = Resize | Reorder

export const ObserveDataTableGestures = Mount.makeStream(
  'FluidDataTable/ObserveGestures',
  { args: DataTableKeyboard },
  (root: HTMLElement, options) =>
    Stream.callback<Message>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const document = root.ownerDocument
          const window = document.defaultView
          if (!window) return () => undefined
          let gesture: Gesture | undefined
          let preview: ReturnType<typeof dragPreview>
          let frame: number | undefined
          let latest: number | undefined
          let suppressClick = false
          const publish = (message: Message) => Queue.offerUnsafe(queue, message)
          const targetFor = (event: PointerEvent, current: Reorder): Move | undefined => {
            const target = document
              .elementFromPoint(event.clientX, event.clientY)
              ?.closest<HTMLElement>(
                current.kind === 'row' ? '[data-grid-row]' : 'th[data-grid-column]',
              )
            if (!target || target.closest('[data-slot=data-table]') !== root) return
            const id = current.kind === 'row' ? target.dataset.gridRow : target.dataset.gridColumn
            if (!id || id === current.id) return
            const bounds = target.getBoundingClientRect()
            const before =
              current.kind === 'row'
                ? event.clientY < bounds.top + bounds.height / 2
                : event.clientX < bounds.left + bounds.width / 2
            return { id: current.id, target: id, placement: before ? 'before' : 'after' }
          }
          const resize = (position: number, current: Resize) =>
            publish(
              Message.Resize({ id: current.id, width: current.width + position - current.start }),
            )
          const start = (event: PointerEvent) => {
            if (gesture || event.button !== 0 || !(event.target instanceof window.Element)) return
            const element = event.target.closest<HTMLElement>(
              '[data-grid-resize],[data-grid-row-drag],[data-grid-column-drag]',
            )
            if (!element || element.closest('[data-slot=data-table]') !== root) return
            const { gridResize, gridRowDrag, gridColumnDrag } = element.dataset
            if (gridResize) {
              const width = element.closest('th')?.getBoundingClientRect().width
              if (width === undefined) return
              gesture = {
                kind: 'resize',
                pointer: event.pointerId,
                element,
                id: gridResize,
                start: event.clientX,
                width,
              }
              event.preventDefault()
              element.focus({ preventScroll: true })
            } else {
              const id = gridRowDrag ?? gridColumnDrag
              if (!id) return
              gesture = {
                kind: gridRowDrag ? 'row' : 'column',
                pointer: event.pointerId,
                element,
                id,
                start: gridRowDrag ? event.clientY : event.clientX,
                origin: { x: event.clientX, y: event.clientY },
              }
            }
            // Header buttons need their normal click/keyboard behavior below the drag threshold.
            if (gesture.kind === 'resize' || gesture.kind === 'row') {
              if (gesture.kind === 'row') {
                event.preventDefault()
                element.focus({ preventScroll: true })
              }
              element.setPointerCapture(event.pointerId)
            }
          }
          const move = (event: PointerEvent) => {
            const current = gesture
            if (!current || event.pointerId !== current.pointer) return
            if (current.kind === 'resize') {
              latest = event.clientX
              if (frame === undefined)
                frame = window.requestAnimationFrame(() => {
                  frame = undefined
                  if (latest !== undefined && gesture === current) resize(latest, current)
                })
            } else {
              const position = current.kind === 'row' ? event.clientY : event.clientX
              if (
                Math.abs(position - current.start) < 5 &&
                !root.hasAttribute('data-grid-dragging')
              )
                return
              if (!current.element.hasPointerCapture(event.pointerId))
                current.element.setPointerCapture(event.pointerId)
              if (!preview)
                preview = dragPreview(root, current.element, current.kind, current.origin)
              preview?.move(event.clientX, event.clientY)
              root.setAttribute('data-grid-dragging', current.kind)
              const target = targetFor(event, current)
              root.querySelector('[data-grid-drop]')?.removeAttribute('data-grid-drop')
              if (target) {
                const nodes = root.querySelectorAll<HTMLElement>(
                  current.kind === 'row' ? '[data-grid-row]' : 'th[data-grid-column]',
                )
                const mark = [...nodes].find(
                  (node) =>
                    (current.kind === 'row' ? node.dataset.gridRow : node.dataset.gridColumn) ===
                    target.target,
                )
                mark?.setAttribute('data-grid-drop', target.placement)
              }
            }
          }
          const clear = () => {
            if (frame !== undefined) window.cancelAnimationFrame(frame)
            frame = undefined
            latest = undefined
            const current = gesture
            gesture = undefined
            if (current?.element.hasPointerCapture(current.pointer))
              current.element.releasePointerCapture(current.pointer)
            preview?.release()
            preview = undefined
            root.removeAttribute('data-grid-dragging')
            root.querySelector('[data-grid-drop]')?.removeAttribute('data-grid-drop')
          }
          const end = (event: PointerEvent) => {
            const current = gesture
            if (!current || event.pointerId !== current.pointer) return
            if (event.type === 'pointerup') {
              if (current.kind === 'resize' && event.clientX !== current.start)
                resize(event.clientX, current)
              else if (current.kind !== 'resize' && root.hasAttribute('data-grid-dragging')) {
                suppressClick = true
                const target = targetFor(event, current)
                if (target)
                  publish(
                    current.kind === 'row' ? Message.RowMove(target) : Message.ColumnMove(target),
                  )
              }
            }
            clear()
          }
          const keyboard = dataTableKeydown(root, window, options, publish)
          const click = (event: MouseEvent) => {
            if (suppressClick) {
              suppressClick = false
              event.preventDefault()
              event.stopImmediatePropagation()
              return
            }
            keyboard.clicked(event)
            if (event.defaultPrevented) return
            const target = event.target
            if (!event.shiftKey || !(target instanceof window.Element) || !target.closest('button'))
              return
            const column = columnAt(target)
            const id = column?.dataset.gridColumn
            if (!id || !column?.hasAttribute('data-grid-sortable')) return
            event.preventDefault()
            event.stopImmediatePropagation()
            publish(sortColumn(column, id))
          }
          const keydown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && gesture) {
              suppressClick = true
              event.preventDefault()
              event.stopPropagation()
              clear()
            } else keyboard.keydown(event)
          }
          const pointerDown = (event: PointerEvent) => {
            suppressClick = false
            start(event)
          }
          root.addEventListener('pointerdown', pointerDown)
          root.addEventListener('click', click, true)
          root.addEventListener('keydown', keydown, true)
          window.addEventListener('keydown', keydown)
          window.addEventListener('pointermove', move)
          window.addEventListener('pointerup', end)
          window.addEventListener('pointercancel', end)
          return () => {
            root.removeEventListener('pointerdown', pointerDown)
            root.removeEventListener('click', click, true)
            root.removeEventListener('keydown', keydown, true)
            window.removeEventListener('keydown', keydown)
            window.removeEventListener('pointermove', move)
            window.removeEventListener('pointerup', end)
            window.removeEventListener('pointercancel', end)
            clear()
          }
        }),
        (release) => Effect.sync(release),
      ),
    ),
)
