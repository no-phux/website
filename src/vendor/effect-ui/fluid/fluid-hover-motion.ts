/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import { Component, Mount } from '@effect/ui'
import { Effect, Schema, Stream } from 'effect'
import { generateLinearEasing, spring } from 'motion-dom-effect-ui-fluid'
import { observeFluidHoverGeometry } from './fluid-hover-geometry.js'

const travel = spring({ keyframes: [0, 1], duration: 80, bounce: 0 })
const easing = generateLinearEasing((progress) => travel.next(80 * progress).value, 80)

const motionPolicy = Schema.Literals(['user', 'always', 'never'])
export const FluidHoverAxis = Schema.Literals(['x', 'y', 'xy'])
export type FluidHoverAxis = typeof FluidHoverAxis.Type
export const fluidHoverPickEvent = 'fluid-hover-pick'

const activator =
  'a[href],button,[role=menuitem],[role=option],[role=radio],[role=checkbox],[role=tab],[role=link],[role=button]'
const control = `${activator},input,textarea,select,summary,[contenteditable],[role=textbox],[role=searchbox]`

export function pickFluidHover<T>(
  axis: FluidHoverAxis,
  x: number,
  y: number,
  items: readonly { readonly value: T; readonly rect: DOMRectReadOnly }[],
) {
  let close: T | undefined
  let inside: T | undefined
  let distance = Infinity
  for (const { value, rect } of items) {
    const inX = x >= rect.left && x <= rect.right
    const inY = y >= rect.top && y <= rect.bottom
    if ((axis === 'y' || inX) && (axis === 'x' || inY)) inside = value
    const dx = axis === 'y' ? 0 : x - rect.left - rect.width / 2
    const dy = axis === 'x' ? 0 : y - rect.top - rect.height / 2
    const squared = dx * dx + dy * dy
    if (squared < distance) {
      close = value
      distance = squared
    }
  }
  return inside ?? close
}

