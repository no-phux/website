/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import { Mount } from '@effect/ui'
import { Effect, Queue, Schema, Stream } from 'effect'
import { SidebarShellMessage as Message, sidebarMobileQuery } from './sidebar-state.js'
const providers = new WeakMap<Document, Set<HTMLElement>>()
const Args = Schema.Struct({
  id: Schema.String,
  breakpoint: Schema.Finite,
  side: Schema.Literals(['left', 'right']),
  persist: Schema.Boolean,
  shortcut: Schema.NullOr(Schema.String),
})
/** All document handlers, media subscriptions, pointer capture and peek timers belong to this mount. */
export const ObserveSidebar = Mount.makeStream(
  'FluidSidebar/Observe',
  { args: Args },
  (root: HTMLElement, initial, changes) =>
    Stream.callback<typeof Message.Type>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const doc = root.ownerDocument,
            win = doc.defaultView
          if (!win) return undefined
          let roots = providers.get(doc)
          if (!roots) {
            roots = new Set()
            providers.set(doc, roots)
          }
          roots.add(root)
          const send = (message: typeof Message.Type) => Queue.offerUnsafe(queue, message)
          let args = initial
          let media = win.matchMedia(sidebarMobileQuery(args.breakpoint))
          const onMedia = () => send(Message.Mobile({ mobile: media.matches }))
          onMedia()
          media.addEventListener('change', onMedia)
          if (args.persist) {
            const cookie = doc.cookie
              .split('; ')
              .find((x) => x.startsWith('sidebar_state='))
              ?.split('=')[1]
            if (cookie === 'true' || cookie === 'false')
              send(Message.Restore({ open: cookie === 'true' }))
          }
          let flipTimer = 0
          let observedFlip = '0'
          let timer = 0
          const cancelTimer = () => {
            win.clearTimeout(timer)
            timer = 0
          }
          const peek = (open: boolean) => {
            cancelTimer()
            timer = win.setTimeout(
              () => {
                timer = 0
                send(Message.Peek({ open }))
              },
              open ? 150 : 250,
            )
          }
          const open = () => root.getAttribute('data-sidebar-open') === 'true'
          const peeking = () => root.getAttribute('data-sidebar-peeking') === 'true'
          const panel = () => root.querySelector<HTMLElement>('[data-sidebar-panel]')
          const busy = () => Boolean(panel()?.querySelector('[aria-expanded=true]'))
          const focusHeld = () =>
            Boolean(
              doc.activeElement &&
              (panel()?.contains(doc.activeElement) ||
                doc.activeElement.matches('[data-sidebar-peek-strip],[data-sidebar=trigger]')),
            )
          const move = (e: PointerEvent) => {
            if (
              media.matches ||
              root.getAttribute('data-sidebar-peek') !== 'hover' ||
              open() ||
              e.pointerType !== 'mouse'
            )
              return
            const target = e.target
            if (
              target instanceof win.Element &&
              target
                .closest('[data-sidebar-peek-strip],[data-sidebar=trigger]')
                ?.closest('[data-slot=sidebar-wrapper]') === root
            ) {
              if (peeking()) cancelTimer()
              else if (!timer) peek(true)
              return
            }
            if (!peeking()) {
              cancelTimer()
              return
            }
            const r = panel()?.getBoundingClientRect()
            if (
              (r &&
                e.clientX >= r.left - 8 &&
                e.clientX <= r.right + 8 &&
                e.clientY >= r.top - 8 &&
                e.clientY <= r.bottom + 8) ||
              focusHeld() ||
              busy()
            )
              cancelTimer()
            else if (!timer) peek(false)
          }
          const focus = (e: FocusEvent) => {
            if (open() || media.matches) return
            const target = e.target
            if (
              target instanceof win.Element &&
              root.contains(target) &&
              target.closest(
                '[data-sidebar-peek-strip],[data-sidebar=trigger],[data-sidebar-panel]',
              )
            ) {
              cancelTimer()
              send(Message.Peek({ open: true }))
            } else if (peeking() && !busy()) send(Message.Peek({ open: false }))
          }
          const outside = (e: PointerEvent) => {
            const target = e.target
            if (
              peeking() &&
              target instanceof win.Node &&
              !panel()?.contains(target) &&
              !busy() &&
              !(
                target instanceof win.Element &&
                target.closest('[data-sidebar=trigger],[data-sidebar-peek-strip]')
              )
            )
              send(Message.Peek({ open: false }))
          }
          const key = (e: KeyboardEvent) => {
            const target = e.target
            if (e.key === 'Escape' && peeking() && !busy() && !e.defaultPrevented) {
              root.querySelector<HTMLElement>('[data-sidebar-peek-strip]')?.focus()
              send(Message.Peek({ open: false }))
              return
            }
            if (
              !args.shortcut ||
              e.key.toLowerCase() !== args.shortcut.toLowerCase() ||
              e.metaKey ||
              e.ctrlKey ||
              e.altKey ||
              !(target instanceof win.HTMLElement) ||
              target.isContentEditable ||
              target.closest('input,textarea,select')
            )
              return
            const all = Array.from(providers.get(doc) ?? [])
            const containing = all.filter((candidate) => candidate.contains(target))
            const owner =
              containing.find(
                (candidate) =>
                  !containing.some((other) => other !== candidate && candidate.contains(other)),
              ) ??
              all.find(
                (candidate) =>
                  !all.some((other) => other !== candidate && other.contains(candidate)),
              )
            if (owner !== root) return
            e.preventDefault()
            send(Message.Toggle())
          }
          let drag:
            | {
                pointer: number
                start: number
                width: number
                rail: HTMLElement
                moved: boolean
                next: number
                open: boolean
              }
            | undefined
          const down = (e: PointerEvent) => {
            const target = e.target
            if (!(target instanceof win.HTMLElement) || e.button !== 0) return
            const rail = target.closest<HTMLElement>('[data-sidebar-rail]')
            if (!rail || rail.closest('[data-slot=sidebar-wrapper]') !== root) return
            const width = panel()?.offsetWidth ?? 256
            drag = {
              pointer: e.pointerId,
              start: e.clientX,
              width,
              rail,
              moved: false,
              next: width,
              open: true,
            }
            rail.setPointerCapture(e.pointerId)
          }
          const dragMove = (e: PointerEvent) => {
            if (!drag || drag.pointer !== e.pointerId) return
            const dx = (e.clientX - drag.start) * (args.side === 'left' ? 1 : -1)
            if (!drag.moved && Math.abs(dx) < 4) return
            drag.moved = true
            const raw = drag.width + dx
            drag.open = raw >= 104
            drag.next = Math.max(160, Math.min(360, raw))
            send(Message.Resized({ width: drag.next, open: drag.open, resizing: true }))
          }
          const release = (e: PointerEvent) => {
            if (!drag || drag.pointer !== e.pointerId) return
            const held = drag
            drag = undefined
            if (held.rail.hasPointerCapture(e.pointerId))
              held.rail.releasePointerCapture(e.pointerId)
            if (held.moved)
              send(Message.Resized({ width: held.next, open: held.open, resizing: false }))
            else send(Message.Toggle())
          }
          const cancel = () => {
            if (!drag) return
            const held = drag
            drag = undefined
            if (held.rail.hasPointerCapture(held.pointer))
              held.rail.releasePointerCapture(held.pointer)
            if (held.moved)
              send(Message.Resized({ width: held.next, open: held.open, resizing: false }))
          }
          const click = (e: MouseEvent) => {
            const target = e.target
            if (media.matches && target instanceof win.Element && target.closest('a[href]'))
              send(Message.Close())
          }
          const observer = new win.MutationObserver(() => {
            if (open()) cancelTimer()
            const flip = root.getAttribute('data-sidebar-drag-flip') ?? '0'
            if (flip !== observedFlip) {
              win.clearTimeout(flipTimer)
              observedFlip = flip
              if (flip !== '0')
                flipTimer = win.setTimeout(
                  () => send(Message.CompletedDragFlip({ generation: Number(flip) })),
                  220,
                )
            }
            const value = root.getAttribute('data-sidebar-open')
            if (args.persist && (value === 'true' || value === 'false'))
              doc.cookie = `sidebar_state=${value}; path=/; max-age=604800`
          })
          observer.observe(root, {
            attributes: true,
            attributeFilter: ['data-sidebar-open', 'data-sidebar-drag-flip'],
          })
          doc.addEventListener('pointermove', move)
          doc.addEventListener('pointerdown', outside)
          doc.addEventListener('focusin', focus)
          doc.addEventListener('keydown', key)
          root.addEventListener('pointerdown', down)
          root.addEventListener('pointermove', dragMove)
          root.addEventListener('pointerup', release)
          root.addEventListener('pointercancel', cancel)
          root.addEventListener('lostpointercapture', cancel)
          root.addEventListener('click', click)
          const update = (next: typeof Args.Type) => {
            const changed = args.breakpoint !== next.breakpoint
            args = next
            if (!changed) return
            const wasMobile = media.matches
            media.removeEventListener('change', onMedia)
            media = win.matchMedia(sidebarMobileQuery(next.breakpoint))
            media.addEventListener('change', onMedia)
            if (media.matches !== wasMobile) onMedia()
          }
          const dispose = () => {
            cancelTimer()
            win.clearTimeout(flipTimer)
            cancel()
            roots.delete(root)
            observer.disconnect()
            media.removeEventListener('change', onMedia)
            doc.removeEventListener('pointermove', move)
            doc.removeEventListener('pointerdown', outside)
            doc.removeEventListener('focusin', focus)
            doc.removeEventListener('keydown', key)
            root.removeEventListener('pointerdown', down)
            root.removeEventListener('pointermove', dragMove)
            root.removeEventListener('pointerup', release)
            root.removeEventListener('pointercancel', cancel)
            root.removeEventListener('lostpointercapture', cancel)
            root.removeEventListener('click', click)
          }
          return { update, dispose }
        }),
        (observation) => Effect.sync(() => observation?.dispose()),
      ).pipe(
        Effect.flatMap((observation) =>
          observation
            ? Stream.runForEach(changes, (next) =>
                Effect.sync(() => observation.update(next)),
              ).pipe(Effect.andThen(Effect.never))
            : Effect.never,
        ),
      ),
    ),
)
