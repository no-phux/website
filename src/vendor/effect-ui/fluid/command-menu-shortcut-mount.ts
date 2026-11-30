/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import { Mount } from '@effect/ui'
import { Effect, Queue, Stream } from 'effect'
import { hasModifier, matchesShortcut, parseShortcut } from './command-menu-shortcuts.js'
const occurrences = new WeakMap<Document, Set<HTMLElement>>()
/** Registration follows the owner scope; current render attributes supply controlled state. */
export const CommandMenuShortcutMount = Mount.makeStream(
  'FluidCommandMenu/Shortcut',
  { args: {} },
  (root: HTMLElement) =>
    Stream.callback<boolean>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const doc = root.ownerDocument,
            win = doc.defaultView
          if (!win) return () => {}
          let peers = occurrences.get(doc)
          if (!peers) {
            peers = new Set()
            occurrences.set(doc, peers)
          }
          peers.add(root)
          const keydown = (event: KeyboardEvent) => {
            const shortcut = root.getAttribute('data-command-shortcut') ?? ''
            const parsed = parseShortcut(shortcut)
            if (
              event.repeat ||
              event.isComposing ||
              event.defaultPrevented ||
              !matchesShortcut(event, parsed)
            )
              return
            const target = event.target
            if (
              !hasModifier(parsed) &&
              target instanceof win.Element &&
              target.closest('input,textarea,select,[contenteditable]:not([contenteditable=false])')
            )
              return
            const eligible = [...(occurrences.get(doc) ?? [])].filter(
              (peer) => peer.getAttribute('data-command-shortcut') === shortcut,
            )
            const answer =
              eligible.find((peer) => peer.getAttribute('data-command-open') === 'true') ??
              eligible.reverse().find((peer) => {
                const scopeId = peer.getAttribute('data-command-shortcut-scope') ?? ''
                const scope = scopeId ? doc.getElementById(scopeId) : null
                return !scope || scope.contains(doc.activeElement)
              })
            if (answer !== root) return
            event.preventDefault()
            Queue.offerUnsafe(queue, root.getAttribute('data-command-open') !== 'true')
          }
          win.addEventListener('keydown', keydown)
          root.setAttribute('data-command-shortcut-ready', '')
          return () => {
            root.removeAttribute('data-command-shortcut-ready')
            win.removeEventListener('keydown', keydown)
            peers.delete(root)
          }
        }),
        (release) => Effect.sync(release),
      ),
    ),
)
