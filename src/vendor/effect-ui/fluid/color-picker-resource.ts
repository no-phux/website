import { paintColorPicker } from './color-picker-paint.js'
import { clamp01 } from './color-picker-math.js'
import { ColorPickerFact } from './color-picker-props.js'
import type { ColorPickerProps, ColorPickerFormat } from './color-picker-props.js'
import {
  colorFromValue,
  colorFact,
  colorChannel,
  colorChannels,
  colorChannelBounds,
  colorPickerNumbers,
} from './color-picker-engine.js'
import type { Hsva } from './color-picker-engine.js'
import { validNumberInput, allowNumberKey, spliceNumberPaste } from './color-picker-number-input.js'
import { mountColorSwatches } from './color-picker-swatch-resource.js'
import { mountEyeDropper } from './color-picker-eyedropper.js'

type Point = { readonly x: number; readonly y: number }
type Drag = {
  readonly pointer: number
  readonly control: 'square' | 'hue' | 'alpha'
  readonly target: HTMLElement
  readonly origin: Hsva
  point: Point
  lastValue?: string
  candidate?: Hsva
}
const channelOf = (value: string | undefined) =>
  value === 'hex' ||
  value === 'r' ||
  value === 'g' ||
  value === 'b' ||
  value === 'alphaPercent' ||
  value === 'hSL' ||
  value === 'sSL' ||
  value === 'lSL' ||
  value === 'L' ||
  value === 'C' ||
  value === 'H'
    ? value
    : undefined

