import { Component, Mount } from '@effect/ui'
import { Effect } from 'effect'

/** Native Menu focuses its popup on mousedown. Safari's default action can otherwise
 * move focus to a focusable ancestor and immediately dismiss that popup. */
export const PreserveMenuTriggerFocus = Mount.make(
  'Fluid.Menu/PreserveTriggerFocus',
  { args: {} },
  (root: HTMLElement) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const view = root.ownerDocument.defaultView
        let pointerType = 'mouse'
        const pointer = (event: PointerEvent) => {
          pointerType = event.pointerType
        }
        const mouse = (event: MouseEvent) => {
          if (
            event.button !== 0 ||
            pointerType === 'touch' ||
            !view ||
            !(event.target instanceof view.Element)
          )
            return
          const trigger = event.target.closest('button[data-menu-trigger]')
          if (trigger && root.contains(trigger) && !trigger.hasAttribute('disabled'))
            event.preventDefault()
        }
        root.addEventListener('pointerdown', pointer)
        root.addEventListener('mousedown', mouse)
        return () => {
          root.removeEventListener('pointerdown', pointer)
          root.removeEventListener('mousedown', mouse)
        }
      }),
      (release) => Effect.sync(release),
    ).pipe(Effect.as(Component.noop)),
)
