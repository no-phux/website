/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import { Component, Mount } from '@effect/ui'
import { Effect, Schema, Stream } from 'effect'
import { animateSingleValue, motionValue, type MotionNodeOptions } from 'motion-dom-effect-ui-fluid'
const Args = Schema.Struct({
  current: Schema.NullOr(Schema.String),
  layout: Schema.String,
  reducedMotion: Schema.Literals(['user', 'always', 'never']),
})
/** One moving hover plane and one moving route plane per list; native link semantics stay intact. */
export const ObserveNavMotion = Mount.make(
  'FluidNavMenu/SharedIndicators',
  { args: Args },
  (list: HTMLElement, initial, changes) =>
    Effect.gen(function* () {
      const doc = list.ownerDocument,
        win = doc.defaultView
      if (!win) return Component.noop
      let current = initial
      const media = win.matchMedia('(prefers-reduced-motion: reduce)')
      const reduced = () =>
        current.reducedMotion === 'always' || (current.reducedMotion === 'user' && media.matches)
      const plane = (name: string) => {
        const node = list.querySelector<HTMLElement>(`[data-nav-${name}]`),
          x = motionValue(0),
          y = motionValue(0),
          width = motionValue(0),
          height = motionValue(0)
        let ax: ReturnType<typeof animateSingleValue>,
          aw: ReturnType<typeof animateSingleValue>,
          ay: ReturnType<typeof animateSingleValue>,
          ah: ReturnType<typeof animateSingleValue>,
          ready = false
        let previousRect: { top: number; left: number; width: number; height: number } | undefined
        let previousRow: HTMLElement | null = null
        const position = () => {
          if (node) node.style.transform = `translate3d(${x.get()}px,${y.get()}px,0)`
        }
        const ox = x.on('change', position),
          oy = y.on('change', position),
          ow = width.on('change', (v) => {
            if (node) node.style.width = `${v}px`
          }),
          oh = height.on('change', (v) => {
            if (node) node.style.height = `${v}px`
          })
        return {
          show(row: HTMLElement | null) {
            if (!node) return
            if (!row) {
              node.style.opacity = '0'
              return
            }
            const r = row.getBoundingClientRect(),
              parent = list.getBoundingClientRect(),
              pad = name === 'focus' ? 2 : 0,
              rectHeight = r.height + pad * 2,
              rectWidth = r.width + pad * 2,
              top = r.top - parent.top - list.clientTop + list.scrollTop - pad,
              left = r.left - parent.left - list.clientLeft + list.scrollLeft - pad
            if (
              previousRect?.top === top &&
              previousRect.left === left &&
              previousRect.width === rectWidth &&
              previousRect.height === rectHeight
            ) {
              node.style.opacity = '1'
              return
            }
            previousRect = { top, left, width: rectWidth, height: rectHeight }
            const transition: NonNullable<MotionNodeOptions['transition']> =
              reduced() || !ready || previousRow === row
                ? { duration: 0 }
                : { type: 'spring', duration: 0.16, bounce: 0 }
            previousRow = row
            ax?.stop()
            aw?.stop()
            ay?.stop()
            ah?.stop()
            ax = animateSingleValue(x, left, transition)
            aw = animateSingleValue(width, rectWidth, transition)
            ay = animateSingleValue(y, top, transition)
            ah = animateSingleValue(height, rectHeight, transition)
            node.style.opacity = '1'
            ready = true
          },
          dispose() {
            ax?.stop()
            aw?.stop()
            ay?.stop()
            ah?.stop()
            ox()
            oy()
            ow()
            oh()
            x.destroy()
            y.destroy()
            width.destroy()
            height.destroy()
          },
        }
      }
      const hover = plane('hover'),
        selected = plane('selection'),
        focused = plane('focus')
      const rows = () =>
        Array.from(list.querySelectorAll<HTMLElement>('[data-sidebar=menu-button]'))
      const selection = () =>
        selected.show(
          rows().find(
            (x) =>
              (current.current === null
                ? x.getAttribute('aria-current') === 'page'
                : x.getAttribute('data-value') === current.current) &&
              x.getBoundingClientRect().height > 0 &&
              x.getAttribute('aria-disabled') !== 'true',
          ) ?? null,
        )
      const target = (node: EventTarget | null) => {
        const row =
          node instanceof win.Element
            ? node.closest<HTMLElement>('[data-sidebar=menu-button]:not([aria-disabled=true])')
            : null
        return row && list.contains(row) ? row : null
      }
      let hovered: HTMLElement | null = null
      const pointer = (e: PointerEvent) => {
        const sidebar = list.closest('[data-slot=sidebar-wrapper],[data-slot=sidebar]') ?? list
        if (
          sidebar.querySelector(
            '[data-sidebar=menu-button][data-popup-open],[data-sidebar=menu-action][data-popup-open]',
          )
        )
          return
        const row = target(e.target)
        if (row && list.contains(row)) {
          hovered = row
          hover.show(row)
        }
      }
      const leave = () => {
        hovered = null
        hover.show(target(doc.activeElement))
      }
      const focus = (e: FocusEvent) => {
        const row = target(e.target)
        hover.show(row)
        focused.show(row?.matches(':focus-visible') ? row : null)
      }
      const pointerDown = () => focused.show(null)
      const keyDown = (event: KeyboardEvent) => {
        if (
          !list.hasAttribute('data-sidebar-menu-scope') ||
          event.defaultPrevented ||
          !['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)
        )
          return
        const visible = rows().filter(
          (row) =>
            row.getBoundingClientRect().height > 0 &&
            !row.matches(':disabled,[aria-disabled=true]'),
        )
        const row = target(event.target)
        const index = row ? visible.indexOf(row) : -1
        if (index < 0) return
        event.preventDefault()
        event.stopPropagation()
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? visible.length - 1
              : (index +
                  (['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1) +
                  visible.length) %
                visible.length
        visible[next]?.focus()
      }
      const blur = (e: FocusEvent) => {
        focused.show(null)
        if (!hovered) hover.show(target(e.relatedTarget))
      }
      const refresh = () => {
        if (hovered && !list.contains(hovered)) hovered = null
        selection()
        hover.show(hovered ?? target(doc.activeElement))
        const row = target(doc.activeElement)
        focused.show(row?.matches(':focus-visible') ? row : null)
      }
      const resize = new win.ResizeObserver(refresh)
      const mutation = new win.MutationObserver(refresh)
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          selection()
          resize.observe(list)
          mutation.observe(list, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ['aria-current', 'hidden', 'data-open'],
          })
          media.addEventListener('change', refresh)
          list.addEventListener('pointermove', pointer)
          list.addEventListener('pointerleave', leave)
          list.addEventListener('keydown', keyDown)
          list.addEventListener('pointerdown', pointerDown)
          list.addEventListener('focusin', focus)
          list.addEventListener('focusout', blur)
        }),
        () =>
          Effect.sync(() => {
            resize.disconnect()
            mutation.disconnect()
            media.removeEventListener('change', refresh)
            list.removeEventListener('pointermove', pointer)
            list.removeEventListener('pointerleave', leave)
            list.removeEventListener('keydown', keyDown)
            list.removeEventListener('pointerdown', pointerDown)
            list.removeEventListener('focusin', focus)
            list.removeEventListener('focusout', blur)
            hover.dispose()
            selected.dispose()
            focused.dispose()
          }),
      )
      yield* Stream.runForEach(changes, (args) =>
        Effect.sync(() => {
          current = args
          if (hovered && !list.contains(hovered)) hovered = null
          selection()
          hover.show(hovered ?? target(doc.activeElement))
        }),
      )
      return Component.noop
    }),
)