/** Native value stays parent-owned; only accepted props and latent achromatic hue paint. */
export function mountColorPicker(
  root: HTMLElement,
  initial: ColorPickerProps,
  send: (fact: ColorPickerFact) => void,
) {
  const win = root.ownerDocument.defaultView
  if (win === null) throw new TypeError('ColorPicker requires its document window')
  let props = initial
  let hsv = colorFromValue(props.value)
  let numbers = colorPickerNumbers(props.locale)
  let active: Drag | undefined
  let frame = 0
  let reconcile = 0
  let disposed = false
  let editing: HTMLInputElement | null = null
  let lastRequest: { readonly value: string; readonly hsv: Hsva } | undefined
  let hover: Point | undefined
  const find = <E extends Element = HTMLElement>(selector: string) =>
    root.querySelector<E>(selector)
  const media = win.matchMedia('(prefers-reduced-motion: reduce)')
  const paint = () => {
    swatches.update(props, colorFact(hsv, 'hex').hex)
    paintColorPicker(
      root,
      hsv,
      props,
      numbers,
      editing,
      props.reducedMotion === 'always' || (props.reducedMotion !== 'never' && media.matches),
    )
  }
  const request = (next: Hsva, commit = false) => {
    const fact = colorFact(next, props.format ?? 'hex')
    lastRequest = { value: fact.value, hsv: next }
    if (fact.value === props.value) {
      hsv = next
      paint()
    }
    send(ColorPickerFact.Changed(fact))
    if (commit) send(ColorPickerFact.Committed(fact))
    if (reconcile) win.cancelAnimationFrame(reconcile)
    reconcile = win.requestAnimationFrame(() => {
      reconcile = 0
      if (disposed) return
      paint()
    })
    return fact
  }
  const swatches = mountColorSwatches(root, (color) => {
    if (!disposed && !props.disabled) request(colorFromValue(color, hsv.h), true)
  })
  const eyeDropper = mountEyeDropper(root, (hex) => {
    if (!disposed && !props.disabled && !props.hideEyedropper)
      request(colorFromValue(hex, hsv.h), true)
  })
  send(ColorPickerFact.EyeDropperAvailability({ supported: eyeDropper.supported }))
  const candidate = (drag: Drag) => {
    const rect = drag.target.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    if (drag.control === 'square')
      return {
        ...drag.origin,
        oklchHue: undefined,
        s: clamp01((drag.point.x - rect.left) / rect.width),
        v: 1 - clamp01((drag.point.y - rect.top) / rect.height),
      }
    const fraction = clamp01((drag.point.x - rect.left - 10) / Math.max(1, rect.width - 20))
    return drag.control === 'hue'
      ? { ...drag.origin, oklchHue: undefined, h: Math.round(fraction * 360) }
      : { ...drag.origin, a: Math.round(fraction * 100) / 100 }
  }
  const flush = () => {
    if (disposed) return
    if (active !== undefined) {
      const next = candidate(active)
      if (next === null) return
      active.candidate = next
      const fact = colorFact(next, props.format ?? 'hex')
      if (fact.value !== active.lastValue) {
        active.lastValue = fact.value
        request(next)
      }
      return
    }
    const ghost = find('[data-color-square-hover]')
    const square = find('[data-color-square]')
    if (ghost !== null && square !== null && hover !== undefined && !props.disabled) {
      const rect = square.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        ghost.hidden = false
        ghost.style.left = `${clamp01((hover.x - rect.left) / rect.width) * 100}%`
        ghost.style.top = `${clamp01((hover.y - rect.top) / rect.height) * 100}%`
      }
    }
  }
  const schedule = () => {
    if (!frame)
      frame = win.requestAnimationFrame(() => {
        frame = 0
        flush()
      })
  }
  const release = (cancelled: boolean) => {
    const drag = active
    if (drag === undefined) return
    if (frame) {
      win.cancelAnimationFrame(frame)
      frame = 0
    }
    if (!cancelled) {
      flush()
      if (drag.candidate !== undefined)
        send(ColorPickerFact.Committed(colorFact(drag.candidate, props.format ?? 'hex')))
    }
    active = undefined
    if (drag.target.hasPointerCapture(drag.pointer)) drag.target.releasePointerCapture(drag.pointer)
    paint()
  }
  const down = (event: PointerEvent) => {
    if (
      props.disabled ||
      active !== undefined ||
      event.button !== 0 ||
      !(event.target instanceof Element)
    )
      return
    const target = event.target.closest<HTMLElement>('[data-color-control]')
    if (target === null || !root.contains(target)) return
    const control = target.dataset.colorControl
    if (control !== 'square' && control !== 'hue' && control !== 'alpha') return
    event.preventDefault()
    target.setPointerCapture(event.pointerId)
    active = {
      pointer: event.pointerId,
      control,
      target,
      origin: hsv,
      point: { x: event.clientX, y: event.clientY },
    }
    const focus =
      control === 'square' ? target : find<HTMLInputElement>(`[data-color-rail-input=${control}]`)
    focus?.focus({ preventScroll: true })
    const ghost = find('[data-color-square-hover]')
    if (ghost !== null) ghost.hidden = true
    schedule()
  }
  const move = (event: PointerEvent) => {
    if (props.disabled) return
    if (active !== undefined) {
      if (event.pointerId !== active.pointer) return
      if (event.buttons === 0) {
        release(true)
        return
      }
      event.preventDefault()
      const samples = event.getCoalescedEvents?.() ?? []
      const point = samples[samples.length - 1] ?? event
      active.point = { x: point.clientX, y: point.clientY }
      schedule()
    } else if (
      event.target instanceof Element &&
      event.target.closest('[data-color-square]') === find('[data-color-square]')
    ) {
      hover = { x: event.clientX, y: event.clientY }
      schedule()
    }
  }
  const up = (event: PointerEvent) => {
    if (event.pointerId !== active?.pointer) return
    active.point = { x: event.clientX, y: event.clientY }
    release(false)
  }
  const cancel = (event: PointerEvent) => {
    if (event.pointerId === active?.pointer) release(true)
  }
  const lost = (event: PointerEvent) => {
    if (event.pointerId === active?.pointer) release(true)
  }
  const leave = (event: PointerEvent) => {
    if (event.target === find('[data-color-square]')) {
      hover = undefined
      const ghost = find('[data-color-square-hover]')
      if (ghost !== null) ghost.hidden = true
    }
  }
  const field = (event: Event) =>
    event.target instanceof HTMLInputElement &&
    root.contains(event.target) &&
    event.target.dataset.colorInput !== undefined
      ? event.target
      : null
  const commit = (input: HTMLInputElement) => {
    const channel = channelOf(input.dataset.colorInput)
    if (channel === undefined) return
    const displayed = colorChannels(hsv, props.format ?? 'hex', numbers).find(
      (item) => item.channel === channel,
    )?.value
    editing = null
    input.closest<HTMLElement>('[data-color-channel]')?.setAttribute('data-editing', 'false')
    if (input.value === displayed) {
      paint()
      return
    }
    const next = colorChannel(hsv, channel, input.value, numbers)
    if (next === null) {
      paint()
      return
    }
    request(next, true)
  }
  const input = (event: Event) => {
    const target = field(event)
    if (target === null) return
    if (
      target.dataset.colorInput !== 'hex' &&
      !validNumberInput(
        target.value,
        numbers.allowed(target.dataset.colorInput === 'alphaPercent', false),
      )
    ) {
      target.value = target.dataset.colorDraft ?? ''
      return
    }
    target.dataset.colorDraft = target.value
  }
  const focus = (event: FocusEvent) => {
    const target = field(event)
    if (target !== null) {
      editing = target
      target.closest('[data-color-channel]')?.setAttribute('data-editing', 'true')
      target.select()
    }
    if (event.target instanceof HTMLElement && event.target === find('[data-color-square]'))
      event.target.style.boxShadow = event.target.matches(':focus-visible')
        ? '0 0 0 2px var(--focus-ring, #6B97FF)'
        : 'none'
    if (
      event.target instanceof HTMLInputElement &&
      event.target.dataset.colorRailInput !== undefined
    ) {
      const ring = find(`[data-color-rail-focus=${event.target.dataset.colorRailInput}]`)
      if (ring !== null) ring.style.opacity = '1'
    }
  }
  const blur = (event: FocusEvent) => {
    const target = field(event)
    if (target !== null && editing === target) commit(target)
    if (event.target instanceof HTMLElement && event.target === find('[data-color-square]'))
      event.target.style.boxShadow = 'none'
    if (
      event.target instanceof HTMLInputElement &&
      event.target.dataset.colorRailInput !== undefined
    ) {
      const ring = find(`[data-color-rail-focus=${event.target.dataset.colorRailInput}]`)
      if (ring !== null) ring.style.opacity = '0'
    }
  }
  const key = (event: KeyboardEvent) => {
    if (props.disabled || event.isComposing || event.ctrlKey || event.metaKey) return
    if (event.target === find('[data-color-square]') && event.key.startsWith('Arrow')) {
      event.preventDefault()
      const step = event.shiftKey ? 0.1 : 0.01
      request(
        {
          ...hsv,
          oklchHue: undefined,
          s: clamp01(
            hsv.s + (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0),
          ),
          v: clamp01(
            hsv.v + (event.key === 'ArrowUp' ? step : event.key === 'ArrowDown' ? -step : 0),
          ),
        },
        true,
      )
      return
    }
    if (
      event.target instanceof HTMLInputElement &&
      event.target.dataset.colorRailInput !== undefined
    ) {
      const kind = event.target.dataset.colorRailInput
      const maximum = kind === 'hue' ? 360 : 100
      const before = kind === 'hue' ? hsv.h : Math.round(hsv.a * 100)
      const step = event.shiftKey ? 10 : 1
      const value =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? maximum
            : event.key === 'PageUp'
              ? before + 10
              : event.key === 'PageDown'
                ? before - 10
                : ['ArrowRight', 'ArrowUp'].includes(event.key)
                  ? before + step
                  : ['ArrowLeft', 'ArrowDown'].includes(event.key)
                    ? before - step
                    : null
      if (value !== null) {
        event.preventDefault()
        const bounded = Math.max(0, Math.min(maximum, Math.round(value)))
        request(
          kind === 'hue'
            ? { ...hsv, oklchHue: undefined, h: bounded }
            : { ...hsv, a: bounded / 100 },
          true,
        )
      }
      return
    }
    const target = field(event)
    if (target === null) return
    const channel = channelOf(target.dataset.colorInput)
    if (channel === undefined) return
    if (event.key === 'Escape') {
      event.preventDefault()
      editing = null
      paint()
      target.closest('[data-color-channel]')?.setAttribute('data-editing', 'false')
      target.blur()
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      commit(target)
      target.blur()
      return
    }
    if (channel === 'hex') return
    if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
      event.preventDefault()
      const bounds = colorChannelBounds(channel)
      const maximum = bounds.maximum
      const before = numbers.parse(target.value, channel === 'alphaPercent') ?? 0
      const step = event.altKey ? bounds.step / 10 : event.shiftKey ? bounds.largeStep : bounds.step
      const value =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? maximum
            : before + (event.key === 'ArrowUp' ? step : -step)
      const next = colorChannel(
        hsv,
        channel,
        String(bounds.wrap ? value : Math.max(0, Math.min(maximum, value))),
        numbers,
      )
      if (next !== null) {
        editing = null
        request(next, true)
      }
      return
    }
    if (
      !event.altKey &&
      !allowNumberKey(
        event.key,
        target.value,
        target.selectionStart,
        target.selectionEnd,
        numbers.allowed(channel === 'alphaPercent', false),
        numbers.locales.default.decimal,
      )
    ) {
      event.preventDefault()
      event.stopPropagation()
    }
  }
  const paste = (event: ClipboardEvent) => {
    const target = field(event)
    if (target === null || target.dataset.colorInput === 'hex') return
    const next = spliceNumberPaste(
      target.value,
      event.clipboardData?.getData('text/plain') ?? '',
      target.selectionStart,
      target.selectionEnd,
    )
    event.preventDefault()
    if (
      validNumberInput(
        next.value,
        numbers.allowed(target.dataset.colorInput === 'alphaPercent', false),
      )
    ) {
      target.value = next.value
      target.dataset.colorDraft = next.value
      target.setSelectionRange(next.caret, next.caret)
    }
  }
  media.addEventListener('change', paint)
  root.addEventListener('pointerdown', down)
  win.addEventListener('pointermove', move, { passive: false })
  win.addEventListener('pointerup', up)
  win.addEventListener('pointercancel', cancel)
  root.addEventListener('lostpointercapture', lost)
  root.addEventListener('pointerleave', leave, true)
  root.addEventListener('input', input)
  root.addEventListener('focusin', focus)
  root.addEventListener('focusout', blur)
  root.addEventListener('keydown', key)
  root.addEventListener('paste', paste)
  paint()
  return {
    requestFormat(format: ColorPickerFormat) {
      const fact = colorFact(hsv, format)
      lastRequest = { value: fact.value, hsv }
      send(ColorPickerFact.FormatRequested({ format, ...fact }))
    },
    update(next: ColorPickerProps) {
      if (next.id !== initial.id)
        throw new TypeError('ColorPicker id must remain stable while mounted')
      const changed = props.value !== next.value
      const locale = props.locale !== next.locale
      props = next
      if (locale) numbers = colorPickerNumbers(props.locale)
      if (changed)
        hsv =
          lastRequest?.value === props.value ? lastRequest.hsv : colorFromValue(props.value, hsv.h)
      if (props.disabled) release(true)
      if (props.disabled || props.hideEyedropper) eyeDropper.abort()
      if (editing !== null && !editing.isConnected) editing = null
      paint()
    },
    destroy() {
      disposed = true
      eyeDropper.destroy()
      swatches.destroy()
      release(true)
      win.cancelAnimationFrame(frame)
      win.cancelAnimationFrame(reconcile)
      media.removeEventListener('change', paint)
      root.removeEventListener('pointerdown', down)
      win.removeEventListener('pointermove', move)
      win.removeEventListener('pointerup', up)
      win.removeEventListener('pointercancel', cancel)
      root.removeEventListener('lostpointercapture', lost)
      root.removeEventListener('pointerleave', leave, true)
      root.removeEventListener('input', input)
      root.removeEventListener('focusin', focus)
      root.removeEventListener('focusout', blur)
      root.removeEventListener('keydown', key)
      root.removeEventListener('paste', paste)
    },
  }
}
