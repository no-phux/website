/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import type { ColorPickerProps } from './color-picker-props.js'
import type { Hsva } from './color-picker-engine.js'
import type { ColorNumberEnvironment } from './color-picker-number-locale.js'
import { parsedColor, colorChannels, CHECKER_BG } from './color-picker-engine.js'
export function paintColorPicker(
  root: HTMLElement,
  hsv: Hsva,
  props: ColorPickerProps,
  numbers: ColorNumberEnvironment,
  editing: HTMLInputElement | null,
  reduced: boolean,
) {
  const find = <E extends Element = HTMLElement>(selector: string) =>
    root.querySelector<E>(selector)

  const parsed = parsedColor(hsv)
  const solid = `rgb(${parsed.r}, ${parsed.g}, ${parsed.b})`
  const background = find('[data-color-square-background]')
  if (background !== null)
    background.style.background = `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h}, 100%, 50%))`
  const knob = find('[data-color-square-thumb]')
  if (knob !== null) {
    knob.style.left = `${hsv.s * 100}%`
    knob.style.top = `${(1 - hsv.v) * 100}%`
    knob.style.backgroundColor = solid
  }
  const square = find('[data-color-square]')
  square?.setAttribute(
    'aria-description',
    `Saturation ${Math.round(hsv.s * 100)}%, brightness ${Math.round(hsv.v * 100)}%`,
  )
  for (const kind of ['hue', 'alpha'] as const) {
    const fraction = kind === 'hue' ? hsv.h / 360 : hsv.a
    const thumb = find(`[data-color-thumb=${kind}]`)
    if (thumb !== null) thumb.style.left = `calc(${fraction * 100}% - ${fraction * 20}px)`
    const ink = find(`[data-color-thumb-paint=${kind}]`)
    if (ink !== null)
      ink.style.backgroundColor = kind === 'hue' ? `hsl(${hsv.h}, 100%, 50%)` : solid
    const input = find<HTMLInputElement>(`[data-color-rail-input=${kind}]`)
    if (input !== null) {
      const value = kind === 'hue' ? hsv.h : Math.round(hsv.a * 100)
      input.value = String(value)
      input.setAttribute('aria-valuenow', String(value))
    }
  }
  const alpha = find('[data-color-track=alpha]')
  if (alpha !== null)
    alpha.style.backgroundImage = `linear-gradient(to right, rgba(${parsed.r}, ${parsed.g}, ${parsed.b}, 0) 0%, ${solid} 98%), ${CHECKER_BG.backgroundImage}`
  for (const spec of colorChannels(hsv, props.format ?? 'hex', numbers)) {
    const input = find<HTMLInputElement>(`[data-color-input=${spec.channel}]`)
    if (input !== null && input !== editing) {
      input.value = spec.value
      input.dataset.colorDraft = spec.value
    }
  }
  for (const control of root.querySelectorAll<HTMLElement>(
    '[data-color-channel],[data-fluid-select-trigger]',
  ))
    control.style.transitionDuration = reduced ? '0s' : ''
}
