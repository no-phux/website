/* @license Derived from Fluid Functionalism f8014098. MIT. See NOTICE. */
export function dragPreview(
  root: HTMLElement,
  handle: HTMLElement,
  kind: 'column' | 'row',
  start: { readonly x: number; readonly y: number },
) {
  const document = root.ownerDocument
  const window = document.defaultView
  const source = handle.closest<HTMLElement>(kind === 'column' ? 'th' : 'tr')
  if (!window || !source) return
  const table = source.closest('table')
  const group =
    kind === 'row' && source.hasAttribute('data-selected')
      ? [...(table?.querySelectorAll<HTMLElement>('tbody > tr[data-selected]') ?? [])]
      : [source]
  if (group.length === 0) return
  const bounds = source.getBoundingClientRect()
  const wrapper = document.createElement('div')
  wrapper.setAttribute('aria-hidden', 'true')
  wrapper.setAttribute('inert', '')
  wrapper.setAttribute('data-grid-drag-preview', kind)
  wrapper.className =
    'pointer-events-none fixed z-[var(--z-popover,60)] overflow-hidden opacity-80 shadow-md'
  const pane = document.createElement('table')
  pane.className = 'w-full table-fixed border-separate border-spacing-0'
  const body = document.createElement(kind === 'row' ? 'tbody' : 'thead')
  if (kind === 'column') body.append(document.createElement('tr'))
  const style = window.getComputedStyle(root)
  wrapper.style.left = bounds.left + 'px'
  wrapper.style.top = bounds.top + 'px'
  wrapper.style.width = Math.min(bounds.width, document.documentElement.clientWidth) + 'px'
  wrapper.style.backgroundColor = style.getPropertyValue('--background')
  wrapper.style.color = style.color
  wrapper.style.colorScheme = style.colorScheme
  wrapper.style.font = style.font
  const definition = (kind === 'row' ? body : body.firstElementChild) ?? body
  for (const row of group.slice(0, 5)) {
    const copy = row.cloneNode(true)
    if (!(copy instanceof window.HTMLElement)) continue
    copy.removeAttribute('id')
    copy.style.position = 'static'
    for (const element of copy.querySelectorAll<HTMLElement>('[id],th,td,[popover]')) {
      element.removeAttribute('id')
      if (element.hasAttribute('popover')) {
        element.remove()
        continue
      }
      if (element.matches('th,td')) element.style.position = 'static'
    }
    if (kind === 'row') {
      const original = row.querySelectorAll('td')
      const cells = copy.querySelectorAll('td')
      cells.forEach((cell, index) => {
        const width = original[index]?.getBoundingClientRect().width
        if (width !== undefined) cell.style.width = width + 'px'
      })
    }
    definition.append(copy)
  }
  pane.append(body)
  wrapper.append(pane)
  if (group.length > 5) {
    const count = document.createElement('span')
    count.textContent = group.length + ' rows'
    count.className =
      'absolute right-2 bottom-2 z-20 bg-foreground px-1.5 text-background tabular-nums'
    wrapper.append(count)
  }
  document.body.append(wrapper)
  return {
    move(x: number, y: number) {
      wrapper.style.transform = 'translate3d(' + (x - start.x) + 'px,' + (y - start.y) + 'px,0)'
    },
    release() {
      wrapper.remove()
    },
  }
}
