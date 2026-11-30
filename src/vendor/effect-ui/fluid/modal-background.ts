import { Component, Mount } from '@effect/ui'
import { Effect } from 'effect'

const liveRegion = '[aria-live],[role="alert"],[role="status"],[role="log"],output'

function acquireBackground(dialog: HTMLDialogElement) {
  const document = dialog.ownerDocument
  const view = document.defaultView
  if (!view || !document.body) return () => {}

  let layer = documents.get(document)
  if (!layer) {
    layer = makeBackground(view, document.body)
    documents.set(document, layer)
  }
  return layer.hold(dialog)
}

const documents = new WeakMap<Document, ReturnType<typeof makeBackground>>()

function makeBackground(view: Window & typeof globalThis, body: HTMLElement) {
  const portals = new Set<HTMLDialogElement>()
  const owned = new Set<Element>()
  let top: HTMLDialogElement | undefined

  const refresh = () => {
    const hidden = new Set<Element>()
    const visit = (branch: Element) => {
      if (branch.getAttribute('aria-hidden') === 'true') hidden.add(branch)
      else if (!branch.matches(liveRegion)) Array.from(branch.children).forEach(visit)
    }
    let path: Element | undefined = top
    while (path && path !== body) {
      const parent = path.parentNode
      if (!(parent instanceof view.Element || parent instanceof view.ShadowRoot)) break
      for (const sibling of parent.children) if (sibling !== path) visit(sibling)
      path = parent instanceof view.ShadowRoot ? parent.host : parent
    }

    for (const branch of owned) {
      if (hidden.has(branch)) continue
      branch.removeAttribute('inert')
      owned.delete(branch)
    }
    for (const branch of hidden) {
      if (branch.hasAttribute('inert')) continue
      branch.setAttribute('inert', '')
      owned.add(branch)
    }
  }

  const observer = new view.MutationObserver((records) => {
    if (records.some(({ target }) => !top?.contains(target))) refresh()
  })
  const observe = (root: HTMLElement | ShadowRoot) =>
    observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['aria-hidden'] })

  const change = () => {
    top = undefined
    observer.disconnect()
    if (portals.size) observe(body)
    for (const portal of portals) {
      if (!top || !portal.contains(top)) top = portal
      const root = portal.getRootNode()
      if (root instanceof view.ShadowRoot) observe(root)
    }
    refresh()
  }

  return {
    hold(dialog: HTMLDialogElement) {
      portals.add(dialog)
      change()
      return () => {
        portals.delete(dialog)
        change()
        if (!portals.size) documents.delete(body.ownerDocument)
      }
    },
  }
}

export const MakeModalBackgroundInert = Mount.make(
  'Fluid.Dialog/InertBackground',
  { args: {} },
  (portal: HTMLDialogElement) =>
    Effect.acquireRelease(
      Effect.sync(() => acquireBackground(portal)),
      (release) => Effect.sync(release),
    ).pipe(Effect.as(Component.noop)),
)
