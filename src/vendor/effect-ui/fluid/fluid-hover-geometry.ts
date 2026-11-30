/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */

type Candidate = { readonly value: HTMLElement; readonly rect: DOMRectReadOnly }

export function observeFluidHoverGeometry(
  root: HTMLElement,
  view: Window & typeof globalThis,
  includes: (node: HTMLElement) => boolean,
  plane: HTMLElement,
) {
  let dirty = true
  let items: Candidate[] = []
  let observed = new Set<HTMLElement>()
  let reference: { box: DOMRectReadOnly; scrollX: number; scrollY: number } | undefined

  const sizes = new view.ResizeObserver(() => {
    dirty = true
  })
  const mutations = new view.MutationObserver((changes) => {
    if (changes.some(({ target }) => target !== plane)) dirty = true
  })
  const scrolled = (event: Event) => {
    if (event.target !== root) dirty = true
  }

  mutations.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [
      'class',
      'style',
      'hidden',
      'disabled',
      'aria-disabled',
      'data-fluid-hover-index',
    ],
  })
  sizes.observe(root)
  root.addEventListener('scroll', scrolled, true)

  return {
    coordinates(x: number, y: number) {
      const box = root.getBoundingClientRect()
      const scrollX = root.scrollLeft
      const scrollY = root.scrollTop
      if (dirty || reference?.box.width !== box.width || reference.box.height !== box.height) {
        const next = new Set(
          Array.from(root.querySelectorAll<HTMLElement>('[data-fluid-hover-index]')).filter(
            includes,
          ),
        )
        for (const item of observed) if (!next.has(item)) sizes.unobserve(item)
        for (const item of next) if (!observed.has(item)) sizes.observe(item)
        observed = next
        items = Array.from(next, (value) => ({ value, rect: value.getBoundingClientRect() }))
        reference = { box, scrollX, scrollY }
        dirty = false
        return { x, y, items }
      }
      return {
        x: x + reference.box.left - box.left + scrollX - reference.scrollX,
        y: y + reference.box.top - box.top + scrollY - reference.scrollY,
        items,
      }
    },
    dispose() {
      mutations.disconnect()
      sizes.disconnect()
      root.removeEventListener('scroll', scrolled, true)
    },
  }
}
