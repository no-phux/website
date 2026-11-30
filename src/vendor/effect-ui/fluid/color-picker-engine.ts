/* @license Derived from Fluid Functionalism 200b4534. MIT. See NOTICE. */
import {
  buildParsed,
  parseColor,
  rgbToHsv,
  rgbToHsl,
  hslToRgb,
  rgbToOklch,
  oklchToRgb,
  clamp01,
  clamp255,
} from './color-picker-math.js'
import { displayColorNumber } from './color-picker-number-locale.js'
import type { ColorNumberEnvironment } from './color-picker-number-locale.js'
import type { ColorPickerFormat } from './color-picker-props.js'
export type Hsva = {
  readonly h: number
  readonly s: number
  readonly v: number
  readonly a: number
  /** The last accepted OKLCH hue survives a zero-chroma edit, as upstream. */
  readonly oklchHue?: number | undefined
}
export type ColorChannel =
  | 'hex'
  | 'r'
  | 'g'
  | 'b'
  | 'hSL'
  | 'sSL'
  | 'lSL'
  | 'L'
  | 'C'
  | 'H'
  | 'alphaPercent'
export const CHECKER_BG = {
  backgroundImage:
    'conic-gradient(var(--checker-a) 0 25%, var(--checker-b) 0 50%, var(--checker-a) 0 75%, var(--checker-b) 0)',
  backgroundSize: '8px 8px',
}
export const HUE_BACKGROUND =
  'linear-gradient(to right, hsl(0,100%,50%), hsl(60,100%,50%), hsl(120,100%,50%), hsl(180,100%,50%), hsl(240,100%,50%), hsl(300,100%,50%), hsl(360,100%,50%))'
export const parsedColor = (hsv: Hsva) => buildParsed(hsv.h, hsv.s, hsv.v, hsv.a)
export function colorFromValue(value: string, previousHue = 0) {
  const color = parseColor(value)
  if (color === null) throw new TypeError('ColorPicker requires a numeric CSS color')
  const hsv = rgbToHsv(color.r, color.g, color.b)
  return { ...hsv, h: hsv.s === 0 ? previousHue : hsv.h, a: color.a }
}
export const colorFact = (hsv: Hsva, format: ColorPickerFormat) => {
  const parsed = parsedColor(hsv)
  return { value: parsed[format], hex: parsed.hex }
}
export function colorChannels(
  hsv: Hsva,
  format: ColorPickerFormat,
  numbers: ColorNumberEnvironment,
) {
  const parsed = parsedColor(hsv)
  const alpha = {
    channel: 'alphaPercent' as const,
    label: 'Alpha',
    value: displayColorNumber(`${Math.round(hsv.a * 100)}%`, true, numbers.display),
  }
  const field = (channel: ColorChannel, label: string, value: string) => ({
    channel,
    label,
    value: displayColorNumber(value, false, numbers.display),
  })
  if (format === 'hex')
    return [
      {
        channel: 'hex' as const,
        label: 'Hex value',
        value: parsed.hex.replace(/^#/u, '').toUpperCase(),
      },
      alpha,
    ]
  if (format === 'rgb')
    return [
      field('r', 'Red', String(parsed.r)),
      field('g', 'Green', String(parsed.g)),
      field('b', 'Blue', String(parsed.b)),
      alpha,
    ]
  if (format === 'hsl') {
    const hsl = rgbToHsl(parsed.r, parsed.g, parsed.b)
    return [
      field('hSL', 'Hue', String(Math.round(hsl.h))),
      field('sSL', 'Saturation', String(Math.round(hsl.s * 100))),
      field('lSL', 'Lightness', String(Math.round(hsl.l * 100))),
      alpha,
    ]
  }
  const oklch = rgbToOklch(parsed.r, parsed.g, parsed.b)
  return [
    field('L', 'Lightness', (oklch.L * 100).toFixed(0)),
    field('C', 'Chroma', oklch.C.toFixed(2)),
    field('H', 'Hue', (hsv.oklchHue ?? oklch.H).toFixed(0)),
    alpha,
  ]
}
export function colorChannelBounds(channel: ColorChannel) {
  const chroma = channel === 'C'
  const hue = channel === 'hSL' || channel === 'H'
  return {
    maximum: chroma
      ? 0.4
      : hue
        ? 360
        : channel === 'r' || channel === 'g' || channel === 'b'
          ? 255
          : 100,
    step: chroma ? 0.01 : 1,
    largeStep: chroma ? 0.1 : 10,
    decimals: chroma ? 2 : 0,
    wrap: hue,
  }
}

export function colorChannel(
  hsv: Hsva,
  channel: ColorChannel,
  raw: string,
  numbers: ColorNumberEnvironment,
) {
  if (channel === 'hex') {
    const parsed = parseColor(raw)
    return parsed === null ? null : colorFromValue(raw, hsv.h)
  }
  const numeric = numbers.parse(raw, channel === 'alphaPercent')
  if (numeric === null) return null
  const bounds = colorChannelBounds(channel)
  const rounded = numbers.round(numeric, bounds.decimals)
  const value = bounds.wrap
    ? ((rounded % 360) + 360) % 360
    : Math.max(0, Math.min(bounds.maximum, rounded))
  if (channel === 'alphaPercent') return { ...hsv, a: clamp01(value / 100) }
  const parsed = parsedColor(hsv)
  if (channel === 'hSL' || channel === 'sSL' || channel === 'lSL') {
    const hsl = rgbToHsl(parsed.r, parsed.g, parsed.b)
    const hue = channel === 'hSL' ? value : hsl.h
    const rgb = hslToRgb(
      hue,
      channel === 'sSL' ? value / 100 : hsl.s,
      channel === 'lSL' ? value / 100 : hsl.l,
    )
    const next = rgbToHsv(rgb.r, rgb.g, rgb.b)
    return {
      ...next,
      h: next.s === 0 ? hue : next.h,
      a: hsv.a,
      oklchHue: channel === 'hSL' ? undefined : hsv.oklchHue,
    }
  }
  if (channel === 'L' || channel === 'C' || channel === 'H') {
    const current = rgbToOklch(parsed.r, parsed.g, parsed.b)
    const hue = channel === 'H' ? value : (hsv.oklchHue ?? current.H)
    const rgb = oklchToRgb(
      channel === 'L' ? value / 100 : current.L,
      channel === 'C' ? value : current.C,
      hue,
    )
    const next = rgbToHsv(clamp255(rgb.r), clamp255(rgb.g), clamp255(rgb.b))
    return { ...next, h: next.s === 0 ? hsv.h : next.h, a: hsv.a, oklchHue: hue }
  }
  const rgb = { r: parsed.r, g: parsed.g, b: parsed.b, [channel]: clamp255(value) }
  const next = rgbToHsv(rgb.r, rgb.g, rgb.b)
  return { ...next, h: next.s === 0 ? hsv.h : next.h, a: hsv.a }
}

const numberEnvironments = new Map<string, ColorNumberEnvironment>()
export function colorPickerNumbers(locale = 'en-US') {
  const cached = numberEnvironments.get(locale)
  if (cached !== undefined) return cached
  const environment = createColorNumberEnvironment(locale)
  if (numberEnvironments.size >= 8) {
    const oldest = numberEnvironments.keys().next().value
    if (oldest !== undefined) numberEnvironments.delete(oldest)
  }
  numberEnvironments.set(locale, environment)
  return environment
}
import { createColorNumberEnvironment } from './color-picker-number-locale.js'
