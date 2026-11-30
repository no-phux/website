/* @license Derived from Fluid Functionalism 1f716642. MIT. See NOTICE. */
import type { ColorPickerProps } from './color-picker-props.js'
import { parseColor } from './color-picker-math.js'
import { normalizedSwatch, swatchItem } from './color-picker-swatches.js'

/** Browser normalization stays in the mounted document; invalid assignments never reuse an old paint. */
export function mountColorSwatches(root: HTMLElement, pick: (color: string) => void) {
  const win = root.ownerDocument.defaultView
  if (win === null) throw new TypeError('ColorPicker requires its document window')
  const resolved = new Map<string, string | undefined>()
  let context: CanvasRenderingContext2D | null | undefined
  const resolve = (input: string) => {
    if (parseColor(input) !== null) return input
    const color = input.trim()
    if (!color) return undefined
    if (resolved.has(color)) return resolved.get(color)
    context ??= root.ownerDocument.createElement('canvas').getContext('2d')
    if (context === null) return undefined
    context.fillStyle = '#000000'
    context.fillStyle = color
    const first = String(context.fillStyle)
    context.fillStyle = '#ffffff'
    context.fillStyle = color
    const result =
      first === String(context.fillStyle) && parseColor(first) !== null ? first : undefined
    resolved.set(color, result)
    return result
  }
  let props: ColorPickerProps | undefined
  const click = (event: MouseEvent) => {
    const target = event.target
    if (!(target instanceof win.Element) || props?.disabled) return
    const cell = target.closest<HTMLButtonElement>('[data-color-swatch]')
    if (cell === null || !root.contains(cell)) return
    const item = props?.swatches?.[Number(cell.dataset.colorSwatch)]
    if (item === undefined) return
    const color = resolve(swatchItem(item).color)
    if (color !== undefined) pick(color)
  }
  root.addEventListener('click', click)
  return {
    update(next: ColorPickerProps, acceptedHex: string) {
      props = next
      const colors = new Set(next.swatches?.map((item) => swatchItem(item).color.trim()))
      for (const color of resolved.keys()) if (!colors.has(color)) resolved.delete(color)
      const current = normalizedSwatch(acceptedHex)
      const selected = next.swatches?.findIndex((item) => {
        const color = resolve(swatchItem(item).color)
        return color !== undefined && normalizedSwatch(color) === current
      })
      for (const cell of root.querySelectorAll<HTMLElement>('[data-color-swatch]')) {
        const pressed = String(Number(cell.dataset.colorSwatch) === selected)
        if (cell.getAttribute('aria-pressed') !== pressed)
          cell.setAttribute('aria-pressed', pressed)
      }
    },
    destroy() {
      root.removeEventListener('click', click)
      props = undefined
      context = null
      resolved.clear()
    },
  }
}