export const ObserveFluidHover = Mount.make(
  'FluidHover/SharedHighlight',
  {
    args: {
      reducedMotion: motionPolicy,
      nearest: Schema.optionalKey(FluidHoverAxis),
      measure: Schema.optionalKey(Schema.Boolean),
      gapClick: Schema.optionalKey(Schema.Boolean),
      gapClickMaxDistance: Schema.optionalKey(Schema.Number),
      nativeHighlight: Schema.optionalKey(Schema.Boolean),
    },
  },
  (element: HTMLElement, initial, changes) =>
    Effect.gen(function* () {
      const mountedOnHighlight = element.matches('[data-slot=fluid-hover-highlight]')
      const root = mountedOnHighlight ? element.parentElement : element
      if (root === null) return Component.noop
      const view = root.ownerDocument.defaultView
      const plane = mountedOnHighlight
        ? element
        : root.querySelector<HTMLElement>(':scope > [data-slot=fluid-hover-highlight]')
      if (!view || !plane) return Component.noop
      const media = view.matchMedia('(prefers-reduced-motion: reduce)')
      let policy = initial.reducedMotion
      let nearest = initial.nearest
      let measure = initial.measure === true
      let gapClick = initial.gapClick === true
      let gapClickMaxDistance = initial.gapClickMaxDistance ?? Infinity
      let pointerFrame = 0
      let point: { x: number; y: number } | undefined
      let hovered: HTMLElement | undefined
      let active: HTMLElement | undefined
      let animation: Animation | undefined
      let position: { x: number; y: number; width: number; height: number } | undefined

      const itemFor = (node: EventTarget | null) => {
        if (!(node instanceof view.Element)) return
        const item = node.closest<HTMLElement>('[data-fluid-hover-index]')
        if (
          item?.closest('[data-fluid-hover-root]') === root &&
          !item.matches(':disabled,[aria-disabled=true]')
        )
          return item
      }
      const nativeItem = () =>
        itemFor(
          root.querySelector(
            '[data-fluid-hover-index]:is([data-highlighted],[data-fluid-hover-initial]):not([aria-disabled=true])',
          ),
        )
      const dividers = (index: string | undefined) => {
        for (const divider of root.querySelectorAll<HTMLElement>('[data-fluid-hover-neighbors]')) {
          const owner = divider.closest('[data-fluid-hover-root]')
          if (owner !== root) continue
          divider.toggleAttribute(
            'data-covered',
            index !== undefined &&
              (divider.dataset.fluidHoverNeighbors ?? '').split(' ').includes(index),
          )
        }
      }
      const place = (item: HTMLElement | undefined, move: boolean) => {
        const previous = active
        if (move && previous === item) return
        if (previous !== item) {
          if (previous) {
            previous.removeAttribute('data-fluid-hover-active')
            resize.unobserve(previous)
          }
          active = item
          if (item) {
            item.setAttribute('data-fluid-hover-active', '')
            resize.observe(item)
          }
          dividers(item?.dataset.fluidHoverIndex)
        }
        plane?.toggleAttribute('data-visible', item !== undefined)
        if (!item || !plane) return
        const currentRect = item.getBoundingClientRect()
        const parent = root.getBoundingClientRect()
        const x = currentRect.left - parent.left - root.clientLeft + root.scrollLeft
        const y = currentRect.top - parent.top - root.clientTop + root.scrollTop
        const end = {
          transform: `translate3d(${x}px,${y}px,0)`,
          width: `${currentRect.width}px`,
          height: `${currentRect.height}px`,
        }
        if (
          position?.x === x &&
          position.y === y &&
          position.width === currentRect.width &&
          position.height === currentRect.height
        )
          return
        const resized =
          position?.width !== currentRect.width || position.height !== currentRect.height
        position = { x, y, width: currentRect.width, height: currentRect.height }
        const reduced = policy === 'always' || (policy === 'user' && media.matches)
        const animate = move && previous !== undefined && !reduced
        const computed = animate ? view.getComputedStyle(plane) : undefined
        const start =
          computed &&
          (resized
            ? { transform: computed.transform, width: computed.width, height: computed.height }
            : { transform: computed.transform })
        animation?.cancel()
        plane.style.transform = end.transform
        if (resized) {
          plane.style.width = end.width
          plane.style.height = end.height
        }
        animation = start
          ? plane.animate([start, resized ? end : { transform: end.transform }], {
              duration: 80,
              easing,
            })
          : undefined
      }
      const resize = new view.ResizeObserver(() => {
        if (hovered && !root.contains(hovered)) hovered = undefined
        place(hovered ?? readFocus(), false)
      })
      const readFocus = initial.nativeHighlight
        ? nativeItem
        : () => itemFor(root.ownerDocument.activeElement)
      const highlighted = initial.nativeHighlight
        ? new view.MutationObserver(() => {
            const next = nativeItem()
            place(next, next !== active)
          })
        : undefined
      const openGeometry = () =>
        observeFluidHoverGeometry(root, view, (node) => itemFor(node) === node, plane)
      let geometry: ReturnType<typeof openGeometry> | undefined
      const pickPointer = () => {
        pointerFrame = 0
        if (!point || nearest === undefined || !geometry) return
        const start = measure ? view.performance.now() : 0
        const { x, y, items } = geometry.coordinates(point.x, point.y)
        hovered = pickFluidHover(nearest, x, y, items)
        if (measure)
          root.dispatchEvent(
            new view.CustomEvent(fluidHoverPickEvent, { detail: view.performance.now() - start }),
          )
        place(hovered ?? readFocus(), true)
      }
      const pointer = (event: PointerEvent) => {
        if (event.pointerType === 'touch') return
        const target = event.type === 'pointerout' ? event.relatedTarget : event.target
        if (nearest !== undefined) {
          if (
            target instanceof view.Element &&
            target.closest('[data-fluid-hover-root]') === root
          ) {
            point = { x: event.clientX, y: event.clientY }
            if (!pointerFrame) pointerFrame = view.requestAnimationFrame(pickPointer)
          } else {
            point = undefined
            hovered = undefined
            place(readFocus(), true)
          }
          return
        }
        hovered = itemFor(target)
        place(hovered ?? readFocus(), true)
      }
      const focused = (event: FocusEvent) =>
        place(
          hovered ?? itemFor(event.type === 'focusout' ? event.relatedTarget : event.target),
          true,
        )
      const click = (event: MouseEvent) => {
        if (!gapClick || nearest === undefined || !geometry) return
        if (!event.isTrusted || event.defaultPrevented || event.detail === 0 || event.button !== 0)
          return
        const target = event.target
        if (!(target instanceof view.Element) || !target.isConnected) return
        if (target.closest('[data-fluid-hover-root]') !== root) return
        if (target.closest(control) || target.closest('[data-fluid-hover-index]')) return
        const { x, y, items } = geometry.coordinates(event.clientX, event.clientY)
        const item = pickFluidHover(nearest, x, y, items)
        const rect = items.find(({ value }) => value === item)?.rect
        if (!item || !rect) return
        const distance = Math.hypot(
          Math.max(rect.left - x, 0, x - rect.right),
          Math.max(rect.top - y, 0, y - rect.bottom),
        )
        if (distance > gapClickMaxDistance) return
        const action = item.matches(activator) ? item : item.querySelector<HTMLElement>(activator)
        if (action && !action.matches(':disabled,[aria-disabled=true]')) action.click()
      }
      const preferenceChanged = () => {
        plane.toggleAttribute(
          'data-fluid-hover-reduced',
          policy === 'always' || (policy === 'user' && media.matches),
        )
        animation?.cancel()
        place(hovered ?? readFocus(), false)
      }
      yield* Effect.acquireRelease(
        Effect.sync(() => {
          resize.observe(root)
          if (highlighted) {
            highlighted.observe(root, {
              subtree: true,
              childList: true,
              attributes: true,
              attributeFilter: ['data-highlighted', 'data-fluid-hover-initial', 'aria-disabled'],
            })
            root.setAttribute('data-native-highlight-ready', '')
            media.addEventListener('change', preferenceChanged)
            preferenceChanged()
            return
          }
          root.addEventListener('pointerover', pointer)
          root.addEventListener('pointerout', pointer)
          if (nearest !== undefined) {
            geometry = openGeometry()
            root.addEventListener('pointermove', pointer)
          }
          root.addEventListener('focusin', focused)
          root.addEventListener('focusout', focused)
          root.addEventListener('click', click)
          media.addEventListener('change', preferenceChanged)
          hovered = itemFor(root.querySelector('[data-fluid-hover-index]:hover'))
          preferenceChanged()
        }),
        () =>
          Effect.sync(() => {
            animation?.cancel()
            resize.disconnect()
            highlighted?.disconnect()
            root.removeAttribute('data-native-highlight-ready')
            geometry?.dispose()
            root.removeEventListener('pointerover', pointer)
            root.removeEventListener('pointerout', pointer)
            root.removeEventListener('pointermove', pointer)
            view.cancelAnimationFrame(pointerFrame)
            root.removeEventListener('focusin', focused)
            root.removeEventListener('focusout', focused)
            root.removeEventListener('click', click)
            media.removeEventListener('change', preferenceChanged)
            active?.removeAttribute('data-fluid-hover-active')
            plane.removeAttribute('data-visible')
            plane.removeAttribute('data-fluid-hover-reduced')
            dividers(undefined)
          }),
      )
      yield* Stream.runForEach(
        changes,
        ({
          reducedMotion,
          nearest: nextNearest,
          measure: nextMeasure,
          gapClick: nextGapClick,
          gapClickMaxDistance: nextGapDistance,
        }) =>
          Effect.sync(() => {
            policy = reducedMotion
            measure = nextMeasure === true
            gapClick = nextGapClick === true
            gapClickMaxDistance = nextGapDistance ?? Infinity
            if (nearest !== nextNearest) {
              nearest = nextNearest
              if (nearest === undefined) {
                root.removeEventListener('pointermove', pointer)
                geometry?.dispose()
                geometry = undefined
              } else if (geometry === undefined) {
                geometry = openGeometry()
                root.addEventListener('pointermove', pointer)
              }
            }
            if (hovered && !root.contains(hovered)) hovered = undefined
            preferenceChanged()
          }),
      )
      return Component.noop
    }),
)

export const fluidHoverClasses =
  'pointer-events-none absolute left-0 top-0 bg-hover opacity-0 transition-opacity duration-60 data-visible:opacity-100 data-visible:duration-80 data-[fluid-hover-reduced]:transition-none'
